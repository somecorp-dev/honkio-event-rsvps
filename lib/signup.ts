/**
 * Signing up on an event's public page. It is the one place where anyone at
 * all can have the app send a text, so everything here holds that down: one
 * text to a phone, and nothing more until it replies YES.
 */
import { randomUUID } from 'node:crypto';
import { type Attention, canadianPhone, dayAndTime, type Db, type Kit, KitError, type Lang, type Mode, phoneIn, plain, sameTime, type TextConsent, type Tx, type Visit } from '@honkio/app-kit';
import { newCode } from './code';
import { fill } from './copy';
import { SIGNUP, wordsOf } from './copy-signup';
import { tables } from './db';
import { change, getEvent, listEvents, modeOf, type Event } from './events';
import type { MessageId } from './messages';
import type { Able } from './reminders';
import { nameIn } from './signup-name';
import { noteTexts } from './knows';
import { byGuest, confirmUntil, fillConfirm, fillOf, firstWords, keyOf, ready, rowIn, sayLater, type Ready } from './texts';

export { wordsOf };

const HOUR = 60 * 60_000;
const DAY = 24 * HOUR;
/** What a visitor may do, and for how long a phone that never confirmed is left alone. */
const A_VISITOR = { visitor: 5, perMs: HOUR };
const LEFT_ALONE = 30 * DAY;
/** So long someone can confirm, and is kept. */
const TO_CONFIRM = 7 * DAY;
/** A reply written in time can come in a little late. */
const GRACE = HOUR;

/** For the whole app, until the organizer says otherwise. */
const USUAL_DAILY = 50;
export const MOST_DAILY = 1000;
export const MOST_CAPACITY = 100_000;
const DAILY = 'signupTextsPerDay';

/** How many confirmation texts may go out in 24 hours, for all events together. */
export async function dailyTexts(kit: Kit): Promise<number> {
  const set = await kit.settings.get<unknown>(DAILY);
  return typeof set === 'number' && Number.isInteger(set) && set >= 1 && set <= MOST_DAILY ? set : USUAL_DAILY;
}
export const setDailyTexts = (kit: Kit, n: number): Promise<void> => kit.settings.set(DAILY, n);

/** False when the event is gone. */
export async function setSignup(kit: Kit, event: string, { open, capacity }: { open: boolean; capacity: number | null }): Promise<boolean> {
  return change(kit, event, async (tx) => (await tx.query('update rsvp_events set signup_open = $2, capacity = $3 where id = $1 returning 1', [event, open, capacity])).length > 0);
}

export const pageOf = (address: string, slug: string): string => `${address}/e/${slug}`;

/**
 * In SQL, for a guest `g` and their answer `a`: they signed up, have not
 * confirmed, and the team has said nothing for them. Whoever said NO to that
 * can still say YES: their no has no `via`, so that it is told from the answer
 * of someone the team had let in.
 */
export const WAITS = `g.source = 'signup' and a.confirmed_at is null and (a.answer is null or (a.answer = 'no' and a.via is null))`;

/**
 * How many people are coming, without the guest whose row in rsvp_answers is
 * `but`. Never those who signed up and have not said YES: the public page tells
 * of this number, and anyone could learn from it whether a phone got a text, or
 * fill the event with phones made up.
 */
async function coming(db: Db, event: string, mode: Mode, but: string | null = null): Promise<number> {
  const [row] = await db.query<{ n: number }>(
    `select coalesce(sum(coalesce(a.people, 1)), 0)::int as n from rsvp_guests g join rsvp_answers a on a.guest_id = g.id and a.mode = $2
     where g.event_id = $1 and a.answer = 'yes' and ($3::uuid is null or a.id <> $3)`, [event, mode, but]);
  return row!.n;
}

/** What the public page of an event is now. `full`: nobody else can sign up. */
export interface Standing { event: Event; organization: string; mode: Mode; is: 'open' | 'full' | 'over' | 'cancelled' }

/**
 * What is at a public address. Null for one that never was an event's, for a
 * deleted event, and where sign-up is off or can't work, such as without a
 * way to reach the organizer: the page then says
 * the same in every case, for the address of an event that was never made
 * public is easily guessed.
 */
