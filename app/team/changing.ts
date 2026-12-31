import { randomUUID } from 'node:crypto';
import type { L10n, Lang } from '@honkio/app-kit';
import { z } from 'zod';
import { cancelEvent, planTell, planWaiting, saveEvent, tellsOther, type News, type Tell } from '../../lib/changes';
import { COPY } from '../../lib/copy';
import { CHANGE, uninvitedText, waitText } from '../../lib/copy-change';
import { both, SEND, sentText } from '../../lib/copy-send';
import { fieldsOf, getEvent, isId, type Changed, type Event, type EventFields, type EventInput } from '../../lib/events';
import { whatChanged, type Offered } from '../../lib/invite';
import { kit } from '../../lib/kit';
import { fitReminders, reminderGap } from '../../lib/reminders';
import { costsMore, type Price } from '../../lib/waiting';
import { CHECK } from '../parts';
import type { Action, Form, Outcome } from './[...action]/route';

const pageOf = ({ event = '' }: Form, page = '') => (isId(event) ? `/events/${event}${page}` : '/');
const GONE: Outcome = { ok: false, text: both((lang) => SEND[lang].said.gone), to: '/' };
const UNREADABLE: Outcome = { ok: false, text: both((lang) => SEND[lang].said.unreadable) };

const Showing = z.object({ mode: z.enum(['LIVE', 'TEST']), version: z.int(), count: z.int(), parts: z.int(), cents: z.number().nullable(), words: z.string(), days: z.string() });
interface Told { tell: Exclude<Tell, 'nobody'>; shown: Offered }
type Choice = Told | 'nobody';
/** Who is to be told, and what the page said of them. Null when there is no choice that a page of the app sent. */
function choiceIn(form: Form): Choice | null {
  if (form.tell === 'nobody') return 'nobody';
  if (form.tell !== 'coming' && form.tell !== 'all') return null;
  try {
    const { data } = Showing.safeParse(JSON.parse(form[form.tell] ?? ''));
    return data ? { tell: { coming: true, saidNo: form.tell === 'all' }, shown: data } : null;
  } catch {
    return null;
  }
}

const Waits = z.object({ parts: z.int(), cents: z.number().nullable() });
/** What a page said the texts that wait will cost. Null when it said nothing, or for what is no such thing. */
export function waitingIn({ waiting }: Form): Price | null {
  try {
    return Waits.safeParse(JSON.parse(waiting ?? '')).data ?? null;
  } catch {
    return null;
  }
}

const told = (choice: Choice): [Tell, Offered?] => (choice === 'nobody' ? ['nobody'] : [choice.tell, choice.shown]);

/** Why nothing was done, and what is different from the page that was pressed. */
async function whyNot(event: Event, news: News, choice: Choice, waiting?: Price | null): Promise<L10n> {
  const plan = await planTell(kit, event, news);
  const why = choice === 'nobody' ? [] : whatChanged(choice.shown, plan[choice.tell.saidNo ? 'all' : 'coming'].shown);
  if (waiting !== undefined && costsMore(plan.waiting, waiting) && !why.includes('price')) why.push('price');
  return both((lang) => [CHANGE[lang].said.notSaved, ...why.map((one) => SEND[lang].said[`changed_${one}`]), SEND[lang].said.changedNow].join(' '));
}
const toldText = (lang: Lang, choice: Choice): string[] => {
  if (choice === 'nobody') return [];
  const { count, days } = choice.shown;
  if (count === 0) return [CHANGE[lang].said.toldNobody];
  const waits = count - Number(/^now:(\d+)/.exec(days)?.[1] ?? count);
  return [sentText(lang, count, count, null), ...(waits > 0 ? [waitText(lang, waits)] : [])];
};

/**
 * Saves what the edit form has. When that is news to guests, the page that
 * asks who is told comes first, and sends the same fields with the answer.
 * What someone else changed meanwhile is for the form itself to tell.
 */
