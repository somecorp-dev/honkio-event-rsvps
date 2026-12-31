import type { Kit, Lang, Mode, Reply, TextConsent, Tx } from '@honkio/app-kit';
import { tables } from './db';
import { change, isId, modeOf, type Event } from './events';
import { confirming, dropSignup, hasPlaces, OWN_TEXTS, rowNow, tellFull, withQuestions, type Heard } from './signup';
import { nextInLine, placeReminder, readyToRemind, type Able } from './reminders';
import { noteTexts } from './knows';
import { answersTo, byGuest, fillOf, keyOf, rowIn, sayLater, stopAsking } from './texts';

/** Thank yous and sorries together, for one guest and event. What they change after that is saved without a text. */
const MOST_THANKS = 3;

export interface Given {
  answer: 'yes' | 'no';
  /** How many a yes is for. Null keeps the number there is, from the sign-up form or an earlier answer. With none either it counts as one. */
  people: number | null;
  /** When they said so. */
  at: Date;
  /** Only an answer by text gets one back. */
  via: 'text' | 'link' | 'team';
  /** readyToRemind, for this guest at least: all that the text back and the reminder need. Read before the transaction. */
  ready: Able;
  /** No text back all the same: they have opted out. */
  quiet?: boolean;
}

/**
 * Saves an answer as the one that counts, under the event's lock, and answers
 * it. A yes places the guest's reminder, and a no frees its place. Whether it
 * may count is for the caller to know: this looks neither at when the last one
 * was written nor at how many people the event allows a guest.
 *
 * `full`, with nothing saved: whoever came by the public page only has the
 * places that are left, whichever way they say yes. The guests on the list are
 * not limited, and neither is the team.
 */
export async function answer(kit: Kit, tx: Tx, answerId: string, { answer: said, people, at, via, ready, quiet = false }: Given): Promise<'saved' | 'full'> {
  const [is] = await tx.query<{ row: string; answer: 'yes' | 'no' | null; people: number | null; thanks: number; invite: number; told: number | null; mode: 'LIVE' | 'TEST'; signedUp: boolean; event: string; capacity: number | null }>(
    `select a.id as row, a.answer, a.people, a.thanks, a.mode, a.invite_no as invite, a.told_version as told, g.source = 'signup' as "signedUp", e.id as event, e.capacity
     from rsvp_answers a join rsvp_guests g on g.id = a.guest_id join rsvp_events e on e.id = g.event_id where a.id = $1 for update of a`, [answerId]);
  if (!is) return 'saved';
  const now = { answer: said, people: people !== null && said === 'yes' ? people : is.people };
  if (said === 'yes' && via !== 'team' && is.signedUp && !await hasPlaces(tx, is, now.people)) return 'full';
  const changed = is.answer !== said || (said === 'yes' && (is.people ?? 1) !== (now.people ?? 1));
  const [to] = await tx.query<Pick<Event, 'title' | 'place' | 'startsAt' | 'timeZone' | 'plainLetters' | 'version'> & { id: string; name: string; phone: string; language: Lang; code: string; consent: TextConsent }>(
    `select g.id, g.name, g.phone, g.language, g.code, g.consent, e.title, e.place, e.starts_at as "startsAt", e.time_zone as "timeZone", e.plain_letters as "plainLetters", e.version
     from rsvp_answers a join rsvp_guests g on g.id = a.guest_id join rsvp_events e on e.id = g.event_id where a.id = $1`, [answerId]);
  const thank = changed && via === 'text' && !quiet && is.thanks < MOST_THANKS && to!.startsAt > kit.now();
  // They said YES when it was full, and so agreed to texts. Now the team lets them in.
  const letIn = said === 'yes' && via === 'team' && is.signedUp && to!.consent.consentType === 'express';
  // The version their newest text or page is of. What they know of it is worked out from told_by (knows.ts). Who told the team knew of the event as it was told last.
  const told = via === 'link' || (thank && said === 'yes') ? to!.version : via === 'team' ? is.told ?? to!.version : is.told;
  await tx.query(
    `update rsvp_answers set answer = $2, people = $3, answered_at = $4, via = $5, told_version = $6, thanks = $7,
       told_by = jsonb_build_object('answer', $9::int) || told_by || case when $5 = 'link' then jsonb_build_object('link', $9::int) else '{}' end, confirmed_at = case when $8 then coalesce(confirmed_at, $4) else confirmed_at end where id = $1`,
    [answerId, now.answer, now.people, at, via, told, is.thanks + (thank ? 1 : 0), letIn, to!.version]);
  const next = said === 'no' ? await nextInLine(tx, answerId, ready.optedOut) : null;
  // The kit's people are of the mode the app is in. A thank you in the other one is refused below, and the reply is given again.
  if (thank || is.mode === ready.mode) await kit.contacts.saveMany([to!, ...(next ? [next] : [])].map(({ id, name, phone, language }) => ({ id, name, phone, language })), { tx });
  await stopAsking(kit, tx, is.mode, answerId, is.invite);
  // One that waits would speak of what they said before.
  if (changed) await kit.texts.cancelMany(answersTo(answerId, is.thanks), { mode: is.mode, tx });
  if (thank) {
    const message = said === 'yes' ? 'thanks' : 'sorry';
    const how = (await sayLater(kit, tx, { ...ready, mode: is.mode }, message, [to!.phone])).get(to!.phone);
    await kit.texts.send({
      contactId: to!.id, message, fill: fillOf(to!, { ...to!, people: now.people }, ready.address), ...how, plain: to!.plainLetters, key: keyOf(message, answerId, is.thanks + 1),
      expiresAt: to!.startsAt, keepUntil: to!.startsAt, consent: to!.consent, first: true,
    }, { mode: is.mode, tx });
    await noteTexts(tx, to!, [{ key: keyOf(message, answerId, is.thanks + 1), language: to!.language, wording: ready.first[message] }]);
  }
  await placeReminder(kit, tx, answerId, ready);
  if (next) await placeReminder(kit, tx, next.row, ready);
  return 'saved';
}