export async function standingAt(kit: Kit, slug: string): Promise<Standing | null> {
  const db = await tables(kit);
  const [found] = await db.query<{ id: string }>('select id from rsvp_events where slug = $1', [slug]);
  const [event, connection, { organization, contact }] = await Promise.all([found ? getEvent(kit, found.id) : null, kit.connection.get(), kit.branding.get()]);
  if (!event?.signupOpen || !connection || !organization || !contact) return null;
  const { mode } = connection;
  if (event.cancelledAt) return { event, organization, mode, is: 'cancelled' };
  if (event.startsAt <= kit.now()) return { event, organization, mode, is: 'over' };
  const full = event.capacity !== null && await coming(db, event.id, mode) >= event.capacity;
  return { event, organization, mode, is: full ? 'full' : 'open' };
}

/** What the form sends, each value a text. It comes from anyone, so nothing in it is taken for true. */
export type SignupForm = Record<string, string | undefined>;
export type SignupField = 'name' | 'phone' | 'language' | 'people' | 'agree';
interface Input { name: string; lastName: string | null; phone: string; language: Lang; people: number; page: Lang; words: string }

const isLang = (text: string | undefined): text is Lang => text === 'en' || text === 'fr';

/** Reads the form of an event's page, or says which field is wrong. `abroad`: HonkIO doesn't text that phone. `changed`: it agreed to other words than the page has now. */
export function readSignup(event: Pick<Event, 'title' | 'maxParty'>, organization: string, form: SignupForm): Input | { bad: SignupField | 'abroad' | 'changed' } {
  const [name, phone, people] = [nameIn(form.name ?? ''), phoneIn(form.phone ?? ''), /^\d{1,2}$/.test(form.people ?? '') ? Number(form.people) : 0];
  if (!name) return { bad: 'name' };
  if (!phone) return { bad: 'phone' };
  if (!canadianPhone(phone)) return { bad: 'abroad' };
  if (!isLang(form.language)) return { bad: 'language' };
  if (people < 1 || people > event.maxParty) return { bad: 'people' };
  if (!isLang(form.page)) return { bad: 'changed' };
  const words = wordsOf(form.page, organization, event.title);
  if (form.words !== words) return { bad: 'changed' };
  if (form.agree !== 'yes') return { bad: 'agree' };
  return { ...name, phone, language: form.language, people, page: form.page, words };
}

/** Thrown to take back what was stored to find it out. */
class OptedOut extends Error {}

/** What this process still has to do for the forms it answered, one after the other: all at once they would take every connection there is, and the next answers would wait for them. */
let inTurn: Promise<void> = Promise.resolve();

/**
 * Signs someone up. `shown`: the page says the one thing it ever says, whether
 * a text goes out or not, and why not is told to nobody, or anyone could learn
 * whose phone is on the list. `closed`: sign-up is off, over or full, or has
 * too few places left. `invalid`: the form can't be read (readSignup says why).
 *
 * Nothing before the answer looks at the phone or waits for what does, so the
 * time it takes tells nothing either. The rest is given to `later`, to be done
 * once the answer is out (`after` of next/server).
 */
export async function signUp(kit: Kit, event: Event, form: SignupForm, visit: Visit, later: (work: () => Promise<void>) => void): Promise<'shown' | 'closed' | 'invalid'> {
  const [connection, { organization, contact }, address] = await Promise.all([kit.connection.get(), kit.branding.get(), kit.address()]);
  if (!connection || !organization || !contact || !address) return 'closed';
  const input = readSignup(event, organization, form);
  if ('bad' in input) return 'invalid';
  const db = await tables(kit);
  const is = await doorOf(db, event.id, kit.now());
  if (!is?.open) return 'closed';
  if (is.version !== event.version) return 'invalid';
  // Before the places: with a form for each number of people, anyone could go on counting them.
  if (!await kit.limits.take(visit, 'signup', A_VISITOR) || form.leave_empty) return 'shown';
  if (is.capacity !== null && await coming(db, event.id, connection.mode) + input.people > is.capacity) return 'closed';
  later(() => {
    inTurn = inTurn.then(() => ask(kit, event.id, input)).catch((err: unknown) => {
      // What an error says can hold the phone.
      const { code, name } = (err ?? {}) as { code?: unknown; name?: unknown };
      kit.log(`Someone signed up, and it could not be saved (${String(code ?? name)}). They can sign up again`);
    });
    return inTurn;
  });
  return 'shown';
}

async function doorOf(db: Db, event: string, at: Date): Promise<{ open: boolean; capacity: number | null; version: number } | undefined> {
  return (await db.query<{ open: boolean; capacity: number | null; version: number }>(
    'select signup_open and cancelled_at is null and starts_at > $2 as open, capacity, version from rsvp_events where id = $1', [event, at]))[0];
}

