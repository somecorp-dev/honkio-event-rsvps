/** An event that changes or is called off: its texts that wait, and who is told. */
import { createHash } from 'node:crypto';
import { type Cost, costOf, type Db, type HowToSay, type Kit, KitError, type L10n, type Lang, mayText, minutesFor, type Mode, type TextConsent, type TextState, toLocalInput, type Tx } from '@honkio/app-kit';
import { tables } from './db';
import { change, EVENT_FIELDS, fieldsOf, getEvent, modeOf, type Changed, type Event, type EventFields, type EventInput } from './events';
import { fullName } from './guests';
import { whatChanged, wordsOf, type Offered } from './invite';
import { changedIn, noteTexts, whoIsBehind, type Behind, type Knower } from './knows';
import { placeReminders, readyToRemind, type Able } from './reminders';
import { answersTo, atHonkio, confirmUntil, counter, fillConfirm, fillOf, keyOf, keysAnew, ownOf, sayLater, takeBack, type Own } from './texts';
import { costsMore, dearer, invitationOf, type Dearer, type Price } from './waiting';
import { queueOf, turnsIn, USUAL_PARTS, type Queue } from './turns';

/** Who gets a text about a change: those who are coming or have not answered, and those who said no. */
export type Tell = { coming: boolean; saidNo: boolean } | 'nobody';
export type News = 'changed' | 'cancelled';

interface Row extends Knower {
  id: string; name: string; lastName: string | null; language: Lang; code: string; consent: TextConsent; people: number | null; told: number | null; reminder: number;
  /** They signed up themselves and never confirmed: they agreed to the one text that asks for that, and get no other. */
  unconfirmed: boolean;
  createdAt: Date;
}
type Reads = Pick<Db, 'query'>;

/** Everyone of an event who was asked or who answered, in one mode, in the order the kit takes people in. */
const rowsOf = (db: Reads, event: string, mode: Mode, only: readonly string[] | null = null): Promise<Row[]> => db.query<Row>(
  `select a.id as row, g.id, g.name, g.last_name as "lastName", g.phone, g.language, g.code, g.consent, a.answer, a.people, a.invited_at is not null as invited, a.invite_no as invite, a.thanks, a.told_version as told, a.told_by as by,
     a.reminder_no as reminder, g.source = 'signup' and a.confirmed_at is null as unconfirmed, g.created_at as "createdAt"
   from rsvp_guests g join rsvp_answers a on a.guest_id = g.id and a.mode = $2 where g.event_id = $1 and ($3::uuid[] is null or a.id = any($3)) order by g.id`, [event, mode, only]);

/** The names of every text about a change that someone can have, up to a version: an older one may still wait. */
export const changesTo = (row: string, version: number): string[] => Array.from({ length: version + 1 }, (_, n) => keysAnew('changed', row, n)).flat();

/** The names of the texts someone has now. `answer` is the newest, to what they say now, and `answers` are all. */
const namesOf = ({ row, answer, invite, thanks, told, reminder }: Row) => ({
  invitation: keyOf('invitation', row, invite), again: keyOf('again', row, invite), confirm: keyOf('confirm', row, invite), answer: keyOf(answer === 'no' ? 'sorry' : 'thanks', row, thanks),
  answers: answersTo(row, thanks), reminder: keyOf('reminder', row, reminder), changed: changesTo(row, told ?? 0), full: keyOf('full', row, 0),
});
const contactsOf = (rows: readonly Row[]) => rows.map(({ id, name, phone, language }) => ({ id, name, phone, language }));

/** Whether a text went out, or still may. Not one that was too late to be sent. */
const mayBeOut = (text: TextState | undefined): boolean => text !== undefined && ((text.state !== 'cancelled' && text.state !== 'expired') || text.code === 'OUTCOME_UNKNOWN');

