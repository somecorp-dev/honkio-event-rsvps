import { type About, type Attention, canadianPhone, clean, type Kit, type Lang, type List, LONGEST_NAME, type Mode, MOST_ROWS, plain, type Problem, type Row, type TextConsent, type Tx } from '@honkio/app-kit';
import { z } from 'zod';
import { newCode } from './code';
import { tables } from './db';
import { change, idFrom, isId, modeOf } from './events';
import { answer } from './hear';
import { placeReminder, readyToRemind } from './reminders';
import { WAITS } from './signup';
import { answersTo, askedAnew, byGuest, keyOf } from './texts';

/** A reply can come from more people than the event allows a guest, and then the team decides. As many as the kit reads. */
export const MOST_IN_ANSWER = 99;

export interface Guest {
  id: string;
  /** What the texts say. */
  name: string;
  /** Beside `name` when the team gave it apart: fullName has both. */
  lastName: string | null;
  /** As +16135550123. */
  phone: string;
  language: Lang;
  source: 'list' | 'signup';
  consent: TextConsent;
  /** The end of their personal link. */
  code: string;
  createdAt: Date;
  /** How they stand, by the answer that counts. `unconfirmed`: they signed up themselves, and have not replied YES yet, or NO. */
  state: 'not_invited' | 'invited' | 'yes' | 'no' | 'unconfirmed';
  invitedAt: Date | null;
  answer: 'yes' | 'no' | null;
  /** How many a yes is for, themselves included. It stays when they say no, for a yes without a number later. */
  people: number | null;
  answeredAt: Date | null;
  via: 'text' | 'link' | 'team' | null;
  /** They texted STOP. */
  optedOut: boolean;
  /** Replies that are no clear yes or no, and texts that did not get through. */
  look: Attention[];
  /** Another guest of the event has the same phone. */
  shares: boolean;
}

export const STATES = ['not_invited', 'invited', 'yes', 'no', 'unconfirmed', 'opted_out', 'look'] as const;
export type State = (typeof STATES)[number];
export interface Filter { search?: string | undefined; state?: State | undefined }

export const fullName = ({ name, lastName }: Pick<Guest, 'name' | 'lastName'>): string => (lastName ? `${name} ${lastName}` : name);

/** Whether a guest is in a state. Someone who is coming can have opted out as well, and need a look. */
export const isIn = (guest: Guest, state: State): boolean => (state === 'opted_out' ? guest.optedOut : state === 'look' ? guest.look.length > 0 : guest.state === state);

/** `search`: words of the name in any order, without regard to accents, or digits of the phone. */
export function matches(guest: Guest, { search = '', state }: Filter): boolean {
  if (state && !isIn(guest, state)) return false;
  const words = plain(search);
  if (!words) return search.trim() === '';
  const digits = words.replaceAll(' ', '');
  // The 1 of the country may be typed or not.
  if (/^\d{3,}$/.test(digits)) return guest.phone.includes(digits);
  const name = plain(fullName(guest));
  return words.split(' ').every((word) => name.includes(word));
}

const ORDER = new Intl.Collator('fr-CA', { numeric: true });
/** By last name, or by the only name there is. */
const inOrder = (a: Guest, b: Guest) => ORDER.compare(a.lastName ?? a.name, b.lastName ?? b.name) || ORDER.compare(a.name, b.name) || a.createdAt.getTime() - b.createdAt.getTime() || ORDER.compare(a.id, b.id);

/** Someone who signed up while the app was in one mode is there in that mode only. */
const HERE = '(g.only_mode is null or g.only_mode = $1)';

/** The guest's row in rsvp_answers and the number of their last invitation, null where there is no row. */
interface Invited { row: string | null; no: number | null }