/**
 * Stores the sign-up and its text, where that phone may get one. All of it is
 * one transaction. The lock is the whole app's, so of sign-ups at the same
 * moment, each sees what the one before it did.
 */
async function ask(kit: Kit, id: string, input: Input): Promise<void> {
  for (let tries = 1; ; tries++) {
    // Each of these reads on a connection of its own, so before the transaction.
    const [connection, daily, event] = [await kit.connection.get(), await dailyTexts(kit), await getEvent(kit, id)];
    if (!connection || !event) return;
    const texts = await ready(kit, connection.mode);
    const { mode } = texts;
    try {
      const done = await change(kit, id, async (tx) => {
        await tx.lock('signup');
        const now = kit.now();
        const is = await doorOf(tx, id, now);
        if (!is?.open) return true;
        // Changed since the form was sent, it is the event as it is now that they are asked about.
        if (is.version !== event.version) return false;
        const marks = marksOf(kit, mode, id, input.phone);
        if (await mayText(tx, { mode, event: id, phone: input.phone, marks, daily, now })) await store(kit, tx, { event, texts, input, marks, now });
        return true;
      });
      if (done) return;
      if (tries === 3) throw new Error('The event keeps changing');
    } catch (err) {
      if (err instanceof OptedOut) return;
      // Someone connected the app in the other mode a moment ago, or Postgres ended one of two that waited for each other: nothing was stored.
      const passes = (err instanceof KitError && err.code === 'OTHER_MODE') || (err as { code?: unknown } | null)?.code === '40P01';
      if (!passes || tries === 3) throw err;
    }
  }
}

/**
 * What is kept in place of a phone (rsvp_marks), so that it holds whoever is
 * deleted: one for the phone, and one for the phone at this event. Each text
 * renews one of the second kind, so those of the last day are its texts.
 */
const marksOf = (kit: Kit, mode: Mode, event: string, phone: string) => ({ phone: `${mode} phone ${kit.mark(phone)}`, text: `${mode} text ${kit.mark(`${event} ${phone}`)}` });

const countTexts = async (db: Db, mode: Mode, now: Date): Promise<number> =>
  (await db.query<{ n: number }>('select count(*)::int as n from rsvp_marks where mark like $1 and at > $2', [`${mode} text %`, new Date(now.getTime() - DAY)]))[0]!.n;

/** The confirmation texts of the last 24 hours, for all events. */
export const textsToday = async (kit: Kit, mode: Mode): Promise<number> => countTexts(await tables(kit), mode, kit.now());

interface Asked { mode: Mode; event: string; phone: string; marks: ReturnType<typeof marksOf>; daily: number; now: Date }

async function mayText(tx: Tx, { mode, event, phone, marks, daily, now }: Asked): Promise<boolean> {
  const [is] = await tx.query<{ here: boolean; confirmed: boolean }>(
    `select coalesce(bool_or(g.event_id = $3 and (a.answer = 'yes' or (${WAITS}))), false) as here, coalesce(bool_or(a.confirmed_at is not null), false) as confirmed
     from rsvp_guests g join rsvp_answers a on a.guest_id = g.id and a.mode = $1 where g.phone = $2`, [mode, phone, event]);
  // They are coming, or their text waits for a reply.
  if (is!.here) return false;
  const known = await tx.query<{ mark: string }>('select mark from rsvp_marks where mark = any($1) and at > $2', [Object.values(marks), new Date(now.getTime() - LEFT_ALONE)]);
  // Someone who confirmed before can sign up for other events, but nobody is asked about the same one again and again.
  if (known.some(({ mark }) => mark === marks.text || !is!.confirmed)) return false;
  return await countTexts(tx, mode, now) < daily;
}

const inEvent = (event: Pick<Event, 'timeZone'>, at: Date, lang: Lang) => dayAndTime(at, event.timeZone, lang);

interface New { event: Event; texts: Ready; input: Input; marks: ReturnType<typeof marksOf>; now: Date }

/**
 * The guest, their consent, the marks and the one text. Always a guest of its
 * own, even where the phone is on the list: whoever typed it may be a
 * stranger, so a guest who was there stays as they are until the YES
 * (confirming), and what the form said waits here.
 */