/** Who has to hear of the event as it is now, or that it is off, and whether a text that says so waits (Behind). */
export interface Untold { id: string; name: string; is: Behind }
/** Not those who still have to confirm: that is answered with the event as it is. */
export async function untold(kit: Kit, event: Event): Promise<Untold[]> {
  const mode = await modeOf(kit);
  if (!mode || (event.version === 1 && !event.cancelledAt)) return [];
  const behind = await behindOf(kit, mode, await rowsOf(await tables(kit), event.id, mode), event, event, event.cancelledAt ? 'cancelled' : 'changed');
  return [...behind].flatMap(([row, is]) => (row.unconfirmed ? [] : [{ id: row.id, name: fullName(row), is }]));
}
/** Whoever said no does not have to hear that it is off. */
const behindOf = (kit: Kit, mode: Mode, rows: readonly Row[], was: Event, next: Event, news: News) => whoIsBehind(kit, mode, news === 'cancelled' ? rows.filter(({ answer }) => answer !== 'no') : rows, was, next, news === 'cancelled');

/** The ids of those whom no text on its way will tell. */
export const notTold = async (kit: Kit, event: Event): Promise<Set<string>> => new Set((await untold(kit, event)).flatMap(({ id, is }) => (is === 'waits' ? [] : [id])));
/** Those whose text has not left, whatever a page said of when it would. One that never leaves is for notTold after that. */
export const stillWaiting = async (kit: Kit, event: Event): Promise<Untold[]> => (await untold(kit, event)).filter(({ is }) => is === 'waits');

/** The texts to some of them, and what they cost. */
export interface Group {
  count: number;
  cost: Cost;
  /** For the button (whatChanged). */
  shown: Offered;
  /** When the last one leaves, by the pace and the room of today. Null when there is none. */
  last: Date | null;
  /** How many have to wait until there is room again. */
  waits: number;
  /** Who can't be texted before the start. */
  late: { id: string; name: string }[];
  /** For how many permission ends before the last one leaves. */
  lapsed: number;
}
export interface TellPlan {
  /** Those who are coming or have not answered. */
  coming: Group;
  /** Them, and those who said no. */
  all: Group;
  /** Who does not know, and can't be texted. */
  left: { optedOut: number; unconfirmed: number };
  /** One guest's text as it goes out. */
  sample: { language: Lang; text: string } | null;
  /** How many texts may go out in a day. Null for no limit. */
  limit: number | null;
  /** What waits already, when it will cost more than it does now. */
  waiting: Dearer | null;
}
type To = { row: Row; how: HowToSay }[];
interface Work { plan: TellPlan; own: Own; to: Record<'coming' | 'all', To> }
const NOBODY: Group = { count: 0, cost: { count: 0, parts: 0, cents: null, accentParts: 0, accentCents: null, minutes: 0 }, shown: { mode: 'TEST', version: 0, count: 0, parts: 0, cents: null, words: '', days: '' }, last: null, waits: 0, late: [], lapsed: 0 };

/** What it takes to tell guests of `event`, which can be as it is about to be, with the version it will have. Nothing is sent. Nobody can be told while the app is not connected. */
export async function planTell(kit: Kit, event: Event, news: News): Promise<TellPlan> {
  const able = await ableNow(kit, event.id);
  return able ? (await workOut(kit, event, news, able)).plan : { coming: NOBODY, all: NOBODY, left: { optedOut: 0, unconfirmed: 0 }, sample: null, limit: null, waiting: null };
}
/** Only what waits already (TellPlan). */
export async function planWaiting(kit: Kit, event: Event): Promise<Dearer | null> {
  const able = await ableNow(kit, event.id, event);
  return able && dearer(kit, event, able);
}
/** Null while the app is not connected. */
const ableNow = async (kit: Kit, eventId: string, as?: Partial<Event>): Promise<Able | null> => (await modeOf(kit) ? readyToRemind(kit, eventId, as && { as }) : null);