async function read(kit: Kit, event: string, id: string | null): Promise<Guest[]> {
  if (!isId(event)) return [];
  const [db, mode] = [await tables(kit), await modeOf(kit)];
  const rows = await db.query<Omit<Guest, 'optedOut' | 'look'> & Invited>(
    `select g.id, g.name, g.last_name as "lastName", g.phone, g.language, g.source, g.consent, g.code, g.created_at as "createdAt",
       case when ${WAITS} then 'unconfirmed' when a.answer is not null then a.answer when a.invited_at is not null then 'invited' else 'not_invited' end as state,
       a.invited_at as "invitedAt", a.answer, a.people, a.answered_at as "answeredAt", a.via, a.id as row, a.invite_no as no,
       exists (select 1 from rsvp_guests o where o.phone = g.phone and o.event_id = g.event_id and o.id <> g.id and (o.only_mode is null or o.only_mode = $1)) as shares
     from rsvp_guests g left join rsvp_answers a on a.guest_id = g.id and a.mode = $1
     where g.event_id = $2 and ${HERE} and ($3::uuid is null or g.id = $3)`, [mode, event, id]);
  const invited = rows.filter(({ state }) => state === 'invited');
  const [contacts, { items }, invitations] = await Promise.all([kit.contacts.getMany(rows.map((guest) => guest.id)), kit.replies.needsAttention({ limit: 10_000 }), kit.texts.getMany(invited.flatMap(({ row, no }) => [keyOf('invitation', row!, no!), keyOf('again', row!, no!)]), { ...(mode && { mode }) })]);
  for (const guest of invited) if (askedAnew(invitations, guest.row!, guest.no!)) guest.state = 'not_invited';
  const look = byGuest(items);
  // The kit has another phone where theirs was corrected in the other mode, until they are texted in this one.
  const out = ({ id: of, phone }: Pick<Guest, 'id' | 'phone'>) => { const contact = contacts.get(of); return contact?.phone === phone && contact.optedOutAt !== null; };
  return rows.map(({ row, no, ...guest }) => ({ ...guest, optedOut: out(guest), look: look({ id: guest.id, row }) })).sort(inOrder);
}

/** The guests of an event that `by` fits, with their answers in the mode the app is connected in. */
export async function listGuests(kit: Kit, event: string, by: Filter = {}): Promise<Guest[]> {
  return (await read(kit, event, null)).filter((guest) => matches(guest, by));
}

/** Null for anyone who is not on this event's list. */
export async function getGuest(kit: Kit, event: string, id: string): Promise<Guest | null> {
  return isId(id) ? (await read(kit, event, id))[0] ?? null : null;
}

/** The people who are coming, themselves included, and the guests who said yes, said no, or have not answered. */
export interface Headcount { people: number; yes: number; no: number; silent: number }

export async function headcount(kit: Kit, event: string): Promise<Headcount> {
  const [row] = await (await tables(kit)).query<Headcount>(
    `select coalesce(sum(coalesce(a.people, 1)) filter (where a.answer = 'yes'), 0)::int as people, (count(*) filter (where a.answer = 'yes'))::int as yes,
       (count(*) filter (where a.answer = 'no' and not (${WAITS})))::int as no, (count(*) filter (where a.answer is null))::int as silent
     from rsvp_guests g left join rsvp_answers a on a.guest_id = g.id and a.mode = $1 where g.event_id = $2 and ${HERE}`, [await modeOf(kit), event]);
  return row!;
}

const nameField = z.string().min(1).max(LONGEST_NAME).refine((name) => clean(name) === name && name.isWellFormed());
const Rows = z.array(z.object({
  line: z.int().min(0), name: nameField, lastName: nameField.nullable(), phone: z.string().refine((phone) => canadianPhone(phone) === phone), language: z.enum(['en', 'fr']).nullable(),
})).min(1).max(MOST_ROWS);

const Problems = z.array(z.object({ line: z.int().min(0), code: z.enum(['phone', 'abroad', 'name', 'language', 'columns', 'scientific', 'too_big', 'too_many']) })).max(MOST_ROWS);

// Longer than what readList leaves of a cell, in letters of two parts.
const text = z.string().max(160).refine((typed) => clean(typed) === typed.trim() && typed.isWellFormed());
const column = { letter: z.string().regex(/^[A-Z]{1,2}$/), heading: text };
const columns = z.array(z.object(column)).max(200);
const skipped = z.array(z.object({ line: z.int().min(0), text })).max(20);
const Columns = z.object({ phone: z.object(column).nullable(), unused: columns, skipped });
const Lists = z.object({
  phones: z.array(z.object({ ...column, example: text })).min(1).max(200), empty: columns, unused: columns, skipped,
  rows: z.array(z.object({ line: z.int().min(0), name: text, lastName: text.nullable(), language: text, phones: z.array(text).max(200) })).min(1).max(MOST_ROWS),
});

export function parsed<T>(json: string, as: z.ZodType<T>): T | null {
  try {
    return as.safeParse(JSON.parse(json)).data ?? null;
  } catch {
    return null;
  }
}

