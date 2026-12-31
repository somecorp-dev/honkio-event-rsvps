/** The reminders of those who are coming: when each goes out, and for whom there is none. */
import { DAY, daysBefore, fullestDay, type Kit, type Lang, limitOf, mayText, type Mode, PARTS_A_MINUTE, type TextConsent, type Tx } from '@honkio/app-kit';
import { tables } from './db';
import { change, getEvent, modeOf, type Event } from './events';
import { noteTexts } from './knows';
import { atHonkio, counter, fillOf, keyOf, ownOf, ready, sayLater, takeBack, type Ready } from './texts';

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
/** When a day is full a reminder goes out earlier, but never more days before the event than this. */
const EARLIEST = 3;
/** Of a day's limit, for all events. The rest is for answers. Even the smallest leaves one a day. */
const shareOf = (limit: number): number => Math.max(1, Math.floor(limit * 0.8));
/** For a guest whose reminder was not counted beforehand. */
const USUAL_PARTS = 2;

/** What a transaction that places reminders needs, and can't read within itself. */
export interface Able extends Ready {
  /** Whether the app is. Without, no reminder is placed or taken back: that is done when it is connected again (catchUp). */
  connected: boolean;
  /** How many texts may go out in a day. Null for no limit. */
  limit: number | null;
  /** Whom guests can ask, by the settings: a reminder says it. */
  contact: string;
  /** By the guests' ids, with those who wait for a place. */
  optedOut: ReadonlySet<string>;
  /** How many parts a guest's reminder has. */
  parts: ReadonlyMap<string, number>;
}

/**
 * To be called before the transaction. `guest` alone, or some, when it is about them, or
 * everyone who is coming. `as`: how the event is about to be, and `who`: how
 * that guest is. `known`: the mode, for a reply (ready).
 */
export async function readyToRemind(kit: Kit, eventId: string, { guest, as, who, known }: { guest?: string | readonly string[]; as?: Partial<Event>; who?: { name: string; language: Lang } | undefined; known?: Mode } = {}): Promise<Able> {
  const [db, texts, connection, event] = [await tables(kit), await ready(kit, known), await kit.connection.get(), await getEvent(kit, eventId)];
  const guests = (await db.query<{ id: string; name: string; language: Lang; code: string; people: number | null }>(
    `select g.id, g.name, g.language, g.code, a.people from rsvp_guests g left join rsvp_answers a on a.guest_id = g.id and a.mode = $1
     where g.event_id = $2 and case when $3::uuid[] is null then a.answer = 'yes' else g.id = any($3) end`, [texts.mode, eventId, guest === undefined ? null : [guest].flat()])).map((one) => ({ ...one, ...who }));
  // Those who wait for a place as well: one may be freed for them (nextInLine).
  const inLine = await db.query<{ id: string }>(`select g.id from rsvp_guests g join rsvp_answers a on a.guest_id = g.id and a.mode = $1 where g.event_id = $2 and a.reminder_of->>'why' = 'full'`, [texts.mode, eventId]);
  const contacts = await kit.contacts.getMany([...new Set([...guests, ...inLine].map(({ id }) => id))]);
  const is = event && { ...event, ...as };
  const counted = is ? await counter(kit, is, texts.address)('reminder', guests, (await kit.wording.get('reminder')).text) : [];
  return {
    ...texts, contact: (await ownOf(kit)).contact, connected: connection !== null, limit: connection && limitOf(connection), optedOut: new Set([...contacts.values()].flatMap(({ id, optedOutAt }) => (optedOutAt ? [id] : []))),
    parts: new Map(counted.map(({ segments, accents }, i) => [guests[i]!.id, segments - (is!.plainLetters ? accents : 0)])),
  };
}

/** Why someone who is coming gets none: no day had room, permission to text them ends before it, its time had passed when they said yes, or they texted STOP. */
type Why = 'full' | 'lapsed' | 'late' | 'optedOut';
/** rsvp_answers.reminder_of: what a reminder tells, and by which plan it was placed. With `why` there is none. */
interface Of { version: number; start: string; due: string; plain: boolean; people: number; contact?: string; parts: number; why?: Why }
const TOLD = ['version', 'start', 'due', 'plain', 'people', 'contact'] as const;

interface Row {
  row: string; no: number; at: Date | null; of: Of | null; answer: 'yes' | 'no' | null; unconfirmed: boolean;
  id: string; name: string; phone: string; language: Lang; code: string; people: number; consent: TextConsent;
}

/**
 * Brings the reminder of one guest in line with their answer: a yes places it,
 * and anything else frees its place. In the transaction that saves the answer,
 * under the event's lock. It is for the mode the app is connected in: what is
 * said in the other one gets its reminder when the app is back there (catchUp).
 */
