import { BadInput, type L10n, type Lang, textDayAndTime } from '@honkio/app-kit';
import { setPlainLetters } from '../../lib/changes';
import { both, SEND, sendCount, sentText } from '../../lib/copy-send';
import { getEvent, isId } from '../../lib/events';
import { planInvites, saveInvitation, sendInvites, whatChanged, type Asking, type Plan, type Shown } from '../../lib/invite';
import { kit } from '../../lib/kit';
import { getGuest, MOST_IN_ANSWER } from '../../lib/guests';
import { decide } from '../../lib/hear';
import type { Action, Form, Outcome } from './[...action]/route';
import { waitingIn } from './changing';

const askingIn = (form: Form): Asking => (form.message === 'again' ? 'again' : 'invitation');
/** The page these forms are on. */
const page = (form: Form) => (isId(form.event ?? '') ? `/events/${form.event}/${askingIn(form) === 'again' ? 'again' : 'send'}` : '/');
const GONE: Outcome = { ok: false, text: both((lang) => SEND[lang].said.gone), to: '/' };
const UNREADABLE: Outcome = { ok: false, text: both((lang) => SEND[lang].said.unreadable) };
const numberIn = (text: string | undefined): number | null => (/^\d{1,9}$/.test(text ?? '') ? Number(text) : null);

/** Null when a field is missing or is not what the page put there. An empty price is one the page did not know. */
function shownIn({ mode, version, count, parts, cents, words, who, days, form, sends }: Form): Shown | null {
  const [v, n, p, before] = [numberIn(version), numberIn(count), numberIn(parts), numberIn(sends)];
  if ((mode !== 'LIVE' && mode !== 'TEST') || v === null || n === null || p === null || before === null || !isId(form ?? '') || !words || !who || !/^(?:now|\d{4}-\d\d-\d\d):\d{1,6}(?:,\d{4}-\d\d-\d\d:\d{1,6})*$/.test(days ?? '')) return null;
  if (cents === undefined || !/^(?:\d{1,9}(?:\.\d{1,20})?)?$/.test(cents)) return null;
  return { mode, version: v, count: n, parts: p, cents: cents === '' ? null : Number(cents), words, who, days: days!, form: form!, sends: before };
}

/** Whom the plan leaves out for want of time or permission. */
const leftBehind = (lang: Lang, { tooLate, lapsed }: Plan): string[] => [...(tooLate > 0 ? [sendCount(lang, 'left_tooLate', tooLate)] : []), ...(lapsed.length > 0 ? [sendCount(lang, 'left_lapsed', lapsed.length)] : [])];

/** What is different from the page that was pressed, as the page they get now has it. */
async function whyNot(id: string, message: Asking, shown: Shown): Promise<L10n> {
  const event = await getEvent(kit, id);
  if (!event) return both((lang) => SEND[lang].said.gone);
  const over = event.cancelledAt ? 'off' as const : event.startsAt <= kit.now() ? 'over' as const : null;
  const plan = await planInvites(kit, event, message);
  const now = plan.shown;
  return both((lang) => {
    const say = SEND[lang];
    if (over) return [say.said.changed, say[over]].join(' ');
    return [
      say.said.changed, ...whatChanged(shown, now).map((one) => say.said[`changed_${one}`]),
      ...(now.count < shown.count ? leftBehind(lang, plan) : []),
      say.said.changedNow, ...(now.count > 0 ? [say.said.changedPress] : []),
    ].join(' ');
  });
}

const guestPage = (form: Form) => (isId(form.event ?? '') ? `/events/${form.event}/guests${isId(form.guest ?? '') ? `/${form.guest}` : ''}` : '/');
const saying = (key: 'decided' | 'decidedLook' | 'decidedChanged' | 'badMeans' | 'guestGone', ok: boolean): Outcome => ({ ok, text: both((lang) => SEND[lang].said[key]) });

/** The forms of the pages that send invitations and ask again, and of a guest's page for what they wrote. */
export const SENDING: Record<string, Action> = {
  'guests/decide': {
    page: guestPage,
    spot: (form) => `decide:${form.guest}`,
    async work({ event = '', guest = '', replies = '', answeredAt, answer, people = '' }) {
      if (!isId(event) || !isId(guest) || !replies || answeredAt === undefined) return UNREADABLE;
      const n = /^\d{1,2}$/.test(people) ? Number(people) : 0;
      if ((answer !== 'yes' && answer !== 'no') || (answer === 'yes' && (n < 1 || n > MOST_IN_ANSWER))) return { ...saying('badMeans', false), field: 'means' };
      // The guest of another event is none of this one's.
      if (!await getGuest(kit, event, guest)) return { ...saying('guestGone', false), to: `/events/${event}/guests` };
      const outcome = await decide(kit, { guest, replies: replies.split(' '), answeredAt: answeredAt || null }, { answer, people: answer === 'yes' ? n : null });
      if (outcome === 'gone') return { ...saying('guestGone', false), to: `/events/${event}/guests` };
      return outcome === 'changed' ? saying('decidedChanged', false) : saying(outcome === 'decided' ? 'decided' : 'decidedLook', true);
    },
  },
  'events/send': {
    page,
    spot: () => 'send',
    async work(form) {
      const [event, shown] = [form.event ?? '', shownIn(form)];
      if (!isId(event) || !shown) return UNREADABLE;
      const is = await getEvent(kit, event);
      if (!is) return GONE;
      const outcome = await sendInvites(kit, event, askingIn(form), shown);
      if (outcome === 'changed') return { ok: false, text: await whyNot(event, askingIn(form), shown) };
      if (outcome === 'elsewhere') {
        const plan = await planInvites(kit, is, askingIn(form));
        return { ok: true, text: both((lang) => [SEND[lang].said.elsewhere, ...leftBehind(lang, plan)].join(' ')), to: `/events/${event}` };
      }
      const { sent, now = 0, last } = outcome;
      const text = both((lang) => (sent === 0 ? SEND[lang].said.nobodyLeft : sentText(lang, sent, now, last && now < sent ? textDayAndTime(last, is.timeZone, lang).day : null)));
      return { ok: true, text, to: `/events/${event}` };
    },
  },
  'events/letters': {
    page,
    spot: () => 'letters',
    async work(form) {
      if (!isId(form.event ?? '') || (form.plain !== 'yes' && form.plain !== 'no')) return UNREADABLE;
      const plain = form.plain === 'yes';
      const outcome = await setPlainLetters(kit, form.event!, plain, waitingIn(form));
      if (outcome === 'not_as_shown') return { ok: false, text: both((lang) => [SEND[lang].said.changed_price, SEND[lang].said.changedNow].join(' ')) };
      return outcome === 'saved' ? { ok: true, text: both((lang) => SEND[lang].said[plain ? 'plain' : 'accents']) } : GONE;
    },
  },
  'events/wording': {
    page,
    spot: () => 'wording',
    async work(form) {
      const { event = '', en, fr } = form;
      if (!isId(event) || en === undefined || fr === undefined) return UNREADABLE;
      try {
        if (!await saveInvitation(kit, event, { en, fr })) return GONE;
      } catch (err) {
        if (!(err instanceof BadInput)) throw err;
        return { ok: false, text: err.text, ...(err.field && { field: err.field }) };
      }
      const own = (await getEvent(kit, event))?.invitation;
      return { ok: true, text: both((lang) => SEND[lang].said[own ? 'wording' : 'wordingBack']) };
    },
  },
};