async function workOut(kit: Kit, event: Event, news: News, able: Able): Promise<Work> {
  const { mode, address, limit } = able;
  const [db, now] = [await tables(kit), kit.now()];
  // Once it has started there is nothing left to tell.
  const rows = event.startsAt > now ? await rowsOf(db, event.id, mode) : [];
  const behind = [...await behindOf(kit, mode, rows, await getEvent(kit, event.id) ?? event, event, news)].flatMap(([row, is]) => (is === 'not' ? [row] : []));
  const contacts = await kit.contacts.getMany(behind.map(({ id }) => id));
  const left = { optedOut: 0, unconfirmed: 0 };
  const may = behind.filter((row) => {
    const why = contacts.get(row.id)?.optedOutAt ? 'optedOut' : row.unconfirmed ? 'unconfirmed' : null;
    if (why) left[why]++;
    return !why;
  });

  const [wording, own] = [(await kit.wording.get(news)).text, await ownOf(kit)];
  const said = await db.tx((tx) => sayLater(kit, tx, able, news, may.map(({ phone }) => phone)));
  const texts = may.map((row) => ({ row, how: { ...said.get(row.phone), plain: event.plainLetters } }));
  const counted = counter(kit, event, address, own);
  const lengths = new Map<string, { segments: number; accents: number }>();
  // Those for whom it is the first text get it with how to opt out.
  for (const first of [undefined, able.first[news]]) {
    const some = texts.filter(({ how }) => how.wording === first).map(({ row }) => row);
    for (const [i, { segments, accents }] of (await counted(news, some, first ?? wording)).entries()) lengths.set(some[i]!.id, event.plainLetters ? { segments: segments - accents, accents: 0 } : { segments, accents });
  }
  const queue = await queueOf(kit, mode, event, news);
  const words = wordsOf(event, news, wording, own);
  const group = async (some: To): Promise<{ group: Group; to: To }> => {
    // They leave in no certain order, so permission has to last until the last one has. Without those for whom it doesn't, that is sooner.
    let left = some;
    for (;;) {
      const turns = turnsIn(queue, left.map(({ row }) => lengths.get(row.id)!.segments), now, event.startsAt);
      const going = left.flatMap((one, i) => (turns[i] ? [{ ...one, turn: turns[i] }] : []));
      const last = going.at(-1)?.turn.at ?? null;
      const may = left.filter(({ row }, i) => mayText(row.consent, turns[i] ? last! : now));
      if (may.length < left.length) { left = may; continue; }
      const cost = await costOf(kit, going.map(({ row }) => lengths.get(row.id)!));
      if (queue.ahead > 0) cost.minutes += minutesFor(queue.ahead * USUAL_PARTS);
      const waits = going.filter(({ turn }) => turn.waits);
      const days = [`now:${going.length - waits.length}`, ...[...Map.groupBy(waits, ({ turn }) => toLocalInput(turn.at, event.timeZone).slice(0, 10))].map(([day, { length }]) => `${day}:${length}`)].join(',');
      return {
        to: going.map(({ row, how }) => ({ row, how: { ...how, wording: how.wording ?? wording } })),
        group: {
          count: going.length, cost, shown: { mode, version: event.version, count: going.length, parts: cost.parts, cents: cost.cents, words, days }, last, waits: waits.length,
          late: left.flatMap(({ row }, i) => (turns[i] ? [] : [{ id: row.id, name: fullName(row) }])), lapsed: some.length - left.length,
        },
      };
    }
  };
  // When there is not room for everyone, those who said they are coming go first.
  const [yes, open, no] = (['yes', null, 'no'] as const).map((said) => texts.filter(({ row }) => row.answer === said)) as [To, To, To];
  const [coming, all] = [await group([...yes, ...open]), await group([...yes, ...open, ...no])];
  const example = coming.to[0] ?? all.to[0];
  const sample = example ? { language: example.row.language, text: (await kit.wording.render(news, example.row.language, { ...fillOf(event, example.row, address), ...own }, example.how)).text } : null;
  return { to: { coming: coming.to, all: all.to }, own, plan: { coming: coming.group, all: all.group, left, sample, limit, waiting: news === 'changed' ? await dearer(kit, event, able) : null } };
}

/** Everything a plan rests on, as one word: with another one somebody answered, was asked or was removed since. */
async function stateOf(db: Reads, event: string, mode: Mode): Promise<string> {
  const rows = await db.query(
    `select a.id, a.answer, a.people, a.told_version, a.told_by, a.invite_no, a.asked_again_at, a.confirmed_at, a.thanks, g.phone, g.name, g.language, g.consent from rsvp_guests g join rsvp_answers a on a.guest_id = g.id and a.mode = $2
     where g.event_id = $1 order by a.id`, [event, mode]);
  return createHash('sha256').update(JSON.stringify(rows)).digest('base64url');
}

