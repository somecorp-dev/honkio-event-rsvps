import { createHash, randomUUID } from 'node:crypto';
import { daysBefore, type Kit, type L10n, type Mode, TIME_ZONES, toLocalInput, type Tx, zonedToUtc } from '@honkio/app-kit';
import { z } from 'zod';
import { newCode } from './code';
import { tables } from './db';
import { LONGEST_PLACE, LONGEST_TITLE } from './messages';

export const LONGEST_DESCRIPTION = 1000;
export const MOST_PEOPLE = 20;
const HOUR = 60 * 60_000;

const oneLine = (longest: number) => z.string().transform((typed) => typed.replace(/[\p{Cc}\s]+/gu, ' ').trim()).pipe(z.string().min(1).max(longest));
const whole = (least: number, most: number) => z.string().regex(/^\d{1,2}$/).transform(Number).pipe(z.number().min(least).max(most));

/** An event as its form has it, each value a text. */
export const EventFields = z.object({
  title: z.string(), place: z.string(), when: z.string(), time_zone: z.string(), description: z.string(), max_party: z.string(), remind_days: z.string(), remind_time: z.string(),
});
export type EventFields = z.output<typeof EventFields>;
export const EVENT_FIELDS = EventFields.keyof().options;

/** What the form sends, read. What is refused is named by its field: the first part of an issue's path. */
export const EventInput = z.object({
  title: oneLine(LONGEST_TITLE),
  place: oneLine(LONGEST_PLACE),
  description: z.string().transform((typed) => typed.replace(/\r\n?/g, '\n').replace(/[^\P{Cc}\n]/gu, ' ').trim()).pipe(z.string().max(LONGEST_DESCRIPTION)).transform((text) => text || null),
  // Some browsers add seconds to a time.
  when: z.string().transform((typed) => typed.slice(0, 16)),
  time_zone: z.string().refine((zone) => Object.hasOwn(TIME_ZONES, zone)),
  max_party: whole(1, MOST_PEOPLE),
  remind_days: whole(0, 3),
  remind_time: z.string().transform((typed) => typed.slice(0, 5)).pipe(z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/)),
}).transform(({ title, place, description, when, time_zone: timeZone, max_party: maxParty, remind_days: remindDays, remind_time: remindTime }, ctx) => {
  const start = zonedToUtc(when, timeZone);
  if (!start.ok) {
    ctx.addIssue({ code: 'custom', path: ['when'] });
    return z.NEVER;
  }
  if (start.date.getTime() - daysBefore(start.date, timeZone, remindDays, remindTime).getTime() < HOUR) {
    ctx.addIssue({ code: 'custom', path: ['remind_time'] });
    return z.NEVER;
  }
  return { title, place, description, startsAt: start.date, timeZone, maxParty, remindDays, remindTime };
});
export type EventInput = z.output<typeof EventInput>;

/** An event as the form shows it. */
export const fieldsOf = (event: EventInput): EventFields => ({
  title: event.title, place: event.place, when: toLocalInput(event.startsAt, event.timeZone), time_zone: event.timeZone, description: event.description ?? '',
  max_party: String(event.maxParty), remind_days: String(event.remindDays), remind_time: event.remindTime,
});

export type ChangedIn = Partial<Record<'title' | 'place' | 'when', number>>;

export interface Event extends EventInput {
  id: string;
  /** The end of its public page's address. */
  slug: string;
  plainLetters: boolean;
  /** Its own wording of the invitation, or null for the one on the settings page. */
  invitation: L10n | null;
  signupOpen: boolean;
  capacity: number | null;
  /** Raised with each change of what guests are told: the title, place, start and zone. */
  version: number;
  /** The version in which each of them last changed. Null when none did, or for an event changed before the app noted it (changedIn in knows.ts). */
  changedIn: ChangedIn | null;
  cancelledAt: Date | null;
  createdAt: Date;
  /** How many are on its list, in the mode the app is connected in. */
  guests: number;
  /** How many of all its guests a copy takes along: those who did not sign up themselves. */
  listed: number;
  /** How many people come with those who said yes, themselves included. */
  coming: number;
}