export async function placeReminder(kit: Kit, tx: Tx, answerId: string, able: Able): Promise<void> {
  const [row] = await tx.query<{ event: string }>('select g.event_id as event from rsvp_answers a join rsvp_guests g on g.id = a.guest_id where a.id = $1', [answerId]);
  if (row && able.connected) await placeReminders(kit, tx, row.event, able, [answerId]);
}

/**
 * The same for everyone of an event, or for the rows of `only`: those who
 * answered first go first. Nothing happens to a reminder that is as it should
 * be, so doing it twice is the same as once. Texts that wait with an old day,
 * place or name are taken back and written again. With `anew` that is done to
 * all that wait: the guest was corrected. One that HonkIO sends within minutes,
 * or holds since its time because the day is full, stays when only the number of
 * people, the name or an accent is another: it might not come back in time. With
 * another place, title or contact it is written again all the same, for the time
 * it had or for now. Should the old one leave as well, the right one comes last.
 */
export async function placeReminders(kit: Kit, tx: Tx, eventId: string, able: Able, only: readonly string[] | null = null, anew = false): Promise<void> {
  const [event] = await tx.query<Pick<Event, 'title' | 'place' | 'startsAt' | 'timeZone' | 'remindDays' | 'remindTime' | 'plainLetters' | 'version' | 'cancelledAt'>>(
    `select title, place, starts_at as "startsAt", time_zone as "timeZone", remind_days as "remindDays", remind_time as "remindTime", plain_letters as "plainLetters", version, cancelled_at as "cancelledAt"
     from rsvp_events where id = $1`, [eventId]);
  if (!event) return;
  const { mode } = able;
  const now = kit.now();
  const due = daysBefore(event.startsAt, event.timeZone, event.remindDays, event.remindTime);
  const open = !event.cancelledAt && event.startsAt > now;
  const rows = await tx.query<Row>(
    `select a.id as row, a.reminder_no as no, a.reminder_at as at, a.reminder_of as of, a.answer, coalesce(a.people, 1) as people, g.source = 'signup' and a.confirmed_at is null as unconfirmed, g.id, g.name, g.phone, g.language, g.code, g.consent
     from rsvp_answers a join rsvp_guests g on g.id = a.guest_id
     where g.event_id = $1 and a.mode = $2 and (a.answer = 'yes' or a.reminder_of is not null) and ($3::uuid[] is null or a.id = any($3)) order by a.answered_at nulls last, a.id`, [eventId, mode, only]);

  const keyFor = ({ row, no }: { row: string; no: number }) => keyOf('reminder', row, no);
  const written = await kit.texts.getMany(rows.filter(({ at }) => at).map(keyFor), { mode, tx });
  const leaves = (row: Row, wanted: Of) => {
    const text = written.get(keyFor(row));
    return text !== undefined && atHonkio(text, now) && row.of?.version === wanted.version && row.of.start === wanted.start && row.of.contact === wanted.contact && text.phone === row.phone && mayText(row.consent, text.sendAt!);
  };
  const planned = rows.map((row) => ({
    ...row,
    // Someone who signed up themselves agreed to one text only, until they confirm.
    wanted: open && row.answer === 'yes' && !row.unconfirmed
      ? { version: event.version, start: event.startsAt.toISOString(), due: due.toISOString(), plain: event.plainLetters, people: row.people, contact: able.contact, parts: able.parts.get(row.id) ?? row.of?.parts ?? USUAL_PARTS } satisfies Of : null,
  })).filter(({ of, wanted }) => (wanted ? anew || !of || of.why !== undefined || TOLD.some((part) => of[part] !== wanted[part]) : of !== null))
    .filter((row) => !row.wanted || !leaves(row, row.wanted));
  if (planned.length === 0) return;

  // People before texts, and both before the lock: everything that has to do with either takes them in that order.
  await kit.contacts.saveMany(planned.filter(({ wanted }) => wanted).map(({ id, name, phone, language }) => ({ id, name, phone, language })), { tx });
  const { back, unsure, held, gone } = await takeBack(kit, tx, mode, planned.filter(({ at }) => at).map(keyFor));
  // One taken back tells nobody anything, and is written again under another key.
  if (back.size > 0) await tx.query('update rsvp_answers set told_by = told_by - $2::text[] where id = any($1)', [planned.filter((row) => back.has(keyFor(row))).map(({ row }) => row), [...back.keys()]]);
  // One that went out can't be taken back. Another follows only when the event is at another time.
  const left = planned.filter((row) => !gone.has(keyFor(row)) || (row.wanted && row.of?.start !== row.wanted.start));
  const freed = left.filter(({ wanted }) => !wanted);
  if (freed.length > 0) await tx.query('update rsvp_answers set reminder_at = null, reminder_of = null where id = any($1)', [freed.map(({ row }) => row)]);
  const toPlace = left.flatMap(({ wanted, ...row }) => (wanted ? [{ ...row, wanted }] : []));
  if (toPlace.length === 0) return;

  // After the event's own lock, always: another event may be placing its reminders in the same days.
  await tx.lock('reminders');
  const others = await tx.query<{ at: Date; parts: number }>(
    `select reminder_at as at, coalesce((reminder_of->>'parts')::int, $4) as parts from rsvp_answers where mode = $1 and reminder_at > $2 and id <> all($3)`,
    [mode, new Date(now.getTime() - DAY), toPlace.map(({ row }) => row), USUAL_PARTS]);
  const place = placesIn(others, able.limit, event, due, now);
  const placed = new Map<string, Date | Why>();
  /** Told anew of the event, at the time they had. */
  const stays = ({ of, at, wanted }: (typeof toPlace)[number]) => at !== null && at > now && of?.start === wanted.start && of.due === wanted.due;
  for (const row of [...toPlace.filter(stays), ...toPlace.filter((one) => !stays(one))]) {
    const { id, at, of, wanted, consent } = row;
    placed.set(row.row, able.optedOut.has(id) ? 'optedOut'
      : stays(row) && mayText(consent, at!) ? place.take(at!, wanted.parts)
      // It was on its way when the event changed, or HonkIO held it.
      : at && [back, unsure, held].some((some) => some.has(keyFor(row))) && of?.start === wanted.start && of.due === wanted.due && due <= now && mayText(consent, now) ? place.take(now, wanted.parts)
      : due <= now ? (mayText(consent, now) ? 'late' : 'lapsed')
      : !mayText(consent, due) ? 'lapsed'
      : place.find(wanted.parts) ?? 'full');
  }

  const numbers = await tx.query<{ row: string; no: number }>(
    `update rsvp_answers a set reminder_at = n.at, reminder_of = n.of, reminder_no = a.reminder_no + case when n.at is null then 0 else 1 end
     from jsonb_to_recordset($1::jsonb) as n (row uuid, at timestamptz, of jsonb) where a.id = n.row returning a.id as row, a.reminder_no as no`,
    [JSON.stringify(toPlace.map(({ row, wanted }) => { const at = placed.get(row)!; return typeof at === 'string' ? { row, at: null, of: { ...wanted, why: at } } : { row, at, of: wanted }; }))]);
  const noOf = new Map(numbers.map(({ row, no }) => [row, no]));
  const going = toPlace.flatMap((row) => { const at = placed.get(row.row)!; return typeof at === 'string' ? [] : [{ ...row, at }]; }).sort((a, b) => (a.id < b.id ? -1 : 1));
  const how = await sayLater(kit, tx, able, 'reminder', going.map(({ phone }) => phone));
  for (const { row, at, ...guest } of going) {
    await kit.texts.send({
      contactId: guest.id, message: 'reminder', fill: fillOf(event, guest, able.address), ...how.get(guest.phone), plain: event.plainLetters, key: keyOf('reminder', row, noOf.get(row)!),
      ...(at > now && { sendAt: at }), expiresAt: event.startsAt, keepUntil: event.startsAt, consent: guest.consent,
    }, { mode, tx });
  }
  await noteTexts(tx, event, going.map(({ row, language }) => ({ key: keyOf('reminder', row, noOf.get(row)!), language, wording: able.first.reminder })));
}