async function store(kit: Kit, tx: Tx, { event, texts, input, marks, now }: New): Promise<void> {
  const { mode, address } = texts;
  const { name, lastName, phone, language, people, page, words } = input;
  const [id, code] = [randomUUID(), newCode()];
  await kit.contacts.save({ id, phone, name, language }, { tx });
  // The kit knows by the phone alone, and tells it only of a contact. It has no such question for inside a transaction yet.
  const [contact] = await tx.query<{ out: boolean }>('select opted_out_at is not null as out from honkio_kit_contacts where mode = $1 and id = $2', [mode, id]);
  if (contact?.out) throw new OptedOut();

  const consent: TextConsent = {
    consentType: 'implied', relationshipType: 'inquiry', expiresAt: new Date(now.getTime() + TO_CONFIRM).toISOString(),
    sourceDescription: fill(SIGNUP[page].proof, { url: pageOf(address, event.slug), ...inEvent(event, now, page), words }),
  };
  await tx.query(
    `insert into rsvp_guests (id, event_id, only_mode, source, name, last_name, phone, language, consent, code, created_at) values ($1, $2, $3, 'signup', $4, $5, $6, $7, $8, $9, $10)`,
    [id, event.id, mode, name, lastName, phone, language, JSON.stringify(consent), code, now]);
  const [row] = await tx.query<{ id: string }>('insert into rsvp_answers (mode, guest_id, people, told_version) values ($1, $2, $3, $4) returning id', [mode, id, people, event.version]);
  await tx.query('insert into rsvp_marks (mark, at) select mark, $2 from unnest($1::text[]) as n (mark) on conflict (mark) do update set at = excluded.at', [Object.values(marks), now]);
  const how = (await sayLater(kit, tx, texts, 'confirm', [phone])).get(phone);
  await kit.texts.send({
    contactId: id, message: 'confirm', fill: fillConfirm(event, { language, code, people }, address), ...how, plain: event.plainLetters, key: keyOf('confirm', row!.id, 0),
    expiresAt: confirmUntil(event.startsAt, now), keepUntil: event.startsAt, consent, first: true,
  }, { mode, tx });
  await noteTexts(tx, event, [{ key: keyOf('confirm', row!.id, 0), language, wording: texts.first.confirm }]);
}

/** A clear reply that may have to do with a sign-up. */
export interface Heard {
  /** The id in rsvp_answers that the text's key names. */
  row: string;
  /** Which text it answers, by its key. */
  message: string;
  answer: 'yes' | 'no';
  people: number | null;
  at: Date;
  /** For every guest it can count for. */
  ready: Able;
  /** The sign-ups with a reply that waits for a person (withQuestions). */
  questions: ReadonlyMap<string, 'question' | 'yes'>;
  /** They have opted out, so no text answers them. */
  quiet: boolean;
}

interface Signed {
  row: string; mode: Mode; answer: 'yes' | 'no' | null; via: string | null; people: number | null; signedUp: boolean; waits: boolean; answeredAt: Date | null;
  guest: string; name: string; lastName: string | null; phone: string; language: Lang; code: string; consent: TextConsent; createdAt: Date;
  event: string; slug: string; title: string; place: string; startsAt: Date; timeZone: string; plainLetters: boolean; maxParty: number; capacity: number | null; cancelledAt: Date | null;
}
const SIGNED = `select a.id as row, a.mode, a.answer, a.via, a.people, g.source = 'signup' as "signedUp", g.source = 'signup' and a.confirmed_at is null as waits, a.answered_at as "answeredAt",
    g.id as guest, g.name, g.last_name as "lastName", g.phone, g.language, g.code, g.consent, g.created_at as "createdAt",
    e.id as event, e.slug, e.title, e.place, e.starts_at as "startsAt", e.time_zone as "timeZone", e.plain_letters as "plainLetters", e.max_party as "maxParty", e.capacity, e.cancelled_at as "cancelledAt"
  from rsvp_answers a join rsvp_guests g on g.id = a.guest_id join rsvp_events e on e.id = g.event_id`;

const inTime = (is: Signed, at: Date): boolean => at < is.startsAt && at.getTime() < is.createdAt.getTime() + TO_CONFIRM;

