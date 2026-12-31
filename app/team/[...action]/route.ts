import { randomUUID } from 'node:crypto';
import { canadianPhone, clean, type ConsentRefused, isWorkbook, type L10n, type Lang, LONGEST_NAME, MOST_BYTES, phoneIn, readConsent, readRows, type Row, rowsOf, showPhone, type TeamAction, teamForms, type TeamOutcome } from '@honkio/app-kit';
import { COPY, count, detailNames, fieldNames, fill, type Said } from '../../../lib/copy';
import { correctGuest, detailsIn, differing } from '../../../lib/correct';
import { copyEvent, createEvent, deleteEvent, EventFields, EventInput, isId, type Changed } from '../../../lib/events';
import { addGuests, fullName, getGuest, listIn, MOST_IN_ANSWER, phonesOn, removeGuest, rowsIn, setAnswer, toldIn } from '../../../lib/guests';
import { kit } from '../../../lib/kit';
import { CHANGING, saveChange } from '../changing';
import { SENDING } from '../sending';
import { SIGNUPS } from '../signups';
import { CHECK } from '../../parts';

export type Form = Record<string, string>;
/**
 * What became of a form: what the page says, and which page. A refusal goes back to the form's own, with what was
 * typed, or `typed` in its place. `changed` is what someone else did meanwhile. With `text` it brings its own sentence.
 */
export type Outcome = { good: Said | ((lang: Lang) => string); to: string } | { bad: Said; field?: string; to?: string; typed?: Form; spot?: string; changed?: Changed['changed'] } | { ok: boolean; text: L10n; to?: string; field?: string; typed?: Form; spot?: string };

export interface Action {
  /** The page the form is on, and its name there (View.refused). */
  page(form: Form): string;
  spot(form: Form): string;
  /** `file` is the one chosen in the form's file field. */
  work(form: Form, file: Uint8Array | null): Promise<Outcome>;
  /** For a form that may be long: how many bytes it can have, and what it is told beyond. */
  long?: { bytes: number; else: Outcome };
}

/** The event a form is about. It comes from outside, so it is one only when it looks like one. */
const eventIn = (form: Form): string | null => (isId(form.event ?? '') ? form.event! : null);
const pageOf = (form: Form, page = '') => { const event = eventIn(form); return event ? `/events/${event}${page}` : '/'; };
const GONE: Outcome = { bad: 'gone', to: '/' };
/** Nothing a page of the app sent: the form begins again. */
const UNREADABLE = { bad: 'unreadable', typed: {} } satisfies Outcome;

/** The event as the edit form showed it when it was opened. */
function openedIn(form: Form): EventFields | null {
  try {
    return EventFields.safeParse(JSON.parse(form.opened ?? '')).data ?? null;
  } catch {
    return null;
  }
}

/** An event as typed. One in the past can be corrected, but none is moved there: `opened` has the start it had. */
function readEvent(form: Form, opened?: EventFields): { input: EventInput } | Outcome {
  const read = EventInput.safeParse(form);
  if (!read.success) {
    const field = String(read.error.issues[0]?.path[0]);
    return Object.hasOwn(COPY.en.said, `bad_${field}`) ? { bad: `bad_${field}` as Said, field } : UNREADABLE;
  }
  const moved = form.when?.slice(0, 16) !== opened?.when || form.time_zone !== opened?.time_zone;
  if (moved && read.data.startsAt <= kit.now()) return { bad: 'past', field: 'when' };
  return { input: read.data };
}

/** The page that shows a list before it is saved, for the list with this id. */
const checkOf = (form: Form, id = '') => guestsOf(form, isId(id) ? `/import?read=${id}` : '/import');
/** Shows what was read. `again` has what was pasted, to correct. */
const checked = (form: Form, id: string, { rows, problems, about }: Pick<ReturnType<typeof readRows>, 'rows' | 'problems' | 'about'>, again: Form): Outcome => ({
  bad: 'check', spot: CHECK, to: checkOf(form, id), typed: { event: form.event!, form: id, rows: JSON.stringify(rows), problems: JSON.stringify(problems), ...(about && { about: JSON.stringify(about) }), ...again },
});

const LANGS: readonly string[] = ['en', 'fr'];
const guestsOf = (form: Form, page = '') => (eventIn(form) ? pageOf(form, `/guests${page}`) : '/');
const nowOn = ({ added, before, left }: { added: number; before: number; left: number }) => (lang: Lang) =>
  ([['added', added], ['addedBefore', before], ['addedLeft', left]] as const).filter(([, n]) => n > 0).map(([what, n]) => count(lang, what, n)).join(' ');