export async function saveChange(form: Form, opened: EventFields, input: EventInput): Promise<Outcome | Changed> {
  const was = await getEvent(kit, form.event!);
  if (!was) return GONE;
  const event: Event = { ...was, ...input, version: was.version + (tellsOther(fieldsOf(was), fieldsOf(input)) ? 1 : 0) };
  const moved = was.startsAt.getTime() !== input.startsAt.getTime() || was.timeZone !== input.timeZone;
  // In the address of the page that asks: another one opened later doesn't take this form for its own.
  const save = randomUUID();
  const ask = (text: L10n, on: 'ask' | 'changed'): Outcome => ({ ok: false, text, spot: CHECK, to: pageOf(form, `/tell?save=${save}`), typed: { ...form, save, on } });
  const choice = form.tell === undefined ? 'nobody' : choiceIn(form);
  if (!choice) return UNREADABLE;
  if (form.tell === undefined && !was.cancelledAt) {
    const plan = event.version > was.version ? await planTell(kit, event, 'changed') : null;
    const { count, late } = plan?.[moved ? 'all' : 'coming'] ?? { count: 0, late: [] };
    // Also when nobody can be texted in time any more: the page says whom to call. And when what waits will cost more.
    if (count + late.length > 0 || (plan ? plan.waiting : await planWaiting(kit, event))) return ask(both((lang) => CHANGE[lang].said.ask), 'ask');
  }

  const [tell, shown] = told(choice);
  const outcome = await saveEvent(kit, was.id, opened, input, tell, shown, waitingIn(form));
  if (outcome === 'gone') return GONE;
  if (outcome === 'off') return { ok: false, text: both((lang) => CHANGE[lang].said.offAlready), to: pageOf(form) };
  if (outcome === 'not_as_shown') return ask(await whyNot(event, 'changed', choice, waitingIn(form)), 'changed');
  if (outcome !== 'saved' && 'changed' in outcome) return outcome;
  return { ok: true, text: both((lang) => [COPY[lang].said.saved, ...toldText(lang, choice), ...(outcome === 'saved' ? [] : [uninvitedText(lang, outcome.uninvited)])].join(' ')), to: pageOf(form) };
}

/** The forms that tell guests of a change, cancel an event, and make room for reminders. */
export const CHANGING: Record<string, Action> = {
  'events/tell': {
    page: (form) => pageOf(form, '/tell'),
    spot: () => 'tell',
    async work(form) {
      const [event, choice] = [await getEvent(kit, form.event ?? ''), choiceIn(form)];
      if (!event) return GONE;
      if (!choice || choice === 'nobody') return UNREADABLE;
      const outcome = await saveEvent(kit, event.id, fieldsOf(event), event, choice.tell, choice.shown);
      if (outcome === 'saved') return { ok: true, text: both((lang) => toldText(lang, choice).join(' ')), to: pageOf(form) };
      return { ok: false, text: outcome === 'off' ? both((lang) => CHANGE[lang].said.offAlready) : await whyNot(event, 'changed', choice) };
    },
  },
  'events/cancel': {
    page: (form) => pageOf(form, '/cancel'),
    spot: () => 'cancel',
    async work(form) {
      const [event, choice] = [await getEvent(kit, form.event ?? ''), choiceIn(form)];
      if (!event) return GONE;
      if (!choice) return UNREADABLE;
      const outcome = await cancelEvent(kit, event.id, choice !== 'nobody', told(choice)[1]);
      if (outcome === 'gone') return GONE;
      if (outcome === 'started') return { ok: false, text: both((lang) => CHANGE[lang].callOffStarted), to: pageOf(form) };
      if (outcome === 'not_as_shown') return { ok: false, text: await whyNot(event, 'cancelled', choice) };
      return { ok: true, text: both((lang) => [CHANGE[lang].said.cancelled, ...toldText(lang, choice)].join(' ')), to: pageOf(form) };
    },
  },
  'events/remind': {
    page: (form) => pageOf(form),
    spot: () => 'remind',
    async work(form) {
      if (!isId(form.event ?? '') || !await fitReminders(kit, form.event!)) return GONE;
      const left = await reminderGap(kit, form.event!);
      return { ok: left === 0, text: both((lang) => CHANGE[lang].said[left === 0 ? 'fitted' : 'fittedSome']) };
    },
  },
};