/** The unconfirmed sign-ups that have a reply for a person, and whether that is only a YES of theirs that could not count, such as when it was full. The one written `at` this moment aside, among those of the phone and event of a row. To be read before the transaction. */
export async function withQuestions(kit: Kit, row: string, at: Date): Promise<Map<string, 'question' | 'yes'>> {
  const waiting = await (await tables(kit)).query<{ id: string; row: string }>(
    `select g.id, a.id as row from rsvp_answers t join rsvp_guests o on o.id = t.guest_id join rsvp_guests g on g.event_id = o.event_id and g.phone = o.phone
     join rsvp_answers a on a.guest_id = g.id and a.mode = t.mode where t.id = $1 and ${WAITS}`, [row]);
  if (waiting.length === 0) return new Map();
  const wrote = byGuest((await kit.replies.needsAttention({ limit: 10_000 })).items.filter((item) => item.kind === 'reply' && item.at.getTime() !== at.getTime()));
  const isYes = (item: Attention) => item.kind === 'reply' && item.answer === 'yes' && item.to !== null && OWN_TEXTS.includes(item.to.key.split(':')[0]!);
  return new Map(waiting.flatMap((guest) => { const items = wrote(guest); return items.length > 0 ? [[guest.id, items.every(isYes) ? 'yes' : 'question'] as const] : []; }));
}

/**
 * What a reply does for someone who signed up themselves before it counts as
 * an answer, under the event's lock. It answers which row it counts for, and
 * for how many people: after a first YES that is the guest of the list who
 * signed up, where it is clear who that is, and the sign-up becomes part of
 * them. Or whether all is done, with false for one that a person has to look
 * at, such as when there are not enough places left. Any other guest's reply
 * comes back as it is.
 */
export async function confirming(kit: Kit, tx: Tx, heard: Heard): Promise<{ row: string; people: number | null } | boolean> {
  const { row, answer, people, at } = heard;
  const [is] = await tx.query<Signed>(`${SIGNED} where a.id = $1`, [row]);
  if (!is?.signedUp) return { row, people };
  if (!is.waits) return { row, people };
  if (is.cancelledAt || !inTime(is, at)) return false;
  const asks = heard.questions.get(is.guest) === 'question';
  if (answer === 'no') {
    // The team may have entered an answer by now, and then it is a guest like any other.
    if (is.answer && is.via) return { row, people };
    // They never signed up, or think better of it. No text says so: they get none without a YES. It can still come, for as long as without the NO (clearSignups).
    if (!is.answeredAt || is.answeredAt < at) await tx.query(`update rsvp_answers set answer = 'no', answered_at = $2 where id = $1`, [row, at]);
    return true;
  }
  // Only the sign-up's own text asks for this YES. One to anything else says nothing of what the form holds.
  if (!OWN_TEXTS.includes(heard.message)) return is.answer && is.via ? { row, people } : false;
  const many = people ?? is.people;
  if ((people ?? 1) > is.maxParty || (is.answer === 'no' && (is.via === 'team' || (is.answeredAt && is.answeredAt >= at)))) return false;
  const listed = asks ? null : await listedAs(tx, is);
  const [theirs] = listed ? await tx.query<{ answer: 'yes' | 'no' | null; via: string | null; answeredAt: Date | null; people: number | null; row: string }>(
    'select id as row, answer, people, via, answered_at as "answeredAt" from rsvp_answers where mode = $1 and guest_id = $2', [is.mode, listed.id]) : [];
  // The team heard otherwise, or they wrote otherwise since.
  if (theirs?.answer === 'no' && (theirs.via === 'team' || (theirs.answeredAt && theirs.answeredAt >= at))) return false;
  if (!await hasPlaces(tx, { ...is, ...(theirs ?? {}) }, many)) {
    // They did agree to texts, so the team can let them in.
    if (is.consent.consentType === 'implied') await tx.query('update rsvp_guests set consent = $2 where id = $1', [is.guest, JSON.stringify(proven(is, at, heard.ready.address))]);
    // Whoever is coming all the same, and only wanted more, is not told that they are not.
    if (theirs?.answer !== 'yes') await sayFull(kit, tx, is, heard);
    return false;
  }
  if (listed) return { row: await takeIn(kit, tx, is, listed, at, heard.ready.address), people: many };
  await tx.query('update rsvp_guests set consent = $2 where id = $1', [is.guest, JSON.stringify(proven(is, at, heard.ready.address))]);
  await tx.query('update rsvp_answers set confirmed_at = $2 where id = $1', [row, at]);
  return { row, people: many };
}

/** The texts to which a YES is one to the sign-up: the one that asks, and the one that said it was full. */
export const OWN_TEXTS: readonly string[] = ['confirm', 'full'] satisfies MessageId[];

/**
 * Whether there are places for `many` with a guest, whose answer and number are
 * as they stand now. It is the one check for whoever came by the public page,
 * at their first YES and at every later one that adds people (answer in
 * hear.ts), under the event's lock. Whoever is coming keeps what they have.
 */