/** One guest, as the forms that add and correct one have them. */
function whoIn(form: Form): Omit<Row, 'line' | 'language'> & { language: Lang } | { bad: Said; field: string } {
  const [name, lastName, phone] = [clean(form.name ?? ''), clean(form.last_name ?? ''), phoneIn(form.phone ?? '')];
  if (!name || name.length > LONGEST_NAME) return { bad: 'bad_name', field: 'name' };
  if (lastName.length > LONGEST_NAME) return { bad: 'bad_last_name', field: 'last_name' };
  if (!phone) return { bad: 'bad_phone', field: 'phone' };
  if (!canadianPhone(phone)) return { bad: 'bad_abroad', field: 'phone' };
  if (!LANGS.includes(form.language ?? '')) return { bad: 'bad_language', field: 'language' };
  return { name, lastName: lastName || null, phone, language: form.language as Lang };
}

/** One a form of the team's pages, by the end of its address. */
const ACTIONS: Record<string, Action> = {
  ...SENDING,
  ...SIGNUPS,
  ...CHANGING,
  'events/new': {
    page: () => '/events/new',
    spot: () => 'new',
    async work(form) {
      if (!isId(form.form ?? '')) return UNREADABLE;
      const read = readEvent(form);
      if (!('input' in read)) return read;
      return { good: 'created', to: `/events/${await createEvent(kit, read.input, form.form)}` };
    },
  },
  'events/edit': {
    page: (form) => pageOf(form, '/edit'),
    spot: (form) => `edit:${form.event}`,
    async work(form) {
      const [id, opened] = [eventIn(form), openedIn(form)];
      if (!id || !opened) return UNREADABLE;
      const read = readEvent(form, opened);
      if (!('input' in read)) return read;
      const outcome = await saveChange(form, opened, read.input);
      if (!('now' in outcome)) return outcome;
      // Only now that the page tells of the change does the form begin from it.
      const { tell, ...typed } = form;
      return { bad: 'changed', changed: outcome.changed, typed: { ...typed, opened: JSON.stringify(outcome.now) } };
    },
  },
  'events/copy': {
    page: (form) => pageOf(form),
    spot: () => 'copy',
    async work(form) {
      const event = eventIn(form);
      if (!event || !isId(form.form ?? '')) return UNREADABLE;
      const copy = await copyEvent(kit, event, { guests: form.guests === 'yes', form: form.form });
      return copy ? { good: 'copied', to: `/events/${copy}/edit` } : GONE;
    },
  },
  'events/delete': {
    page: (form) => pageOf(form, '/delete'),
    spot: () => 'delete',
    async work(form) {
      const event = eventIn(form);
      if (!event || !/^\d{1,9}$/.test(form.guests ?? '')) return UNREADABLE;
      // Pressed twice, it is deleted.
      return await deleteEvent(kit, event, { guests: Number(form.guests) }) === 'changed' ? { bad: 'guests_changed' } : { good: 'deleted', to: '/' };
    },
  },
  'guests/add': {
    page: (form) => guestsOf(form, '/add'),
    spot: (form) => `add:${form.event}`,
    async work(form) {
      const event = eventIn(form);
      if (!event || !isId(form.form ?? '')) return UNREADABLE;
      const who = whoIn(form);
      if ('bad' in who) return who;
      const agreed = readConsent(form, kit.now());
      if (!('consent' in agreed)) return badConsent(agreed);
      const guest = { line: 1, ...who };
      const outcome = await addGuests(kit, event, [guest], { language: guest.language, consent: agreed.consent, form: form.form! });
      if (outcome === 'gone') return GONE;
      if (outcome.before > 0) return { good: nowOn(outcome), to: guestsOf(form) };
      if (outcome.added === 0) return { good: (lang) => fill(COPY[lang].addedAlready, { name: fullName(guest) }), to: guestsOf(form) };
      const same = (await phonesOn(kit, event, [who.phone])).get(who.phone) ?? [];
      return { good: same.length > 1 ? (lang) => fill(COPY[lang].addedShares, { name: fullName(guest), names: new Intl.ListFormat(`${lang}-CA`).format(same) }) : nowOn(outcome), to: guestsOf(form) };
    },
  },
  // Reads a list and shows it. It saves nothing.
  'guests/read': {
    page: (form) => guestsOf(form, '/import'),
    spot: (form) => `list:${form.event}`,
    // Letters outside English take up to nine bytes in some forms, and hosts take no more than about this.
    long: { bytes: 4 * MOST_BYTES, else: { bad: 'too_big', typed: {} } },
    async work(form, file) {
      const event = eventIn(form);
      if (!event) return UNREADABLE;
      const pasted = form.list?.trim() ? form.list : null;
      if (file && pasted) return { bad: 'two_lists', field: 'file' };
      const field = file ? 'file' : 'list';
      if (file && isWorkbook(file)) return { bad: 'workbook', field };
      const { list, ...read } = readRows(file ?? pasted ?? '');
      const [{ rows, problems }, id] = [read, randomUUID()];
      const again: Form = pasted ? { list: pasted } : {};
      if (list) return { bad: 'which_phones', spot: CHECK, to: checkOf(form, id), typed: { event, form: id, sheet: JSON.stringify(list), ...again } };
      const whole = problems.find(({ code }) => code === 'columns' || code === 'too_big' || code === 'too_many');
      // One that is too long is not kept either.
      if (whole) return { bad: whole.code as Said, field, ...(whole.code !== 'columns' && { typed: {} }) };
      if (rows.length + problems.length === 0) return { bad: 'bad_list', field };
      return checked(form, id, read, again);
    },
  },
  // Which of the list's columns has the phones to text. It saves nothing either.
  'guests/phones': {
    page: (form) => checkOf(form, form.form),
    spot: () => 'phones',
    long: { bytes: 4 * MOST_BYTES, else: UNREADABLE },
    async work(form) {
      const [event, list] = [eventIn(form), listIn(form.sheet ?? '')];
      if (!event || !list || !isId(form.form ?? '')) return { ...UNREADABLE, to: guestsOf(form, '/import') };
      const chosen = /^\d{1,3}$/.test(form.phones ?? '') ? Number(form.phones) : -1;
      if (!list.phones[chosen]) return { bad: 'bad_phones', field: 'phones', spot: CHECK };
      return checked(form, form.form!, rowsOf(list, chosen), form.list ? { list: form.list } : {});
    },
  },
  'guests/import': {
    page: (form) => checkOf(form, form.form),
    // Only what the check page itself can put right is told there (CHECK).
    spot: () => 'import',
    long: { bytes: 4 * MOST_BYTES, else: UNREADABLE },
    async work(form) {
      const [event, rows] = [eventIn(form), rowsIn(form.rows ?? '')];
      if (!event || !rows || !isId(form.form ?? '')) return { ...UNREADABLE, to: guestsOf(form, '/import') };
      if (!LANGS.includes(form.language ?? '')) return { bad: 'bad_language', field: 'language', spot: CHECK };
      const agreed = readConsent(form, kit.now());
      if (!('consent' in agreed)) return { ...badConsent(agreed), spot: CHECK };
      const outcome = await addGuests(kit, event, rows, { language: form.language as Lang, consent: agreed.consent, form: form.form! });
      if (outcome === 'gone') return GONE;
      return { good: outcome.added + outcome.before > 0 ? nowOn(outcome) : 'all_listed', to: guestsOf(form) };
    },
  },
  'guests/answer': {
    page: (form) => guestsOf(form, isId(form.guest ?? '') ? `/${form.guest}` : ''),
    spot: (form) => `answer:${form.guest}`,
    async work(form) {
      const shown = toldIn(form.shown ?? '');
      const event = eventIn(form);
      if (!event || !shown) return UNREADABLE;
      const answer = form.answer === 'yes' || form.answer === 'no' ? form.answer : null;
      if (!answer && form.answer !== 'none') return { bad: 'bad_answer', field: 'answer' };
      const people = /^\d{1,2}$/.test(form.people ?? '') ? Number(form.people) : 0;
      if (answer === 'yes' && (people < 1 || people > MOST_IN_ANSWER)) return { bad: 'bad_people', field: 'people' };
      if (!await getGuest(kit, event, form.guest ?? '')) return { bad: 'guest_gone', to: guestsOf(form) };
      const outcome = await setAnswer(kit, form.guest ?? '', { answer, people: answer === 'yes' ? people : null }, 'team', shown);
      if (outcome === 'gone') return { bad: 'guest_gone', to: guestsOf(form) };
      return outcome === 'changed' ? { bad: 'answer_changed' } : { good: 'answered', to: guestsOf(form, `/${form.guest}`) };
    },
  },
  'guests/correct': {
    page: (form) => guestsOf(form, isId(form.guest ?? '') ? `/${form.guest}` : ''),
    spot: (form) => `correct:${form.guest}`,
    async work(form) {
      const [event, shown] = [eventIn(form), detailsIn(form.shown ?? '')];
      if (!event || !shown) return UNREADABLE;
      const who = whoIn(form);
      if ('bad' in who) return who;
      // Nothing that was typed is dropped unseen.
      const unused = form.consent === 'keep' && (['how', 'relation', 'last'] as const).find((field) => form[field]?.trim());
      if (unused) return { bad: 'correct_unused', field: unused };
      const agreed = form.consent === 'keep' ? { consent: null } : readConsent(form, kit.now());
      if (!('consent' in agreed)) return badConsent(agreed);
      const outcome = await getGuest(kit, event, form.guest ?? '') ? await correctGuest(kit, form.guest!, { ...who, ...agreed }, shown) : 'gone';
      if (outcome === 'gone') return { bad: 'guest_gone', to: guestsOf(form) };
      if (typeof outcome === 'object') {
        const { now } = outcome;
        const text = (lang: Lang) => fill(COPY[lang].correctChanged, { fields: detailNames(lang, differing(shown, now)) });
        // Their change, wherever nobody typed another one here.
        const theirs: [boolean, string, string][] = [
          [who.name === shown.name, 'name', now.name], [who.lastName === shown.lastName, 'last_name', now.lastName ?? ''], [who.phone === shown.phone, 'phone', showPhone(now.phone)], [who.language === shown.language, 'language', now.language],
        ];
        return { ok: false, text: { en: text('en'), fr: text('fr') }, typed: { ...form, shown: JSON.stringify(now), ...Object.fromEntries(theirs.flatMap(([untouched, field, value]) => (untouched ? [[field, value]] : []))) } };
      }
      if (outcome === 'unconfirmed') return { bad: 'correct_unconfirmed' };
      if (outcome === 'listed') return { bad: 'correct_listed', field: 'name' };
      if (outcome === 'consent') return { bad: 'correct_consent', field: 'consent' };
      return { good: outcome === 'saved' ? 'corrected' : `corrected_${outcome}`, to: guestsOf(form, `/${form.guest}`) };
    },
  },
  'guests/remove': {
    page: (form) => guestsOf(form),
    spot: () => 'remove',
    async work(form) {
      const event = eventIn(form);
      if (!event) return UNREADABLE;
      // Pressed twice, or a guest of another event.
      if (!await getGuest(kit, event, form.guest ?? '')) return { good: 'guest_gone', to: guestsOf(form) };
      await removeGuest(kit, form.guest!);
      return { good: 'removed', to: guestsOf(form) };
    },
  },
};