/** The rows the preview sends back, as JSON. Null for any that readRows would not have made. */
export const rowsIn = (json: string): Row[] | null => parsed(json, Rows);
/** The rows it left out, to say so again. */
export const problemsIn = (json: string): Problem[] => parsed(json, Problems) ?? [];
/** What it made of the columns, to say so again. */
export const aboutIn = (json: string): About | null => parsed(json, Columns);
/** The list whose column of phones is being chosen. Null for any that readList would not have made. */
export const listIn = (json: string): List | null => parsed(json, Lists);
/** The answer a guest's page showed. Null for anything else. */
export const toldIn = (json: string): Told | null => parsed(json, z.object({ answer: z.enum(['yes', 'no']).nullable(), people: z.int().nullable() }));

type Who = Pick<Guest, 'name' | 'lastName' | 'phone'>;
/** `sure`: there to stay. A sign-up nobody has confirmed goes after a while, and one made in test mode is not there in live mode. */
type Listed = Who & { id: string; sure: boolean };

const withPhones = (db: Pick<Kit['db'], 'query'>, mode: string | null, event: string, phones: readonly string[]): Promise<Listed[]> => db.query<Listed>(
  `select g.id, g.name, g.last_name as "lastName", g.phone, (g.source = 'list' or (g.only_mode = 'LIVE' and a.confirmed_at is not null)) as sure
   from rsvp_guests g left join rsvp_answers a on a.guest_id = g.id and a.mode = $1 where g.event_id = $2 and ${HERE} and g.phone = any($3) order by g.name, g.id`, [mode, event, phones]);

const namesByPhone = (listed: Listed[]) => new Map([...Map.groupBy(listed, ({ phone }) => phone)].map(([phone, guests]) => [phone, guests.map(fullName)]));

/** The names of the guests who have each of these phones, on an event's list. */
export async function phonesOn(kit: Kit, event: string, phones: readonly string[]): Promise<Map<string, string[]>> {
  return namesByPhone(await withPhones(await tables(kit), await modeOf(kit), event, phones));
}

/** The same for a phone and a name written in any way: without regard to case, accents, spaces and hyphens, or to which part is the last name. */
const samePerson = (who: Who): string => `${who.phone} ${plain(fullName(who)).replaceAll(' ', '') || fullName(who)}`;

/** Which rows are new guests, which are on the list `already`, and which are there `twice`, after another row for the same person. */
function sort<R extends Who>(rows: readonly R[], listed: Listed[]): { fresh: R[]; already: R[]; twice: R[] } {
  const [there, seen] = [new Set(listed.filter(({ sure }) => sure).map(samePerson)), new Set<string>()];
  const sorted = { fresh: [] as R[], already: [] as R[], twice: [] as R[] };
  for (const row of rows) {
    const who = samePerson(row);
    sorted[there.has(who) ? 'already' : seen.has(who) ? 'twice' : 'fresh'].push(row);
    seen.add(who);
  }
  return sorted;
}

/** Whether changing a guest makes them another one of the event, by phone and name. Someone who is there twice as it is can still be put right. */
export async function isListed(tx: Tx, mode: Mode, event: string, id: string, from: Who, to: Who): Promise<boolean> {
  if (samePerson(from) === samePerson(to)) return false;
  return (await withPhones(tx, mode, event, [to.phone])).some((other) => other.sure && other.id !== id && samePerson(other) === samePerson(to));
}

/** What adding these rows would do now, and the names on the list with each of their phones. */
export async function sortRows(kit: Kit, event: string, rows: readonly Row[]): Promise<ReturnType<typeof sort<Row>> & { phones: Map<string, string[]> }> {
  const listed = await withPhones(await tables(kit), await modeOf(kit), event, rows.map(({ phone }) => phone));
  return { ...sort(rows, listed), phones: namesByPhone(listed) };
}

/**
 * Puts them on an event's list, all or nobody, but for those who are there
 * with the same phone and name, and rows that repeat another. `form` is an id
 * made with the page the form is on: the same rows from it are the same
 * guests, however often it is sent, and whoever it added before stays as they
 * are, for they may have been corrected since. `language` is for rows without
 * one. It answers how many were added, how many rows were left out, and how
 * many guests the form had added before.
 */