export async function hasPlaces(tx: Tx, is: { row: string; event: string; mode: Mode; capacity: number | null; answer: 'yes' | 'no' | null; people: number | null }, many: number | null): Promise<boolean> {
  if (is.capacity === null || (is.answer === 'yes' && (many ?? 1) <= (is.people ?? 1))) return true;
  return await coming(tx, is.event, is.mode, is.row) + (many ?? 1) <= is.capacity;
}

/** Someone who signed up says YES again, and their places are gone: one text, unless they are coming and only wanted more. */
export async function tellFull(kit: Kit, tx: Tx, heard: Heard): Promise<void> {
  const [is] = await tx.query<Signed>(`${SIGNED} where a.id = $1`, [heard.row]);
  if (is && is.answer !== 'yes') await sayFull(kit, tx, is, heard);
}

/** Once for each sign-up, however often they say yes: the key stays the same. */
async function sayFull(kit: Kit, tx: Tx, is: Signed, { ready: able, quiet }: Heard): Promise<void> {
  if (quiet) return;
  const how = (await sayLater(kit, tx, { ...able, mode: is.mode }, 'full', [is.phone])).get(is.phone);
  await kit.texts.send({
    contactId: is.guest, message: 'full', fill: fillOf(is, is, able.address), ...how, plain: is.plainLetters, key: keyOf('full', is.row, 0), expiresAt: is.startsAt, keepUntil: is.startsAt, consent: is.consent, first: true,
  }, { mode: is.mode, tx });
}

const ASKED_FOR = 'asked for';

/**
 * A guest said YES to another text than a sign-up's, and it counts. Whoever
 * filled in the form with their phone may be a stranger, so nothing of it
 * becomes theirs: a sign-up that can only be of this guest goes, and the YES is
 * their answer to it. True when it was for another number of people. The team
 * then reads of it under the reply (signedFor), and can ask.
 */
export async function dropSignup(kit: Kit, tx: Tx, { row, at, questions }: Heard): Promise<boolean> {
  const mark = `${ASKED_FOR} ${row} ${at.getTime()}`;
  const waiting = await tx.query<Signed>(
    `${SIGNED} where ${WAITS} and a.id <> $1 and (a.mode, g.event_id, g.phone) = (select t.mode, o.event_id, o.phone from rsvp_answers t join rsvp_guests o on o.id = t.guest_id where t.id = $1)`, [row]);
  for (const is of waiting) {
    // One made since the reply was written is not what they knew of, and deleting one with a question takes that along.
    if (is.createdAt > at || questions.has(is.guest)) continue;
    const listed = await listedAs(tx, is);
    const [theirs] = listed ? await tx.query<{ people: number | null }>('select people from rsvp_answers where id = $1 and guest_id = $2', [row, listed.id]) : [];
    if (!theirs) continue;
    await drop(kit, tx, [is.guest]);
    if (!is.answer && (is.people ?? 1) !== (theirs.people ?? 1)) await tx.query('insert into rsvp_marks (mark, at) values ($1, $2) on conflict (mark) do nothing', [`${mark} ${is.people ?? 1}`, kit.now()]);
  }
  // Also when the reply is given again.
  return (await tx.query('select 1 from rsvp_marks where mark like $1', [`${mark} %`])).length > 0;
}

/** For a reply that waits for a person: how many people someone had signed up for with that phone, not confirmed, when the guest's YES to another text came. Null for any other. */
export async function signedFor(kit: Kit): Promise<(item: Attention) => number | null> {
  const marks = await (await tables(kit)).query<{ mark: string }>('select mark from rsvp_marks where mark like $1', [`${ASKED_FOR} %`]);
  const by = new Map(marks.map(({ mark }) => { const [, , row, at, n] = mark.split(' '); return [`${row} ${at}`, Number(n)] as const; }));
  return (item) => (item.kind === 'reply' && item.to ? by.get(`${rowIn(item.to.key)} ${item.at.getTime()}`) ?? null : null);
}

interface Listed { id: string; name: string; lastName: string | null; phone: string; language: Lang; consent: TextConsent }

const wholeName = (who: Pick<Listed, 'name' | 'lastName'>): string => plain(`${who.name} ${who.lastName ?? ''}`).replaceAll(' ', '');
const firstName = (who: Pick<Listed, 'name'>): string => plain(who.name.split(' ')[0]!).replaceAll(' ', '');