/** Writes the news to them and notes that they know. In the transaction that makes it news, after they were saved as contacts. */
async function tellThem(kit: Kit, tx: Tx, { mode, address, first }: Able, event: Parameters<typeof fillOf>[0] & Pick<Event, 'version'>, news: News, { to, own }: { to: To; own: Own }): Promise<void> {
  const keysOf = ({ row }: Row) => keysAnew(news, row, news === 'changed' ? event.version : 0);
  const used = await kit.texts.getMany(to.flatMap(({ row }) => keysOf(row)), { mode, tx });
  const sent: Parameters<typeof noteTexts>[2][number][] = [];
  for (const { row, how } of to) {
    const key = keysOf(row).find((one) => !used.has(one));
    if (!key) throw new Error(`Every key for the text "${news}" to ${row.row} is used.`);
    await kit.texts.send({
      contactId: row.id, message: news, fill: { ...fillOf(event, row, address), ...own }, ...how, key,
      // Before invitations and reminders that wait for their turn.
      expiresAt: event.startsAt, keepUntil: event.startsAt, consent: row.consent, first: true,
    }, { mode, tx });
    sent.push({ key, language: row.language, wording: how.wording ?? first[news] });
  }
  await noteTexts(tx, event, sent);
  if (news === 'changed') await tx.query('update rsvp_answers set told_version = $2 where id = any($1)', [to.map(({ row }) => row.row), event.version]);
}

/**
 * Writes again what waited for a guest who was corrected, in the mode the app
 * is in: their reminder, and the news of a change or that the event is off.
 * With another `phone` that news goes there if only the old one had it, but
 * not a change to someone who gets an invitation there next: it has the new
 * day. Whoever may not get it now, or not before the start by `queue`, counts
 * as not told. In the transaction that corrects them, after they are saved as
 * a contact. Done twice it is the same.
 */
export async function writeAnew(kit: Kit, tx: Tx, able: Able, eventId: string, answerId: string, own: Own, phone: boolean, queue: Queue): Promise<void> {
  const now = kit.now();
  const [event] = await tx.query<Pick<Event, 'title' | 'place' | 'startsAt' | 'timeZone' | 'plainLetters' | 'version' | 'cancelledAt'>>(
    `select title, place, starts_at as "startsAt", time_zone as "timeZone", plain_letters as "plainLetters", version, cancelled_at as "cancelledAt" from rsvp_events where id = $1`, [eventId]);
  const [row] = await rowsOf(tx, eventId, able.mode, [answerId]);
  if (!event || !row) return;
  const news = event.cancelledAt ? 'cancelled' : 'changed';
  const keys = keysAnew(news, row.row, news === 'cancelled' ? 0 : event.version);
  const { back } = await takeBack(kit, tx, able.mode, [...keys, ...namesOf(row).changed]);
  await placeReminders(kit, tx, eventId, able, [answerId], true);

  const had = await kit.texts.getMany(keys, { mode: able.mode, tx });
  const sent = [...had.values()].filter(mayBeOut);
  const missed = back.size > 0 || (phone && sent.length > 0 && !sent.some((text) => text.phone === row.phone));
  const about = news === 'cancelled' ? row.answer !== 'no' : row.told === event.version && (row.answer !== null || row.invited);
  if (!missed || !about) return;
  const [turn] = turnsIn(queue, [USUAL_PARTS], now, event.startsAt);
  if (event.startsAt > now && !row.unconfirmed && !able.optedOut.has(row.id) && turn && mayText(row.consent, turn.at)) {
    const how = (await sayLater(kit, tx, able, news, [row.phone])).get(row.phone);
    await tellThem(kit, tx, able, event, news, { own, to: [{ row, how: { ...how, plain: event.plainLetters } }] });
  } else if (news === 'changed') await tx.query('update rsvp_answers set told_version = told_version - 1 where id = $1', [answerId]);
}