const EVENT = `select e.id, e.slug, e.title, e.place, e.description, e.starts_at as "startsAt", e.time_zone as "timeZone", e.max_party as "maxParty",
  e.remind_days as "remindDays", e.remind_time as "remindTime", e.plain_letters as "plainLetters", e.invitation, e.signup_open as "signupOpen", e.capacity,
  e.version, e.changed_in as "changedIn", e.cancelled_at as "cancelledAt", e.created_at as "createdAt",
  (select count(*)::int from rsvp_guests g where g.event_id = e.id and (g.only_mode is null or g.only_mode = $1)) as guests,
  (select count(*)::int from rsvp_guests g where g.event_id = e.id and g.source = 'list') as listed,
  (select coalesce(sum(coalesce(a.people, 1)), 0)::int from rsvp_guests g join rsvp_answers a on a.guest_id = g.id and a.mode = $1 where g.event_id = e.id and a.answer = 'yes') as coming
  from rsvp_events e`;

/** The mode the app is connected in. Outside a transaction: it has no part in one. */
export const modeOf = async (kit: Kit): Promise<Mode | null> => (await kit.connection.get())?.mode ?? null;

/** Those to come first, the next one on top; then those that have started, the last one on top. */
export async function listEvents(kit: Kit): Promise<Event[]> {
  const [db, mode] = [await tables(kit), await modeOf(kit)];
  return db.query<Event>(`${EVENT} order by e.starts_at > $2 desc, case when e.starts_at > $2 then e.starts_at end, e.starts_at desc, e.created_at desc, e.id`, [mode, kit.now()]);
}

export const isId = (text: string): boolean => /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(text);

/** `id` can come from an address or a form: null for anything that is no event's. */
export async function getEvent(kit: Kit, id: string): Promise<Event | null> {
  if (!isId(id)) return null;
  const [db, mode] = [await tables(kit), await modeOf(kit)];
  const [event] = await db.query<Event>(`${EVENT} where e.id = $2`, [mode, id]);
  return event ?? null;
}

/**
 * One change to an event at a time, kept whole or not at all, with the texts
 * that go with it. Every call to the kit in it gets the `tx`.
 */
export async function change<T>(kit: Kit, event: string, work: (tx: Tx) => Promise<T>): Promise<T> {
  return (await tables(kit)).tx(async (tx) => {
    await tx.lock(`event:${event}`);
    return work(tx);
  });
}

/** The id a form makes: pressing its button twice makes one, and going back to it to change something makes another. */
export const idFrom = (...sent: unknown[]): string => createHash('md5').update(JSON.stringify(sent)).digest('hex').replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, '$1-$2-$3-$4-$5');

/** `form`: an id made with the page the form is on. Answers the event's id. */
export async function createEvent(kit: Kit, input: EventInput, form: string = randomUUID()): Promise<string> {
  const id = idFrom(form, input);
  await change(kit, id, async (tx) => {
    if ((await tx.query('select 1 from rsvp_events where id = $1', [id])).length > 0) return;
    await tx.query(
      `insert into rsvp_events (id, slug, title, place, description, starts_at, time_zone, max_party, remind_days, remind_time, created_at)
       values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)`,
      [id, await freeSlug(tx, input.title), input.title, input.place, input.description, input.startsAt, input.timeZone, input.maxParty, input.remindDays, input.remindTime, kit.now()]);
  });
  return id;
}

/** What saveEvent (changes.ts) answers when nothing was saved: someone else changed these fields, which the form would undo. `now` is the event they made of it. */
export interface Changed { changed: (keyof EventFields)[]; now: EventFields }

/**
 * Answers the id of the copy, or null when there is no such event. It has the
 * event's settings and starts with no answers, and with sign-up closed. With
 * `guests` it has those of the list too, with the consent they gave, but never
 * those who signed up themselves: they agreed to texts about that event only.
 */
export async function copyEvent(kit: Kit, event: string, { guests, form = randomUUID() }: { guests: boolean; form?: string }): Promise<string | null> {
  const id = idFrom(form, event, guests);
  return change(kit, event, async (tx) => {
    const [from] = await tx.query<{ title: string }>('select title from rsvp_events where id = $1', [event]);
    if (!from) return null;
    if ((await tx.query('select 1 from rsvp_events where id = $1', [id])).length > 0) return id;
    await tx.query(
      `insert into rsvp_events (id, slug, title, place, description, starts_at, time_zone, max_party, remind_days, remind_time, plain_letters, invitation, capacity, created_at)
       select $2, $3, title, place, description, starts_at, time_zone, max_party, remind_days, remind_time, plain_letters, invitation, capacity, $4 from rsvp_events where id = $1`,
      [event, id, await freeSlug(tx, from.title), kit.now()]);
    if (guests) await copyGuests(kit, tx, event, id);
    return id;
  });
}