const badConsent = ({ bad, field }: ConsentRefused) => ({ bad: bad === 'lapsed' ? bad : `bad_${bad}`, field }) satisfies Outcome;

/** An outcome as the kit has it: with its sentence in both languages. */
const inWords = (outcome: Outcome): TeamOutcome => {
  if ('text' in outcome) return outcome;
  const said = 'good' in outcome ? outcome.good : outcome.bad;
  const changed = 'bad' in outcome ? outcome.changed ?? [] : [];
  const text = (lang: Lang) => (typeof said === 'function' ? said(lang) : fill(COPY[lang].said[said], { fields: fieldNames(lang, changed) }));
  const { to, field, typed, spot } = 'bad' in outcome ? outcome : { to: outcome.to };
  return { ok: 'good' in outcome, text: { en: text('en'), fr: text('fr') }, ...(to && { to }), ...(field && { field }), ...(typed && { typed }), ...(spot && { spot }) };
};
const FORMS: Record<string, TeamAction> = Object.fromEntries(Object.entries(ACTIONS).map(([name, { page, spot, work, long }]) => [
  name, { page, spot, work: async (form, file) => inWords(await work(form, file)), ...(long && { long: { bytes: long.bytes, else: inWords(long.else) } }) } satisfies TeamAction,
]));
const saidText = (said: Said) => ({ en: COPY.en.said[said], fr: COPY.fr.said[said] });

export async function POST(req: Request, { params }: { params: Promise<{ action: string[] }> }): Promise<Response> {
  return teamForms(kit, req, (await params).action.join('/'), FORMS, { unreadable: saidText('unreadable'), refused: saidText('refused') });
}