/** So often something is worked out again when guests answer meanwhile. */
const TRIES = 5;
/** `work` answers `again`, and has changed nothing, when what it worked out no longer held once it had the event to itself. */
async function untilDone<T>(work: () => Promise<T | 'again'>): Promise<T | 'not_as_shown'> {
  for (let i = 0; i < TRIES; i++) {
    const outcome = await work().catch((err: unknown) => {
      if (err instanceof KitError && err.code === 'OTHER_MODE') return 'again' as const;
      throw err;
    });
    if (outcome !== 'again') return outcome;
  }
  return 'not_as_shown';
}

/**
 * `uninvited`: saved, but so many invitations were taken back and not written
 * again: they can't go out before the new start, or HonkIO was about to send
 * them. Those guests are not invited any more. Nothing was saved with any
 * of the others. `gone`: the event was deleted. `off`: it is cancelled, and
 * stays as it was. `not_as_shown`: the text would go to another number of
 * guests than the page said, at a higher price or in other words, or what
 * waits already would cost more than it said.
 */
export type Saved = 'saved' | { uninvited: number } | 'gone' | 'off' | 'not_as_shown' | Changed;

/**
 * `opened` is the event as the form showed it when it was opened, to know what
 * someone else has changed since. A form pressed twice is saved, and so is a
 * change two people both made.
 *
 * Texts that wait follow the event: they are taken back and written again.
 * Guests who had theirs are told only when `tell` says so, and `shown` is what
 * the page said that comes to. `waiting` is what it said of the texts that
 * wait, null for nothing. The same with nothing changed tells those who were
 * not told before.
 */
export async function saveEvent(kit: Kit, eventId: string, opened: EventFields, input: EventInput, tell: Tell = 'nobody', shown?: Offered, waiting?: Price | null): Promise<Saved> {
  return untilDone<Saved>(async () => {
    const was = await getEvent(kit, eventId);
    if (!was) return 'gone';
    if (was.cancelledAt) return 'off';
    const [now, typed] = [fieldsOf(was), fieldsOf(input)];
    const changed = EVENT_FIELDS.filter((field) => now[field] !== opened[field] && now[field] !== typed[field]);
    if (changed.length > 0) return { changed, now };
    const event = { ...was, ...input, version: was.version + (tellsOther(now, typed) ? 1 : 0) };
    const [invitation, able] = [await invitationOf(kit, event), await ableNow(kit, eventId, event)];
    let [state, work]: [string | null, { to: To; own: Own } | null] = [null, null];
    // What waits then is put right once the app is connected again (catchUp).
    if (!able && tell !== 'nobody') return 'not_as_shown';
    if (able && tell !== 'nobody') {
      state = await stateOf(await tables(kit), eventId, able.mode);
      const { plan, own, to: { [tell.saidNo ? 'all' : 'coming']: to } } = await workOut(kit, event, 'changed', able);
      work = { own, to };
      // Pressed twice, the second time there is nobody left.
      const done = to.length === 0 && event.version === was.version;
      if (shown && !done && whatChanged(shown, plan[tell.saidNo ? 'all' : 'coming'].shown).length > 0) return 'not_as_shown';
    }

    if (able && waiting !== undefined && costsMore(await dearer(kit, event, able), waiting)) return 'not_as_shown';

    return change(kit, eventId, async (tx) => {
      const [is] = await tx.query<EventInput & { version: number; plainLetters: boolean; cancelledAt: Date | null }>(
        `select title, place, description, starts_at as "startsAt", time_zone as "timeZone", max_party as "maxParty", remind_days as "remindDays", remind_time as "remindTime",
           plain_letters as "plainLetters", version, cancelled_at as "cancelledAt" from rsvp_events where id = $1`, [eventId]);
      const same = is && !is.cancelledAt && is.version === was.version && is.plainLetters === was.plainLetters && JSON.stringify(fieldsOf(is)) === JSON.stringify(now);
      if (!same || (able && state !== null && await stateOf(tx, eventId, able.mode) !== state)) return 'again';
      await tx.query(
        `update rsvp_events set title = $2, place = $3, starts_at = $4, time_zone = $5, description = $6, max_party = $7, remind_days = $8, remind_time = $9, version = $10, changed_in = $11::jsonb where id = $1`,
        [eventId, input.title, input.place, input.startsAt, input.timeZone, input.description, input.maxParty, input.remindDays, input.remindTime, event.version, JSON.stringify(changedIn(was, event))]);
      if (!able) return 'saved';
      const uninvited = await follow(kit, tx, able, event, invitation, { told: new Set(work?.to.map(({ row }) => row.id)) });
      if (work) await tellThem(kit, tx, able, event, 'changed', work);
      return uninvited > 0 ? { uninvited } : 'saved';
    });
  });
}