async function copyGuests(kit: Kit, tx: Tx, from: string, to: string): Promise<void> {
  const listed = await tx.query<{ id: string }>(`select id from rsvp_guests where event_id = $1 and source = 'list'`, [from]);
  const made = await tx.query<{ id: string; phone: string; name: string; language: 'en' | 'fr' }>(
    `insert into rsvp_guests (id, event_id, only_mode, source, name, last_name, phone, language, consent, code, created_at)
     select n.id, $1, g.only_mode, g.source, g.name, g.last_name, g.phone, g.language, g.consent, n.code, g.created_at
     from jsonb_to_recordset($2::jsonb) as n (guest uuid, id uuid, code text) join rsvp_guests g on g.id = n.guest returning id, phone, name, language`,
    [to, JSON.stringify(listed.map((guest) => ({ guest: guest.id, id: randomUUID(), code: newCode() })))]);
  // The kit then knows which of them have opted out.
  await kit.contacts.saveMany(made, { tx });
}

/**
 * With its guests and their answers, in test and live mode. Their texts that
 * have not gone out are cancelled. `shown.guests` is how many the page said go
 * with it (countAll): with another number now it deletes nothing, `changed`.
 */
export async function deleteEvent(kit: Kit, event: string, shown?: { guests: number }): Promise<'deleted' | 'changed' | 'gone'> {
  return change(kit, event, async (tx) => {
    if ((await tx.query('select 1 from rsvp_events where id = $1', [event])).length === 0) return 'gone';
    const guests = await tx.query<{ id: string }>('select id from rsvp_guests where event_id = $1', [event]);
    if (shown && shown.guests !== guests.length) return 'changed';
    await kit.contacts.deleteMany(guests.map(({ id }) => id), { tx });
    await tx.query('delete from rsvp_events where id = $1', [event]);
    return 'deleted';
  });
}

/** Every guest that goes when an event is deleted, those of the other mode as well. */
export async function countAll(kit: Kit, event: string): Promise<number> {
  const [row] = await (await tables(kit)).query<{ n: number }>('select count(*)::int as n from rsvp_guests where event_id = $1', [event]);
  return row!.n;
}

const LONGEST_SLUG = 40;
/** Letters that have no plain one under their mark. */
const SPELLED: Record<string, string> = { œ: 'oe', æ: 'ae', ø: 'o', ł: 'l', đ: 'd', ß: 'ss' };

/** "Fête de Noël" as fete-de-noel, cut between words. A title with no such letter is `event`. */
function slugOf(title: string): string {
  const words = title.toLowerCase().replace(/[œæøłđß]/g, (letter) => SPELLED[letter]!).normalize('NFD').replace(/\p{M}/gu, '').split(/[^a-z0-9]+/).filter(Boolean);
  let slug = words[0]?.slice(0, LONGEST_SLUG) ?? 'event';
  for (const word of words.slice(1)) {
    if (slug.length + 1 + word.length > LONGEST_SLUG) break;
    slug += `-${word}`;
  }
  return slug;
}

/** The first of open-house, open-house-2, … that no event has or had, which is then taken. */
async function freeSlug(tx: Tx, title: string): Promise<string> {
  await tx.lock('rsvp slugs');
  const slug = slugOf(title);
  const taken = new Set((await tx.query<{ slug: string }>('select slug from rsvp_slugs where slug = $1 or slug like $2', [slug, `${slug}-%`])).map((row) => row.slug));
  let free = slug;
  for (let n = 2; taken.has(free); n++) free = `${slug}-${n}`;
  await tx.query('insert into rsvp_slugs (slug) values ($1)', [free]);
  return free;
}

/** The zone of the event made last, for the next one. */
export async function lastZone(kit: Kit): Promise<string> {
  const [last] = await (await tables(kit)).query<{ zone: string }>('select time_zone as zone from rsvp_events order by created_at desc limit 1');
  return last?.zone ?? 'America/Toronto';
}