/** The one guest of the list, or who confirmed before, that a sign-up can only be: with this phone, and the same name or else the same first name. Null when that is nobody, or two. */
async function listedAs(tx: Tx, signed: Signed): Promise<Listed | null> {
  const all = await tx.query<Listed>(
    `select g.id, g.name, g.last_name as "lastName", g.phone, g.language, g.consent from rsvp_guests g left join rsvp_answers a on a.guest_id = g.id and a.mode = $4
     where g.event_id = $1 and g.phone = $2 and g.id <> $3 and (g.only_mode is null or g.only_mode = $4) and (g.source = 'list' or a.confirmed_at is not null)`, [signed.event, signed.phone, signed.guest, signed.mode]);
  const same = all.filter((guest) => wholeName(guest) === wholeName(signed));
  const found = same.length > 0 ? same : all.filter((guest) => firstName(guest) === firstName(signed));
  return found.length === 1 ? found[0]! : null;
}

/** The consent of a sign-up once its phone's owner said YES: the page, the words that were ticked, and both times. */
function proven(is: Signed, at: Date, address: string): Extract<TextConsent, { consentType: 'express' }> {
  if (is.consent.consentType === 'express') return is.consent;
  return { consentType: 'express', sourceDescription: `${is.consent.sourceDescription ?? ''} ${fill(SIGNUP[is.language].proofConfirmed, inEvent(is, at, is.language))}`.trim(), sourceUrl: pageOf(address, is.slug) };
}

/** As much as HonkIO takes. */
const LONGEST_PROOF = 1000;

/** Makes a sign-up part of a guest of the list, who keeps their name. It answers their row in rsvp_answers. */
async function takeIn(kit: Kit, tx: Tx, is: Signed, listed: Listed, at: Date, address: string): Promise<string> {
  let { language } = listed;
  // A guest of the list is there in both modes, and nothing made up in test mode changes who they are.
  if (is.mode === 'LIVE') {
    language = is.language;
    let consent = proven(is, at, address);
    // What they agreed to on the team's word can be more than this one event, so both are kept.
    if (listed.consent.consentType === 'express') {
      const both = `${listed.consent.sourceDescription.replace(/[^.!?]$/, '$&.')} ${consent.sourceDescription}`;
      if (both.length <= LONGEST_PROOF) consent = { ...consent, sourceDescription: both };
    }
    await tx.query('update rsvp_guests set language = $2, consent = $3 where id = $1', [listed.id, language, JSON.stringify(consent)]);
  }
  const [theirs] = await tx.query<{ id: string }>(
    `insert into rsvp_answers (mode, guest_id, confirmed_at) values ($1, $2, $3) on conflict (mode, guest_id) do update set confirmed_at = excluded.confirmed_at returning id`, [is.mode, listed.id, at]);
  // Their own text told them of the event as it was then, and its row goes: what they know since is kept, the oldest (knows.ts).
  await tx.query(
    `update rsvp_answers a set told_by = a.told_by || jsonb_build_object('answer', least((a.told_by->>'answer')::int, was.of))
     from (select min(coalesce((told.value->>'of')::int, (told.value#>>'{}')::int)) as of from rsvp_answers s, jsonb_each(s.told_by) as told where s.id = $2 and told.key like 'confirm:%') as was
     where a.id = $1 and was.of is not null`, [theirs!.id, is.row]);
  await kit.contacts.save({ id: listed.id, name: listed.name, phone: listed.phone, language }, { tx });
  await drop(kit, tx, [is.guest]);
  // The last text of this phone may still be the one that names the sign-up.
  await tx.query('insert into rsvp_marks (mark, at) values ($1, $2) on conflict (mark) do nothing', [`${TAKEN_IN} ${is.row} ${theirs!.id}`, kit.now()]);
  return theirs!.id;
}

const TAKEN_IN = 'taken in';
/** The row in rsvp_answers that a reply counts for: another one once a sign-up became part of a guest of the list. */
export async function rowNow(kit: Kit, row: string): Promise<string> {
  const [mark] = await (await tables(kit)).query<{ mark: string }>('select mark from rsvp_marks where mark like $1', [`${TAKEN_IN} ${row} %`]);
  return mark?.mark.split(' ').at(-1) ?? row;
}

async function drop(kit: Kit, tx: Tx, guests: string[]): Promise<void> {
  await kit.contacts.deleteMany(guests, { tx });
  await tx.query('delete from rsvp_guests where id = any($1::uuid[])', [guests]);
}