/** Whether someone who was told the one does not know the other: only what the texts say counts. */
export const tellsOther = (now: EventFields, typed: EventFields): boolean => (['title', 'place', 'when', 'time_zone'] as const).some((field) => now[field] !== typed[field]);

/**
 * Brings the texts that wait, in the mode the app is in, in line with the
 * event. What asks a guest or answers them is taken back, and the newest goes out at
 * the same time with the new day. What tells of an earlier change is taken back,
 * and reminders move. Doing it twice is the same as once. It answers how many
 * are not asked any more, because their turn would come after the start, or
 * because it is so near, or past while HonkIO held it for want of room, that
 * the text might leave twice: then nobody is sure that it did not, and they can
 * be invited again.
 *
 * `only` some rows, or all. `told`: the guests who get a text about it next.
 * `letters`: the event is the same, and what asks or answers is written again
 * without its costly letters, or with them. What leaves within minutes stays.
 */
async function follow(kit: Kit, tx: Tx, able: Able, event: Event, invitation: L10n, { only = null, told = new Set(), letters = false }: { only?: readonly string[] | null; told?: ReadonlySet<string>; letters?: boolean } = {}): Promise<number> {
  const { mode, address } = able;
  const now = kit.now();
  const rows = await rowsOf(tx, event.id, mode, only);
  const old = rows.filter((row) => letters || (row.told ?? 0) < event.version).map((row) => ({ row, is: namesOf(row) }));
  const keysOf = ({ row, is }: (typeof old)[number]) => [...(row.answer === null ? [is.invitation, is.again, is.confirm] : []), ...is.answers, ...(letters ? [] : is.changed)];
  // Everyone who may get a text here is saved before any text is touched: everything takes them in that order.
  const written = await kit.texts.getMany(old.flatMap(keysOf), { mode, tx });
  const touched = new Set(old.flatMap((one) => (keysOf(one).some((key) => written.has(key)) ? [one.row.id] : [])));
  await kit.contacts.saveMany(contactsOf(rows.filter(({ id, answer }) => answer === 'yes' || touched.has(id) || told.has(id))), { tx });
  // Whoever knows the event as it is now, from a personal link for one, can have one waiting too that tells of an earlier change.
  const older = rows.flatMap((row) => ((row.told ?? 0) < event.version ? [] : changesTo(row.row, event.version - 1)));
  const stays = (key: string) => letters && written.has(key) && atHonkio(written.get(key)!, now);
  const { back, unsure, held } = await takeBack(kit, tx, mode, [...old.flatMap(keysOf).filter((key) => !stays(key)), ...older]);

  const again: { row: Row; message: 'invitation' | 'again' | 'confirm' | 'thanks' | 'sorry'; at: Date | null; until: Date }[] = [];
  const [dropped, unsaid]: [string[], string[]] = [[], []];
  for (const { row, is } of old) {
    if (is.changed.some((key) => back.has(key))) unsaid.push(row.row);
    if ([is.invitation, is.again].some((key) => unsure.has(key) || held.has(key))) dropped.push(row.row);
    const key = [is.invitation, is.again, is.confirm, is.answer].find((one) => back.has(one));
    if (!key) continue;
    const message = key === is.answer ? (row.answer === 'no' ? 'sorry' : 'thanks') : key === is.confirm ? 'confirm' : key === is.again ? 'again' : 'invitation';
    const at = back.get(key)!;
    const until = message === 'confirm' ? confirmUntil(event.startsAt, row.createdAt) : event.startsAt;
    if (now < until && (at ?? now) < until) again.push({ row, message, at, until });
    else if (message === 'invitation' || message === 'again') dropped.push(row.row);
  }
  if (unsaid.length > 0) await tx.query('update rsvp_answers set told_version = told_version - 1 where id = any($1)', [unsaid]);
  if (dropped.length > 0) await tx.query('update rsvp_answers set invited_at = null, asked_again_at = null where id = any($1)', [dropped]);
  const answers = (message: string) => message === 'thanks' || message === 'sorry';
  await tx.query(
    `update rsvp_answers a set told_version = $2, invite_no = a.invite_no + case when n.answers then 0 else 1 end, thanks = a.thanks + case when n.answers then 1 else 0 end
     from jsonb_to_recordset($1::jsonb) as n (row uuid, answers boolean) where a.id = n.row`, [JSON.stringify(again.map(({ row, message }) => ({ row: row.row, answers: answers(message) }))), event.version]);
  const sent: Parameters<typeof noteTexts>[2][number][] = [];
  for (const { row, message, at, until } of again) {
    const how = message === 'invitation' ? { wording: invitation } : message === 'again' ? {} : (await sayLater(kit, tx, able, message, [row.phone])).get(row.phone);
    const key = answers(message) ? keyOf(message, row.row, row.thanks + 1) : keyOf(message, row.row, row.invite + 1);
    await kit.texts.send({
      contactId: row.id, message, fill: (message === 'confirm' ? fillConfirm : fillOf)(event, row, address), ...how, plain: event.plainLetters, key,
      ...(at && at > now && { sendAt: at }), expiresAt: until, keepUntil: event.startsAt, consent: row.consent, ...((answers(message) || message === 'confirm') && { first: true }),
    }, { mode, tx });
    sent.push({ key, language: row.language, wording: message === 'invitation' ? invitation : message === 'again' ? able.again : able.first[message] });
  }
  await noteTexts(tx, event, sent);
  await placeReminders(kit, tx, event.id, able, only);
  return dropped.length;
}