/**
 * The days a reminder of this event can go out on, the chosen one first. Each
 * holds 0.8 of the daily limit, all events together, and no more than can go
 * out before the last hour. Times that have passed are none.
 */
function placesIn(others: readonly { at: Date; parts: number }[], limit: number | null, { startsAt, timeZone, remindDays, remindTime }: Pick<Event, 'startsAt' | 'timeZone' | 'remindDays' | 'remindTime'>, due: Date, now: Date) {
  const taken = others.map(({ at, parts }) => ({ at: at.getTime(), parts }));
  const end = startsAt.getTime() - HOUR;
  const days = due <= now ? [] : Array.from({ length: EARLIEST - remindDays + 1 }, (_, i) => daysBefore(startsAt, timeZone, remindDays + i, remindTime)).filter((at) => at > now);
  /** Worked out when the day before it in this list is full, and from then on only counted down. */
  const rooms = new Map<number, { count: number; parts: number }>();
  const roomOn = (at: number) => {
    const room = rooms.get(at) ?? {
      count: limit === null ? Infinity : shareOf(limit) - fullestDay(taken.map((one) => one.at), at),
      // A reminder can be set for exactly an hour before the start: then for as many as go out in a minute.
      parts: PARTS_A_MINUTE * Math.max(1, Math.floor((end - at) / MINUTE)) - taken.filter((one) => one.at >= at && one.at <= Math.max(at, end)).reduce((sum, { parts }) => sum + parts, 0),
    };
    rooms.set(at, room);
    return room;
  };
  const take = (at: Date, parts: number): Date => {
    taken.push({ at: at.getTime(), parts });
    for (const [day, room] of rooms) {
      if (Math.abs(day - at.getTime()) < DAY) room.count--;
      if (at.getTime() >= day) room.parts -= parts;
    }
    return at;
  };
  const find = (parts: number): Date | null => {
    const at = days.find((day) => { const room = roomOn(day.getTime()); return room.count > 0 && room.parts >= parts; });
    return at ? take(at, parts) : null;
  };
  return { take, find };
}