/**
 * Deletes whoever signed up and did not confirm within 7 days, or by the
 * start, also after a NO, and the marks after 30 days, whatever mode the app is
 * in and whether it is connected or not. Whoever wrote something that waits for
 * a person stays until that is dealt with: deleting them would take it along.
 * One made as a test goes with it.
 *
 * The kit calls it whenever it wakes (lib/kit.ts). Twice at once is the same as
 * once.
 */
export async function clearSignups(kit: Kit): Promise<void> {
  const db = await tables(kit);
  const now = kit.now();
  const before = (ms: number) => new Date(now.getTime() - ms);
  await db.query('delete from rsvp_marks where at <= $1', [before(LEFT_ALONE)]);
  // The mode of the last connection where there is none now. The kit doesn't tell that.
  const [last] = await db.query<{ mode: Mode }>('select mode from honkio_kit_connection');
  if (!last) return;
  // In test mode no reply to a live text comes in, and a YES of the last day can still be at HonkIO.
  const late = `${WAITS} and (g.created_at <= case when g.only_mode = 'LIVE' then $1::timestamptz else $3 end or e.starts_at <= case when g.only_mode = 'LIVE' then $2::timestamptz else $4 end)`;
  const live = last.mode === 'LIVE' ? GRACE : DAY;
  const times = [before(TO_CONFIRM + live), before(live), before(TO_CONFIRM + GRACE), before(GRACE)];
  const found = await db.query<{ id: string; event: string; row: string }>(
    `select g.id, g.event_id as event, a.id as row from rsvp_guests g join rsvp_events e on e.id = g.event_id join rsvp_answers a on a.guest_id = g.id where ${late}`, times);
  if (found.length === 0) return;
  const wrote = byGuest((await kit.replies.needsAttention({ limit: 10_000 })).items.filter(({ kind }) => kind === 'reply'));
  // needsAttention has the mode the app is in. A question to a live text waits just the same while that is test mode.
  const elsewhere = last.mode === 'LIVE' ? [] : await db.query<{ contact: string | null; key: string | null }>(`select contact_id as contact, text_key as key from honkio_kit_inbox where mode = 'LIVE' and needs_attention and resolved_at is null`);
  const asked = new Set(elsewhere.flatMap(({ contact, key }) => [contact, key && rowIn(key)]));
  const over = found.filter((guest) => wrote(guest).length === 0 && !asked.has(guest.id) && !asked.has(guest.row));
  for (const [event, guests] of Map.groupBy(over, (guest) => guest.event)) {
    await change(kit, event, async (tx) => {
      // One may have confirmed meanwhile.
      const still = await tx.query<{ id: string }>(
        `select g.id from rsvp_guests g join rsvp_events e on e.id = g.event_id join rsvp_answers a on a.guest_id = g.id where ${late} and g.id = any($5::uuid[])`, [...times, guests.map(({ id }) => id)]);
      if (still.length > 0) await drop(kit, tx, still.map(({ id }) => id));
    });
  }
}

/**
 * What one sign-up can come to, for this event or any other whose sign-up is
 * open: the confirmation text, and the one that says it is full. `cents` is null
 * when HonkIO's price is not known, and 0 for an account it doesn't charge.
 */
export async function costAtMost(kit: Kit, event: Event): Promise<{ parts: number; cents: number | null }> {
  const [address, prices, events, first] = [await kit.address() ?? '', await kit.prices(), await listEvents(kit), await firstWords(kit)];
  const open = events.filter((one) => one.id !== event.id && one.signupOpen && !one.cancelledAt && one.startsAt > kit.now());
  let parts = 0;
  for (const one of [event, ...open]) {
    for (const language of ['en', 'fr'] as const) {
      const guest = { name: COSTLIEST, language, code: 'x'.repeat(12), people: one.maxParty };
      const [confirm, full] = [await kit.wording.render('confirm', language, fillConfirm(one, guest, address), { wording: first.confirm, plain: one.plainLetters }), await kit.wording.render('full', language, fillOf(one, guest, address), { wording: first.full, plain: one.plainLetters })];
      parts = Math.max(parts, confirm.segments + full.segments);
    }
  }
  return { parts, cents: prices && parts * prices.sentCents };
}

/** The name that costs the most, where an owner's words have one: as long as one can be, with a letter outside the phone alphabet that nothing plainer stands for. */
const COSTLIEST = `Ж${'x'.repeat(29)}`;

export { sameTime };