/**
 * Whether the texts of this event leave out the letters that make them cost
 * more, those that wait included. `waiting` as in saveEvent. News that waits to
 * tell of a change goes out as it was approved.
 */
export async function setPlainLetters(kit: Kit, eventId: string, plain: boolean, waiting?: Price | null): Promise<'saved' | 'gone' | 'not_as_shown'> {
  return untilDone<'saved' | 'gone' | 'not_as_shown'>(async () => {
    const was = await getEvent(kit, eventId);
    if (!was) return 'gone';
    const event = { ...was, plainLetters: plain };
    const able = was.cancelledAt || was.startsAt <= kit.now() || was.plainLetters === plain ? null : await ableNow(kit, eventId, event);
    if (able && waiting !== undefined && costsMore(await dearer(kit, event, able, true), waiting)) return 'not_as_shown';
    const invitation = await invitationOf(kit, event);
    return change(kit, eventId, async (tx) => {
      const [is] = await tx.query<{ same: boolean }>('select version = $2 and plain_letters = $3 and cancelled_at is not distinct from $4 as same from rsvp_events where id = $1', [eventId, was.version, was.plainLetters, was.cancelledAt]);
      if (!is?.same) return 'again';
      await tx.query('update rsvp_events set plain_letters = $2 where id = $1', [eventId, plain]);
      if (able) await follow(kit, tx, able, event, invitation, { letters: true });
      return 'saved';
    });
  });
}

/**
 * Calls an event off: no text about it goes out any more, in either mode. Its
 * list and answers stay, and so does its public page, which says that it is
 * cancelled. With `tell`, those who know of it and did not say no get a text,
 * and `shown` is what the page said that comes to. That can be done afterwards
 * as well, and nobody gets it twice.
 */