export async function addGuests(kit: Kit, event: string, rows: readonly Row[], { language, consent, form }: { language: Lang; consent: TextConsent; form: string }): Promise<{ added: number; left: number; before: number } | 'gone'> {
  const mode = await modeOf(kit);
  return change(kit, event, async (tx) => {
    if ((await tx.query('select 1 from rsvp_events where id = $1', [event])).length === 0) return 'gone';
    const all = rows.map(({ line, name, lastName, phone, language: own }) => ({ id: idFrom(form, event, line, name, lastName, phone), name, lastName, phone, language: own ?? language }));
    // Under the event's lock: another tab can have added them since the page was opened.
    const mine = new Set((await tx.query<{ id: string }>('select id from rsvp_guests where id = any($1::uuid[])', [all.map(({ id }) => id)])).map(({ id }) => id));
    const news = sort(all, await withPhones(tx, mode, event, all.map(({ phone }) => phone))).fresh.filter(({ id }) => !mine.has(id));
    await tx.query(
      `insert into rsvp_guests (id, event_id, source, name, last_name, phone, language, consent, code, created_at)
       select id, $1, 'list', name, "lastName", phone, language, $3, code, $4 from jsonb_to_recordset($2::jsonb) as n (id uuid, name text, "lastName" text, phone text, language text, code text)`, [event, JSON.stringify(news.map((guest) => ({ ...guest, code: newCode() }))), JSON.stringify(consent), kit.now()]);
    // The kit then knows which of them have opted out. It refuses all of them for one phone that is none.
    await kit.contacts.saveMany(news.map(({ id, name, phone, language: theirs }) => ({ id, name, phone, language: theirs })), { tx });
    return { added: news.length, left: all.length - news.length - mine.size, before: mine.size };
  });
}

/** One change to a guest, under their event's lock. Null when they are not, or no longer, on a list. */
export async function eventOf(kit: Kit, id: string): Promise<string | null> {
  if (!isId(id)) return null;
  const [row] = await (await tables(kit)).query<{ event: string }>(`select g.event_id as event from rsvp_guests g where g.id = $2 and ${HERE}`, [await modeOf(kit), id]);
  return row?.event ?? null;
}

/** Off the list, from test and live mode, with their answers. Their texts that have not gone out are cancelled. */
export async function removeGuest(kit: Kit, id: string): Promise<void> {
  const event = await eventOf(kit, id);
  if (!event) return;
  await change(kit, event, async (tx) => {
    await kit.contacts.delete(id, { tx });
    await tx.query('delete from rsvp_guests where id = $1', [id]);
  });
}

export type Told = Pick<Guest, 'answer' | 'people'>;

/**
 * What a guest told the team, by phone or in person: it counts from now on, and
 * no text goes out. Null takes back an answer set by mistake. `shown` is the
 * answer on the page: with another one there by now, such as from a text that
 * came in meanwhile, nothing is saved and it answers `changed`.
 */
export async function setAnswer(kit: Kit, id: string, { answer: said, people }: Told, via: NonNullable<Guest['via']>, shown?: Told): Promise<'saved' | 'changed' | 'gone'> {
  const [event, mode] = [await eventOf(kit, id), await modeOf(kit)];
  if (!event || !mode) return 'gone';
  const ready = await readyToRemind(kit, event, { guest: id });
  return change(kit, event, async (tx) => {
    if ((await tx.query('select 1 from rsvp_guests where id = $1', [id])).length === 0) return 'gone';
    if (shown) {
      const [now = { answer: null, people: null }] = await tx.query<Told>('select answer, people from rsvp_answers where mode = $1 and guest_id = $2', [mode, id]);
      const same = (a: Told, b: Told) => a.answer === b.answer && (a.answer !== 'yes' || (a.people ?? 1) === (b.people ?? 1));
      if (!same(now, shown) && !same(now, { answer: said, people })) return 'changed';
    }
    const [row] = await tx.query<{ id: string }>('insert into rsvp_answers (mode, guest_id) values ($1, $2) on conflict (mode, guest_id) do update set mode = excluded.mode returning id', [mode, id]);
    if (said) await answer(kit, tx, row!.id, { answer: said, people: said === 'yes' ? people : null, at: kit.now(), via, ready, quiet: true });
    else {
      const [{ thanks }] = await tx.query<{ thanks: number }>('update rsvp_answers set answer = null, answered_at = null, via = null where id = $1 returning thanks', [row!.id]) as [{ thanks: number }];
      await kit.texts.cancelMany(answersTo(row!.id, thanks), { mode, tx });
      await placeReminder(kit, tx, row!.id, ready);
    }
    return 'saved';
  });
}