/** Of someone whose no frees a place: whoever of the same event has waited longest for one and can be texted. */
export async function nextInLine(tx: Tx, answerId: string, optedOut: Able['optedOut']): Promise<Pick<Row, 'row' | 'id' | 'name' | 'phone' | 'language'> | null> {
  const [next] = await tx.query<Pick<Row, 'row' | 'id' | 'name' | 'phone' | 'language'>>(
    `select a.id as row, g.id, g.name, g.phone, g.language from rsvp_answers mine join rsvp_guests me on me.id = mine.guest_id
     join rsvp_guests g on g.event_id = me.event_id join rsvp_answers a on a.guest_id = g.id and a.mode = mine.mode
     where mine.id = $1 and mine.reminder_at is not null and a.answer = 'yes' and a.reminder_of->>'why' = 'full' and not g.id = any($2::uuid[]) order by a.answered_at, a.id limit 1`, [answerId, [...optedOut]]);
  return next ?? null;
}

/** For everyone of an event who has no place yet, after the daily limit was raised or others dropped out. False when the event is gone. */
export async function fitReminders(kit: Kit, eventId: string): Promise<boolean> {
  if (!await getEvent(kit, eventId)) return false;
  const able = await readyToRemind(kit, eventId);
  await change(kit, eventId, (tx) => placeReminders(kit, tx, eventId, able));
  return true;
}

/** `days` are those to come, with how many reminders go out on each; the rest is how many guests who are coming get none, and why. */
export type Reminders = Record<Why, number> & { days: { at: Date; count: number }[] };

export async function remindersOf(kit: Kit, eventId: string): Promise<Reminders> {
  const rows = await (await tables(kit)).query<{ at: Date | null; why: Why | null; n: number }>(
    `select a.reminder_at as at, a.reminder_of->>'why' as why, count(*)::int as n from rsvp_answers a join rsvp_guests g on g.id = a.guest_id
     where g.event_id = $1 and a.mode = $2 and a.answer = 'yes' and (a.reminder_at > $3 or a.reminder_of->>'why' is not null) group by 1, 2 order by 1`, [eventId, await modeOf(kit), kit.now()]);
  const none = (why: Why) => rows.find((row) => row.why === why)?.n ?? 0;
  return { days: rows.flatMap(({ at, n }) => (at ? [{ at, count: n }] : [])), full: none('full'), lapsed: none('lapsed'), late: none('late'), optedOut: none('optedOut') };
}

/** Whether invitations and reminders together, of all events, are more than may go out in a day on any of these days. */
export async function crowded(kit: Kit, days: Reminders['days']): Promise<boolean> {
  const connection = await kit.connection.get();
  const limit = connection && limitOf(connection);
  if (!connection || limit === null || days.length === 0) return false;
  const moments = await (await tables(kit)).query<{ at: Date }>(
    `select at from rsvp_answers, lateral (values (invited_at), (asked_again_at), (reminder_at)) as t (at) where mode = $1 and at > $2 and at < $3`,
    [connection.mode, new Date(days[0]!.at.getTime() - DAY), new Date(days.at(-1)!.at.getTime() + DAY)]);
  const all = moments.map(({ at }) => at.getTime());
  return days.some(({ at }) => fullestDay(all, at.getTime()) > limit);
}

/** How many guests who are coming get no reminder because no day had room for it. */
export const reminderGap = async (kit: Kit, eventId: string): Promise<number> => (await remindersOf(kit, eventId)).full;