/** The event and mode of an answer, and every guest there with the phone it is of. */
const guestOf = async (kit: Kit, answerId: string): Promise<{ event: string; mode: Mode; sharing: string[] } | null> => {
  const rows = await (await tables(kit)).query<{ id: string; event: string; mode: Mode }>(
    'select o.id, g.event_id as event, a.mode from rsvp_answers a join rsvp_guests g on g.id = a.guest_id join rsvp_guests o on o.event_id = g.event_id and o.phone = g.phone where a.id = $1', [answerId]);
  return rows[0] ? { event: rows[0].event, mode: rows[0].mode, sharing: rows.map(({ id }) => id) } : null;
};

/**
 * Every reply but STOP, START and HELP. What is neither a yes nor a no is in
 * the kit's list for a person by itself. `to` says which text it answers, and
 * its key which guest, event and mode: so a yes to the reminder counts as one
 * to the invitation does, and never for another event.
 *
 * It answers 'person' for one the app can't take: to nothing it knows, to an
 * event that is over or called off, for more people than the event allows, or
 * written before an answer that says otherwise. So does a reply from another
 * phone than the guest has now, once it was corrected: that may be a stranger's.
 * An older "YES 3" gives a newer
 * yes without a number its number, when the two answer different texts, such as
 * the invitation and the reminder. Of two replies to the same text, the kit
 * gives the older one to a person itself, and this is not called.
 */
export async function hear(kit: Kit, { to, from, answer: said, people, receivedAt, contact }: Reply): Promise<void | 'person'> {
  if (said === 'unclear') return;
  const named = to && rowIn(to.key);
  const id = named && await rowNow(kit, named);
  const guest = id && await guestOf(kit, id);
  if (!guest) return 'person';
  // Of a sign-up, the YES can count for another guest with that phone (confirming).
  const ready = await readyToRemind(kit, guest.event, { guest: guest.sharing, known: guest.mode });
  const heard: Heard = { row: id, message: to.key.split(':')[0]!, answer: said, people, at: receivedAt, ready, quiet: Boolean(contact?.optedOutAt), questions: await withQuestions(kit, id, receivedAt) };
  const counted = await change(kit, guest.event, async (tx) => {
    if ((await tx.query('select 1 from rsvp_answers a join rsvp_guests g on g.id = a.guest_id where a.id = $1 and g.phone = $2', [id, from])).length === 0) return false;
    const counts = await count(kit, tx, heard);
    // A sign-up that waits for a YES of its own goes with this one, and may leave something to ask.
    return counts && !(said === 'yes' && !OWN_TEXTS.includes(heard.message) && await dropSignup(kit, tx, heard));
  });
  if (!counted) return 'person';
}

