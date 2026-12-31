/** What the texts that wait for their turn cost once an event is as it is about to be. They were approved at the price of before. */
import { daysBefore, type Kit, type L10n, type Lang, mayText, type TextConsent } from '@honkio/app-kit';
import { tables } from './db';
import type { Event } from './events';
import type { Able } from './reminders';
import { counter, keyOf, sayLater } from './texts';

export interface Price { parts: number; /** Null when HonkIO's price is not known now. */ cents: number | null }
/** `count` invitations and reminders are still to go out after the change, at this price, and `was` is that of those that wait now. */
export interface Dearer extends Price { count: number; was: Price }

/** Whether it comes to more than a page said, which is null when it said nothing. */
export const costsMore = (now: Price | null, shown: Price | null): boolean =>
  now !== null && (shown === null || now.parts > shown.parts || (now.cents !== null && (shown.cents === null || now.cents > shown.cents)));

export async function invitationOf(kit: Kit, { invitation }: Pick<Event, 'invitation'>): Promise<L10n> {
  const { text } = await kit.wording.get('invitation');
  return { en: invitation?.en || text.en, fr: invitation?.fr || text.fr };
}

interface Row {
  row: string; id: string; name: string; phone: string; language: Lang; code: string; consent: TextConsent; people: number; coming: boolean;
  invite: number; reminder: number; at: Date | null; told: number; of: { version: number; start: string; due: string; plain: boolean; people: number; contact?: string; why?: string } | null;
}
const rowsOf = async (kit: Kit, event: string, { mode }: Able): Promise<Row[]> => (await tables(kit)).query<Row>(
  `select a.id as row, g.id, g.name, g.phone, g.language, g.code, g.consent, coalesce(a.people, 1) as people, a.answer is not distinct from 'yes' and not (g.source = 'signup' and a.confirmed_at is null) as coming,
     a.invite_no as invite, a.reminder_no as reminder, a.reminder_at as at, coalesce(a.told_version, 0) as told, a.reminder_of as of
   from rsvp_guests g join rsvp_answers a on a.guest_id = g.id and a.mode = $2 where g.event_id = $1`, [event, mode]);

/** The parts of a reminder to each of them, some of whom are told how to opt out in it. */
async function reminderParts(kit: Kit, event: Event, able: Able, rows: readonly Row[]): Promise<number> {
  if (rows.length === 0) return 0;
  const how = await (await tables(kit)).tx((tx) => sayLater(kit, tx, able, 'reminder', rows.map(({ phone }) => phone)));
  const { text } = await kit.wording.get('reminder');
  let parts = 0;
  for (const first of [false, true]) parts += await partsOf(kit, event, able, 'reminder', rows.filter(({ phone }) => (how.get(phone)?.wording !== undefined) === first), first ? able.first.reminder : text);
  return parts;
}
async function partsOf(kit: Kit, event: Event, { address }: Able, message: 'invitation' | 'again' | 'reminder', rows: readonly Row[], wording: L10n): Promise<number> {
  const counted = await counter(kit, event, address)(message, rows, wording);
  return counted.reduce((sum, { segments, accents }) => sum + segments - (event.plainLetters ? accents : 0), 0);
}

/**
 * What waits, once `next` is saved: invitations, those that ask again, and the
 * reminders, with those that a new day brings back. Null when that is no more
 * than what waits now, or when HonkIO charges nothing. `letters`: the event
 * itself is the same, and every text is written again (setPlainLetters).
 */