export async function cancelEvent(kit: Kit, eventId: string, tell: boolean, shown?: Offered): Promise<'cancelled' | 'gone' | 'started' | 'not_as_shown'> {
  return untilDone<'cancelled' | 'gone' | 'started' | 'not_as_shown'>(async () => {
    const event = await getEvent(kit, eventId);
    if (!event) return 'gone';
    if (event.cancelledAt && !tell) return 'cancelled';
    if (event.startsAt <= kit.now()) return 'started';
    let [able, state, work]: [Able | null, string, Work | null] = [null, '', null];
    if (tell) {
      able = await ableNow(kit, eventId);
      if (!able) return 'not_as_shown';
      state = await stateOf(await tables(kit), eventId, able.mode);
      work = await workOut(kit, event, 'cancelled', able);
      const done = work.to.coming.length === 0 && event.cancelledAt !== null;
      if (shown && !done && whatChanged(shown, work.plan.coming.shown).length > 0) return 'not_as_shown';
    }

    return change(kit, eventId, async (tx) => {
      const [is] = await tx.query<{ same: boolean }>('select version = $2 and plain_letters = $3 and (cancelled_at is null) = $4 as same from rsvp_events where id = $1', [eventId, event.version, event.plainLetters, event.cancelledAt === null]);
      if (!is?.same || (able && await stateOf(tx, eventId, able.mode) !== state)) return 'again';
      if (work) await kit.contacts.saveMany(contactsOf(work.to.coming.map(({ row }) => row)), { tx });
      if (!event.cancelledAt) {
        const now = kit.now();
        await tx.query('update rsvp_events set cancelled_at = $2 where id = $1', [eventId, now]);
        const rows = [...await rowsOf(tx, eventId, 'LIVE'), ...await rowsOf(tx, eventId, 'TEST')];
        await kit.texts.cancelMany(rows.flatMap((row) => Object.values(namesOf(row)).flat()), { mode: 'both', tx });
        // One that has gone out still counts in its day.
        await tx.query('update rsvp_answers set reminder_at = null, reminder_of = null where id = any($1) and (reminder_at is null or reminder_at > $2)', [rows.map(({ row }) => row), now]);
      }
      if (able && work) await tellThem(kit, tx, able, event, 'cancelled', { to: work.to.coming, own: work.own });
      return 'cancelled';
    });
  });
}

/** So many guests in one transaction, so that a long list is put right step by step. */
const AT_ONCE = 500;

/**
 * The app was in the other mode, and events may have changed since (the kit's
 * onConnected). No text goes out until it is done. Each step is kept as soon
 * as it is right: stopped halfway, the next time finds less to do.
 */
export async function catchUp(kit: Kit, mode: Mode): Promise<void> {
  const db = await tables(kit);
  const events = await db.query<{ id: string }>('select id from rsvp_events where starts_at > $1 and cancelled_at is null order by starts_at, id', [kit.now()]);
  for (const { id } of events) {
    const rows = await db.query<{ row: string }>('select a.id as row from rsvp_answers a join rsvp_guests g on g.id = a.guest_id where g.event_id = $1 and a.mode = $2 order by a.answered_at nulls last, a.id', [id, mode]);
    for (let from = 0; from < rows.length; from += AT_ONCE) {
      // Connected again meanwhile: this is for when the app is back.
      if ((await kit.connection.get())?.mode !== mode) return;
      await putRight(kit, id, rows.slice(from, from + AT_ONCE).map(({ row }) => row));
    }
  }
}

/** The texts that wait for these rows of an event, as it is now. */
async function putRight(kit: Kit, eventId: string, only: readonly string[]): Promise<void> {
  const outcome = await untilDone<'done'>(async () => {
    const event = await getEvent(kit, eventId);
    if (!event || event.cancelledAt) return 'done';
    const [invitation, able] = [await invitationOf(kit, event), await readyToRemind(kit, eventId)];
    return change(kit, eventId, async (tx) => {
      const [is] = await tx.query<{ same: boolean }>('select version = $2 and cancelled_at is null as same from rsvp_events where id = $1', [eventId, event.version]);
      if (!is?.same) return 'again';
      await follow(kit, tx, able, event, invitation, { only });
      return 'done';
    });
  });
  if (outcome !== 'done') throw new Error(`The texts of event ${eventId} could not be brought in line with it.`);
}
