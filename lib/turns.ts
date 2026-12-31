/** When texts that go out now would leave: after those before them, at the pace of the number, and as the daily limit has room. */
import { DAY, type Kit, limitOf, type Mode, PARTS_A_MINUTE, roomNow } from '@honkio/app-kit';
import { tables } from './db';
import type { Event } from './events';
import { keyOf, keysAnew } from './texts';

const PART = 60_000 / PARTS_A_MINUTE;
/** Of a text that was not counted. */
export const USUAL_PARTS = 2;
/** The app looks for room again every few minutes. And a page is read for some before its button is pressed. */
const SLACK = 5 * 60_000;

/** What is before new texts, and how much of the day is used. */
export interface Queue {
  /** Null for no limit. */
  limit: number | null;
  /** When one of those that count now does so no longer, the soonest first. */
  frees: number[];
  /** When invitations and reminders are due that have a time, the soonest first. One whose time has passed waits at HonkIO for room, and takes it before a text from here. */
  others: number[];
  /** Texts that wait here and leave before the news: answers to guests, and news of other events. */
  ahead: number;
}

const upTo = (last: number) => Array.from({ length: last + 1 }, (_, n) => n);

/**
 * Asks HonkIO how much was sent, so not for inside a transaction. `event` is
 * the one to tell of, as it will be: what waits for it in its old words is
 * taken back, and counts for nothing. It goes by when texts really left, which
 * can be hours after the time they had.
 */
export async function queueOf(kit: Kit, mode: Mode, event: Pick<Event, 'id' | 'version' | 'startsAt' | 'cancelledAt'>, news: 'changed' | 'cancelled'): Promise<Queue> {
  const [db, now, connection] = [await tables(kit), kit.now(), await kit.connection.check(true)];
  // No text goes out after the start of its event.
  const rows = await db.query<{ row: string; own: boolean; invite: number; thanks: number; reminder: number; version: number; off: boolean }>(
    `select a.id as row, e.id = $3 as own, a.invite_no as invite, a.thanks, a.reminder_no as reminder, e.version, e.cancelled_at is not null as off
     from rsvp_events e join rsvp_guests g on g.event_id = e.id join rsvp_answers a on a.guest_id = g.id and a.mode = $1 where e.starts_at > $2`, [mode, new Date(now.getTime() - DAY), event.id]);
  // The texts sent with `first`, but for those of this event that are taken back.
  const first = new Set<string>();
  const every = rows.flatMap(({ row, own, invite, thanks, reminder, version, off }) => {
    const answers = [...upTo(invite).map((n) => keyOf('confirm', row, n)), ...upTo(thanks).flatMap((n) => [keyOf('thanks', row, n), keyOf('sorry', row, n)]), keyOf('full', row, 0)];
    const [changes, cancels] = [upTo(version).slice(2).flatMap((n) => keysAnew('changed', row, n)), off ? keysAnew('cancelled', row, 0) : []];
    const goes = !own ? [...answers, ...changes, ...cancels] : news === 'cancelled' ? cancels : [...answers, ...(version === event.version ? changes : [])];
    for (const key of goes) first.add(key);
    return [...answers, ...changes, ...cancels, ...upTo(invite).flatMap((n) => [keyOf('invitation', row, n), keyOf('again', row, n)]), ...upTo(reminder).map((n) => keyOf('reminder', row, n))].map((key) => [key, own] as const);
  });
  const stopped = new Set(news === 'cancelled' ? every.flatMap(([key, own]) => (own ? [key] : [])) : []);
  const texts = [...await kit.texts.getMany(every.map(([key]) => key), { mode })];
  const ahead = texts.filter(([key, { state }]) => state === 'waiting' && first.has(key)).length;

  const limit = connection?.mode === mode ? limitOf(connection) : null;
  if (!connection || limit === null) return { limit: null, frees: [], others: [], ahead };
  const others = texts.flatMap(([key, { state, sendAt }]) => ((state === 'waiting' || state === 'scheduled') && sendAt && !stopped.has(key) ? [sendAt.getTime()] : [])).sort((a, b) => a - b);
  const left = texts.flatMap(([, { leftAt }]) => (leftAt && leftAt.getTime() > now.getTime() - DAY ? [leftAt.getTime()] : [])).sort((a, b) => a - b);
  // HonkIO knows best. When it doesn't answer, at least what this app knows of went out.
  const [room, known] = [roomNow(connection), !connection.trouble && connection.answer !== null];
  const used = Math.max(0, known ? limit - room : Math.max(left.length, Number.isFinite(room) ? limit - room : 0));
  // Of the others nobody here knows when they were sent: just now, to be sure.
  const latest = used > 0 ? left.slice(-used) : [];
  const frees = [...latest.map((at) => at + DAY + SLACK), ...Array.from({ length: used - latest.length }, () => now.getTime() + DAY + SLACK)].sort((a, b) => a - b);
  return { limit, frees, others, ahead };
}

export interface Turn {
  /** When it has left. */
  at: Date;
  /** Not in one go with the first ones: there was no room. */
  waits: boolean;
}
/** The turn of each of these texts, given as their parts, or null for one that would not leave before `end`. */
export function turnsIn({ limit, frees: before, others: due, ahead }: Queue, texts: readonly number[], now: Date, end: Date): (Turn | null)[] {
  const [frees, others] = [[...before], [...due]];
  // The same for all who press within these minutes, or the number would drop while they read.
  let at = (Math.floor(now.getTime() / SLACK) + 1) * SLACK;
  let waits = false;
  /** The first moment from `from` on that has room. */
  const roomFrom = (from: number): number => {
    while (frees.length > 0 && frees[0]! <= from) frees.shift();
    return limit === null || frees.length < limit ? from : frees[frees.length - limit]!;
  };
  const turns: (Turn | null)[] = [];
  for (const parts of [...Array.from({ length: ahead }, () => USUAL_PARTS), ...texts]) {
    let next = roomFrom(at);
    // Whatever is due by then takes the room first.
    while (others.length > 0 && others[0]! <= next && next <= end.getTime()) {
      frees.push(roomFrom(Math.max(at, others.shift()!)) + DAY + SLACK);
      next = roomFrom(at);
    }
    if (next > at) [at, waits] = [next, true];
    if (at > end.getTime()) turns.push(null);
    else {
      frees.push(at + DAY + SLACK);
      at += parts * PART;
      turns.push(at < end.getTime() ? { at: new Date(at), waits } : null);
    }
  }
  return turns.slice(ahead);
}