export async function dearer(kit: Kit, next: Event, able: Able, letters = false): Promise<Dearer | null> {
  const [db, now, rows] = [await tables(kit), kit.now(), await rowsOf(kit, next.id, able)];
  const waiting = new Map((await db.query<{ key: string; message: 'invitation' | 'again' | 'reminder'; language: Lang; body: string; at: Date | null }>(
    `select key, message, language, body, send_at as at from honkio_kit_outbox where mode = $1 and key = any($2) and state in ('waiting', 'scheduled') and cancel_asked_at is null`,
    [able.mode, rows.flatMap(({ row, invite, reminder }) => [keyOf('invitation', row, invite), keyOf('again', row, invite), keyOf('reminder', row, reminder)])])).map((text) => [text.key, text]));

  // Links are as long for everyone, so two texts that differ in nothing else are counted once.
  const lengths = new Map<string, number>();
  const partsNow = async (key: string, code: string): Promise<number> => {
    const { message, language, body } = waiting.get(key)!;
    // Braces that someone typed are no fill-in, and count as much as these.
    const text = body.replaceAll(code, 'x'.repeat(code.length)).replaceAll('{{', '[[');
    if (!lengths.has(text)) lengths.set(text, (await kit.wording.render(message, language, {}, { wording: { en: text, fr: text } })).segments);
    return lengths.get(text)!;
  };

  const due = daysBefore(next.startsAt, next.timeZone, next.remindDays, next.remindTime);
  const [start, then] = [next.startsAt.toISOString(), due.toISOString()];
  const ahead = next.startsAt > now;
  const anew: Record<'invitation' | 'again' | 'reminder', Row[]> = { invitation: [], again: [], reminder: [] };
  let [was, will, count] = [0, 0, 0];
  for (const row of rows) {
    for (const message of ['invitation', 'again'] as const) {
      const key = keyOf(message, row.row, row.invite);
      if (!waiting.has(key)) continue;
      const parts = await partsNow(key, row.code);
      was += parts;
      const stays = (waiting.get(key)!.at ?? now) < next.startsAt;
      if (stays) count++;
      if (stays && (letters || row.told < next.version)) anew[message].push(row);
      else if (stays) will += parts;
    }
    const key = keyOf('reminder', row.row, row.reminder);
    const waits = waiting.has(key);
    const parts = waits ? await partsNow(key, row.code) : 0;
    was += parts;
    if (!ahead || !row.coming || able.optedOut.has(row.id)) continue;
    const same = row.of !== null && row.of.start === start && row.of.due === then;
    // One that went out is not sent again for the same time, and nor is one placed that had no place or no permission.
    if (!waits && (same || (row.at !== null && row.of?.start === start))) continue;
    if (!same && (due <= now || !mayText(row.consent, due))) continue;
    count++;
    if (waits && same && row.of!.version === next.version && row.of!.plain === next.plainLetters && row.of!.people === row.people && row.of!.contact === able.contact) will += parts;
    else anew.reminder.push(row);
  }
  if (anew.invitation.length > 0) will += await partsOf(kit, next, able, 'invitation', anew.invitation, await invitationOf(kit, next));
  if (anew.again.length > 0) will += await partsOf(kit, next, able, 'again', anew.again, (await kit.wording.get('again')).text);
  will += await reminderParts(kit, next, able, anew.reminder);

  const prices = await kit.prices();
  if (will <= was || prices?.sentCents === 0) return null;
  const price = (parts: number): Price => ({ parts, cents: prices && parts * prices.sentCents });
  return { count, ...price(will), was: price(was) };
}

/** What it comes to if everyone who has no place for a reminder gets one (fitReminders). Null when no more can go out. */
export async function roomPrice(kit: Kit, event: Event, able: Able): Promise<Price | null> {
  const [now, due] = [kit.now(), daysBefore(event.startsAt, event.timeZone, event.remindDays, event.remindTime)];
  const rows = due <= now ? [] : (await rowsOf(kit, event.id, able)).filter((row) => row.coming && row.of?.why === 'full' && !able.optedOut.has(row.id) && mayText(row.consent, due));
  if (rows.length === 0) return null;
  const [parts, prices] = [await reminderParts(kit, event, able, rows), await kit.prices()];
  return { parts, cents: prices && parts * prices.sentCents };
}