/** Saves a clear reply as the answer it is. False for one that a person has to look at. */
async function count(kit: Kit, tx: Tx, heard: Heard): Promise<boolean> {
  const { answer: said, people, at: receivedAt, ready, quiet } = heard;
  // Someone who signed up themselves: a YES can make them the guest of the list with this phone.
  const signed = await confirming(kit, tx, heard);
  if (typeof signed === 'boolean') return signed;
  const [is] = await tx.query<{ answer: 'yes' | 'no' | null; people: number | null; via: Given['via'] | null; answeredAt: Date | null; maxParty: number; startsAt: Date; cancelledAt: Date | null }>(
    `select a.answer, a.people, a.via, a.answered_at as "answeredAt", e.max_party as "maxParty", e.starts_at as "startsAt", e.cancelled_at as "cancelledAt"
     from rsvp_answers a join rsvp_guests g on g.id = a.guest_id join rsvp_events e on e.id = g.event_id where a.id = $1`, [signed.row]);
  if (!is || is.cancelledAt || receivedAt >= is.startsAt) return false;
  // One of the very same moment is the same reply, given again, unless the team has said otherwise since.
  const late = is.answeredAt !== null && is.answeredAt >= receivedAt;
  const settled = late && is.answer === said && (said === 'no' || people === null || people === is.people) ? true
    // An older yes says how many, be it 1, where the newer one by text has not: both hold.
    : late && !(is.answer === 'yes' && said === 'yes' && is.via === 'text' && is.people === null) ? false
    : people !== null && people > is.maxParty ? false : null;
  if (settled !== null) {
    // Confirmed just now, someone the team had put down as coming gets a reminder, whatever becomes of this yes.
    if (late) await placeReminder(kit, tx, signed.row, ready);
    return settled;
  }
  const outcome = await answer(kit, tx, signed.row, { answer: said, people: signed.people, at: late ? is.answeredAt! : receivedAt, via: 'text', ready, quiet });
  if (outcome === 'full') await tellFull(kit, tx, { ...heard, row: signed.row });
  return outcome === 'saved';
}

/** What the page showed about a guest, as its buttons send it. It comes from a form, so nothing in it is taken for true. */
export interface Read {
  guest: string;
  /** The ids of the replies. */
  replies: string[];
  /** When the answer that counted was given, in ISO. */
  answeredAt: string | null;
}

/**
 * Someone on the team read what the guest wrote, and says what it means. It
 * holds for what the page showed and nothing else:
 *
 * - Only those replies are dealt with. More of them there: `decided_look_again`.
 * - It counts from when the newest of them was written, not from now. So a
 *   clear answer written after that wins, however late it comes in.
 * - `changed`, and nothing is stored: there is an answer the page did not
 *   show, or the replies are dealt with already.
 *
 * Pressed twice, it is done. `gone`: they are no longer on the list. No text
 * goes out, and `people` can be more than the event allows a guest: the team
 * decides.
 */
export async function decide(kit: Kit, read: Read, { answer: said, people }: Pick<Given, 'answer' | 'people'>): Promise<'decided' | 'decided_look_again' | 'changed' | 'gone'> {
  const mode = await modeOf(kit);
  const [guest] = isId(read.guest) ? await (await tables(kit)).query<{ id: string; event: string; row: string | null }>(
    'select g.id, g.event_id as event, a.id as row from rsvp_guests g left join rsvp_answers a on a.guest_id = g.id and a.mode = $2 where g.id = $1 and (g.only_mode is null or g.only_mode = $2)', [read.guest, mode]) : [];
  if (!guest || !mode) return 'gone';
  const theirs = byGuest((await kit.replies.needsAttention({ limit: 10_000 })).items)(guest).filter(({ kind }) => kind === 'reply');
  const seen = theirs.filter(({ id }) => read.replies.includes(id));
  const newest = seen.at(-1);
  const ready = await readyToRemind(kit, guest.event, { guest: guest.id });
  const outcome = await change(kit, guest.event, async (tx) => {
    const [row] = await tx.query<{ id: string; answer: 'yes' | 'no' | null; people: number | null; answeredAt: Date | null }>(
      `insert into rsvp_answers (mode, guest_id) select $1, id from rsvp_guests where id = $2
       on conflict (mode, guest_id) do update set mode = excluded.mode returning id, answer, people, answered_at as "answeredAt"`, [mode, read.guest]);
    if (!row) return 'gone';
    const asShown = newest && (row.answeredAt?.toISOString() ?? null) === read.answeredAt;
    if (!asShown) return row.answer === said && (said === 'no' || people === null || people === (row.people ?? 1)) ? 'decided' : 'changed';
    await answer(kit, tx, row.id, { answer: said, people, at: row.answeredAt && row.answeredAt > newest.at ? row.answeredAt : newest.at, via: 'team', ready });
    return 'decided';
  });
  if (outcome !== 'decided') return outcome;
  for (const { id } of seen) await kit.replies.resolve(id);
  return theirs.length > seen.length ? 'decided_look_again' : 'decided';
}
