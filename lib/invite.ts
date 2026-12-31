import { createHash, randomUUID } from 'node:crypto';
import { consentEnds, type Cost, costOf, DAY, daysBefore, type Db, fullestDay, type Kit, KitError, type L10n, type Lang, limitOf, mayText, type Mode, NotConnected, PARTS_A_MINUTE, roomNow, type TextConsent, toLocalInput } from '@honkio/app-kit';
import { tables } from './db';
import { change, getEvent, type Event } from './events';
import { fullName } from './guests';
import type { MessageId } from './messages';
import { WAITS } from './signup';
import { noteTexts } from './knows';
import { askedAnew, byGuest, counter, fillOf, keyOf, ownOf, type Counted, type Own } from './texts';

/** `again` asks those who have not answered, once. */
export type Asking = 'invitation' | 'again';

/** What a page said of some texts: how many, what they say and what they cost. It comes from a form, so nothing in it is taken for true: it is only compared. */
export interface Offered {
  mode: Mode;
  /** The event's. */
  version: number;
  count: number;
  parts: number;
  /** Null when the page could not say. */
  cents: number | null;
  /** Stands for the wording in both languages, whom it is from, and whether its costly letters stay. */
  words: string;
  /** How many go now and on which days after, such as "now:125,2027-01-05:50". */
  days: string;
}
/** The same of invitations, when their button was pressed. */
export interface Shown extends Offered {
  /** Stands for the guests it is for, with their names, phones and languages. */
  who: string;
  /** The page's own, by which a second press of it is known. */
  form: string;
  /** How often this text had been sent for the event by then. */
  sends: number;
}
/** What is not as the page showed it. `who`: as many guests, but others, or one was corrected. `days`: as many, on other days. `live` and `test`: the mode the app is in now. `priceKnown`: the page could not say what it costs. */
export type Difference = 'live' | 'test' | 'event' | 'guests' | 'who' | 'days' | 'words' | 'price' | 'priceKnown';

/** Shown.words. The event is in it as well, so that a form holds for its own alone. */
export const wordsOf = ({ id, plainLetters }: Pick<Event, 'id' | 'plainLetters'>, message: MessageId, wording: L10n, { organization, contact }: Own): string =>
  createHash('sha256').update(JSON.stringify([id, message, wording.en, wording.fr, plainLetters, organization, contact])).digest('base64url').slice(0, 22);

/** Nothing goes out while there is any. Fewer parts or cents than it said are no surprise to anyone. */
export const whatChanged = (shown: Offered & Partial<Shown>, now: Offered & Partial<Shown>): Difference[] => [
  ...(now.mode !== shown.mode ? [now.mode === 'LIVE' ? 'live' as const : 'test' as const] : []),
  ...(now.version !== shown.version ? ['event' as const] : []),
  ...(now.count !== shown.count ? ['guests' as const] : []),
  ...(now.count === shown.count && now.who !== shown.who ? ['who' as const] : []),
  ...(now.count === shown.count && now.days !== shown.days ? ['days' as const] : []),
  ...(now.words !== shown.words ? ['words' as const] : []),
  ...(now.cents !== null && shown.cents === null ? ['priceKnown' as const] : []),
  ...(now.parts > shown.parts || (now.cents !== null && shown.cents !== null && now.cents > shown.cents) ? ['price' as const] : []),
];

/** Why guests are not among those who get this text. */
export interface LeftOut {
  /** They texted STOP. */
  optedOut: number;
  answered: number;
  /** They signed up on the public page, and are asked there. */
  signedUp: number;
  /** What they wrote waits for a person to read. */
  look: number;
  /** Their invitation has not gone out, or did not get through. */
  waiting: number;
  /** They were asked before. */
  already: number;
  /** Permission from a purchase, a question or the like has ended by the day their text would go. */
  lapsed: number;
}

export interface Plan {
  /** Of the texts that go out. */
  cost: Cost;
  count: number;
  /** At most half of the daily limit each, so that guests who answer hear back the same day. */
  days: { at: Date; count: number; parts: number }[];
  /** So much went out in the last 24 hours, from this app or the rest of the account, that some of today’s will wait for room. */
  crowded: boolean;
  /** Their turn would come only after the start: they get nothing. */
  tooLate: number;
  leftOut: LeftOut;
  /** The guests of leftOut.lapsed, whom someone has to do something about. */
  lapsed: { id: string; name: string }[];
  /** What letters such as ç and ê add, or would add where the event leaves them out. */
  accents: { parts: number; cents: number | null };
  /** If each guest who can still say yes does so, once. */
  rest: { guests: number; cents: number | null; counts: ('replies' | 'thanks' | 'reminders')[] };
  /** One guest’s text as it is and without those letters: where it makes a difference, if it does for anyone. */
  sample: { language: Lang; text: string; plain: string } | null;
  /** The invitation does not say how to opt out. */
  missingOptOut: boolean;
  /** For sendInvites. */
  shown: Shown;
}

interface Row {
  id: string; name: string; lastName: string | null; phone: string; language: Lang; consent: TextConsent; code: string; source: 'list' | 'signup';
  row: string | null; no: number | null; invitedAt: Date | null; askedAgainAt: Date | null; answer: 'yes' | 'no' | null; people: number | null;
}
interface Asked extends Row, Counted {}
interface Work { plan: Plan; mode: Mode; address: string; own: Own; wording: L10n; limit: number | null; asked: Asked[] }

/**
 * Who gets a text, when, and what it costs. Nothing is sent, but it does put
 * guests the kit has not seen in this mode among its contacts, to know who has
 * opted out.
 */
export const planInvites = async (kit: Kit, event: Event, message: Asking): Promise<Plan> => (await workOut(kit, event, message)).plan;

async function workOut(kit: Kit, event: Event, message: Asking): Promise<Work> {
  const [db, connection] = [await tables(kit), await kit.connection.get()];
  if (!connection) throw new NotConnected();
  const { mode } = connection;
  const rows = await db.query<Row>(
    `select g.id, g.name, g.last_name as "lastName", g.phone, g.language, g.consent, g.code, g.source, a.id as row, a.invite_no as no, a.invited_at as "invitedAt", a.asked_again_at as "askedAgainAt", case when ${WAITS} then null else a.answer end as answer, a.people
     from rsvp_guests g left join rsvp_answers a on a.guest_id = g.id and a.mode = $1
     where g.event_id = $2 and (g.only_mode is null or g.only_mode = $1) order by g.created_at, g.id`, [mode, event.id]);
  const optedOut = await whoOptedOut(kit, event.id, rows);
  const { chosen, leftOut } = await choose(kit, mode, rows, optedOut, message);

  const [address, used, limit] = [await kit.address() ?? '', (await kit.wording.get(message)).text, limitOf(connection)];
  const theirs = message === 'invitation' ? event.invitation : null;
  const wording = { en: theirs?.en || used.en, fr: theirs?.fr || used.fr };
  const own = await ownOf(kit);
  const [open, now] = [event.cancelledAt === null, kit.now()];

  const counted = counter(kit, event, address, own);
  // As the settings and the event have it. Without its costly letters it is `accents` parts less.
  const texts = await counted(message, chosen, wording);
  const sized = chosen.map((guest, i) => ({ ...guest, ...texts[i]!, segments: texts[i]!.segments - (event.plainLetters ? texts[i]!.accents : 0) }));
  const { days, asked: turns, lapsed, tooLate } = placeIn(await placed(db, mode, now), limit, open ? sized : [], now, event.startsAt);
  const asked = turns.map(({ guest }) => guest);
  const count = asked.length;
  const cost = await costOf(kit, asked.map(({ segments, accents }) => ({ segments, accents: event.plainLetters ? 0 : accents })));
  const prices = await kit.prices();
  const accentParts = asked.reduce((sum, { accents }) => sum + accents, 0);

  const example = asked.find(({ accents }) => accents > 0) ?? asked[0];
  const say = async (guest: Row, plain: boolean) => kit.wording.render(message, guest.language, { ...fillOf(event, guest, address), ...own }, { wording, plain });
  const [full, plain] = example ? [await say(example, false), await say(example, true)] : [];

  const words = wordsOf(event, message, wording, own);
  const who = markOf(asked.map((guest) => [guest.id, guest.name, guest.phone, guest.language]).sort(([a], [b]) => (a! < b! ? -1 : 1)));

  // Some are asked anew, whose first invitation was taken back.
  const again = new Set(asked.map(({ id }) => id));
  const sends = await sendsOf(db, event.id, mode, message);
  let from = 0;
  const plan: Plan = {
    cost, count, crowded: (days[0]?.at.getTime() === now.getTime()) && days[0]!.count > roomNow(connection), tooLate, leftOut: { ...leftOut, lapsed: lapsed.length },
    lapsed: lapsed.map((guest) => ({ id: guest.id, name: fullName(guest) })),
    days: days.map((day) => ({ ...day, parts: asked.slice(from, from += day.count).reduce((sum, { segments }) => sum + segments, 0) })),
    accents: { parts: accentParts, cents: prices && accentParts * prices.sentCents },
    rest: await restOf(kit, event, rows.filter((guest) => !guest.answer && !optedOut.has(guest.id) && (guest.invitedAt !== null || guest.source === 'signup') && !again.has(guest.id)).concat(asked), counted),
    sample: example ? { language: example.language, text: full!.text, plain: plain!.text } : null,
    missingOptOut: asked.some(({ missingOptOut }) => missingOptOut),
    shown: { mode, version: event.version, count, parts: cost.parts, cents: cost.cents, words, who, days: inWords(days, now, event.timeZone), form: randomUUID(), sends },
  };
  return { plan, mode, address, own, wording, limit, asked };
}

const markOf = (what: unknown): string => createHash('sha256').update(JSON.stringify(what)).digest('base64url').slice(0, 22);

/** Someone added in the other mode is new to the kit in this one, and may have opted out all the same: it is the phone that does. */
async function whoOptedOut(kit: Kit, event: string, rows: readonly Row[]): Promise<Set<string>> {
  const ids = rows.map(({ id }) => id);
  let contacts = await kit.contacts.getMany(ids);
  // Whose phone was corrected in the other mode has the old one here.
  const unknown = rows.filter(({ id, phone }) => contacts.get(id)?.phone !== phone).map(({ id }) => id);
  if (unknown.length > 0) {
    // Under the event's lock, so that nobody taken off the list meanwhile is put back among the contacts.
    await change(kit, event, async (tx) => {
      const there = await tx.query<Pick<Row, 'id' | 'name' | 'phone' | 'language'>>('select id, name, phone, language from rsvp_guests where id = any($1::uuid[])', [unknown]);
      await kit.contacts.saveMany(there, { tx });
    });
    contacts = await kit.contacts.getMany(ids);
  }
  return new Set(ids.filter((id) => contacts.get(id)?.optedOutAt));
}

async function choose(kit: Kit, mode: Mode, rows: readonly Row[], optedOut: ReadonlySet<string>, message: Asking): Promise<{ chosen: Row[]; leftOut: LeftOut }> {
  const again = message === 'again';
  const inviteKey = (guest: Row) => keyOf('invitation', guest.row!, guest.no!);
  const silent = rows.filter((guest) => guest.invitedAt && !guest.answer);
  const texts = await kit.texts.getMany(silent.flatMap((guest) => [inviteKey(guest), keyOf('again', guest.row!, guest.no!)]), { mode });
  const items = again ? (await kit.replies.needsAttention({ limit: 10_000 })).items : [];
  const wrote = byGuest(items.filter(({ kind }) => kind === 'reply'));
  const stateOf = (guest: Row) => texts.get(inviteKey(guest))?.state;
  const why = (guest: Row): keyof LeftOut | null => {
    if (optedOut.has(guest.id)) return 'optedOut';
    if (guest.answer) return 'answered';
    if (guest.source === 'signup') return 'signedUp';
    if (!again) return guest.invitedAt && !askedAnew(texts, guest.row!, guest.no!) ? 'already' : null;
    if (guest.askedAgainAt) return 'already';
    if (!guest.invitedAt || !['sent', 'delivered'].includes(stateOf(guest) ?? '')) return 'waiting';
    return wrote(guest).length > 0 ? 'look' : null;
  };
  const [chosen, leftOut]: [Row[], LeftOut] = [[], { optedOut: 0, answered: 0, signedUp: 0, look: 0, waiting: 0, already: 0, lapsed: 0 }];
  for (const guest of rows) {
    const reason = why(guest);
    if (reason) leftOut[reason]++;
    else chosen.push(guest);
  }
  return { chosen, leftOut };
}

/** When the invitations of every event go out, those of the last 24 hours and those to come. */
async function placed(db: Db, mode: Mode, now: Date): Promise<number[]> {
  const rows = await db.query<{ at: Date }>(
    `select at from (select invited_at as at from rsvp_answers where mode = $1 union all select asked_again_at from rsvp_answers where mode = $1) as asked where at > $2`, [mode, new Date(now.getTime() - DAY)]);
  return rows.map(({ at }) => at.getTime());
}

/** How often this text was sent for the event, whoever pressed. */
const sendsOf = async (db: Db, eventId: string, mode: Mode, message: Asking): Promise<number> =>
  (await db.query<{ n: number }>('select count(*)::integer as n from rsvp_sends where event_id = $1 and mode = $2 and message = $3', [eventId, mode, message]))[0]!.n;

/** What invitations may take of a day's limit. Even the smallest leaves one a day. */
export const shareOf = (limit: number): number => Math.max(1, Math.floor(limit / 2));

interface Placed<Guest> { days: { at: Date; count: number }[]; asked: { guest: Guest; at: Date }[]; lapsed: Guest[]; tooLate: number }
const inWords = (days: Placed<unknown>['days'], now: Date, timeZone: string): string => days.map(({ at, count }) => `${at > now ? toLocalInput(at, timeZone).slice(0, 10) : 'now'}:${count}`).join(',');
/** A page is read for some minutes before its button is pressed. Until then its last guests can still be texted in time. */
const READING = 5 * 60_000;
const PART = 60_000 / PARTS_A_MINUTE;
/**
 * Whom to text on which day, over as many days as it takes: no 24 hours have
 * more than half of the limit in them, whichever event the others are about.
 * The texts of a day leave one after the other: whoever's would leave after
 * `end` gets none (`tooLate`), nor does anyone whose permission to be texted
 * has ended by then (`lapsed`). Those it ends for soonest go first.
 */
function placeIn<Guest extends Pick<Row, 'consent'> & { segments: number }>(others: readonly number[], limit: number | null, guests: readonly Guest[], now: Date, end: Date): Placed<Guest> {
  const aDay = limit === null ? Infinity : shareOf(limit);
  const endOf = ({ consent }: Guest) => consentEnds(consent)?.getTime() ?? Number.MAX_SAFE_INTEGER;
  const left = [...guests].sort((a, b) => endOf(a) - endOf(b));
  const placed: Placed<Guest> = { days: [], asked: [], lapsed: [], tooLate: 0 };
  // The same for all who press within these minutes, or the number would drop while they read.
  const wait = (Math.floor(now.getTime() / READING) + 1) * READING - now.getTime();
  let next = 0;
  for (let at = now.getTime(); next < left.length && at < end.getTime(); at += DAY) {
    const most = fullestDay(others, at);
    const day = { at: new Date(at), count: 0 };
    for (let gone = at + wait; next < left.length && day.count < aDay - most; next++) {
      const guest = left[next]!;
      gone += guest.segments * PART;
      if (!mayText(guest.consent, new Date(gone))) {
        placed.lapsed.push(guest);
        gone -= guest.segments * PART;
        continue;
      }
      if (gone > end.getTime()) break;
      placed.asked.push({ guest, at: day.at });
      day.count++;
    }
    if (day.count > 0) placed.days.push(day);
  }
  placed.tooLate = left.length - next;
  return placed;
}

async function restOf(kit: Kit, event: Event, guests: readonly Row[], counted: ReturnType<typeof counter>): Promise<Plan['rest']> {
  const prices = await kit.prices();
  const reminded = daysBefore(event.startsAt, event.timeZone, event.remindDays, event.remindTime) > kit.now();
  // The most they can bring, so that it does not come to more.
  const all = guests.map((guest) => ({ ...guest, people: event.maxParty }));
  let parts = 0;
  for (const message of reminded ? ['thanks', 'reminder'] as const : ['thanks'] as const) {
    for (const { segments, accents } of await counted(message, all, (await kit.wording.get(message)).text)) parts += segments - (event.plainLetters ? accents : 0);
  }
  return { guests: guests.length, cents: prices && parts * prices.sentCents + guests.length * prices.receivedCents, counts: ['replies', 'thanks', ...(reminded ? ['reminders' as const] : [])] };
}

/** `now` of them go out at once and the rest by `last`. None when everyone has been asked by then. */
export interface Sent { sent: number; now?: number; last?: Date }

/**
 * Sends what the page showed, once however often it is pressed: a second press
 * of the same page gets the answer of the first, unless there are guests to ask
 * again. `elsewhere`: nobody is left to
 * ask, since it was sent from another page after this one was opened.
 * `changed`, and nothing goes out, when anything else is not as the page
 * showed it (whatChanged).
 *
 * What is compared can't change before the texts are stored: the event and
 * its own words are read again under its lock, the wording that was compared
 * is the one handed to the kit, with the names of whom it is from, and the kit
 * takes a text only in the mode it was compared in, which it holds until the
 * transaction ends.
 */
export async function sendInvites(kit: Kit, eventId: string, message: Asking, shown: Shown): Promise<Sent | 'changed' | 'elsewhere'> {
  const event = await getEvent(kit, eventId);
  if (!event || event.cancelledAt) return 'changed';
  let work = await workOut(kit, event, message);
  const { mode } = work;
  // What this page's own press did, if there was one. Of an event that was changed since, the page is out of date.
  const pressedBefore = async (db: Db): Promise<Sent | 'changed' | undefined> => {
    const [row] = await db.query<Required<Sent> & { version: number }>('select sent, now, last, version from rsvp_sends where event_id = $1 and mode = $2 and message = $3 and form = $4', [eventId, mode, message, shown.form]);
    return row && (row.version === event.version ? { sent: row.sent, now: row.now, last: row.last } : 'changed');
  };
  const before = await pressedBefore(kit.db);
  // The other press may have been done while the guests were read here: they are read again, as it left them.
  if (before && work.plan.count > 0) work = await workOut(kit, event, message);
  const { plan, address, own, wording, limit, asked } = work;
  const nobodyLeft = async (db: Db): Promise<Sent | 'changed' | 'elsewhere'> => {
    if (event.startsAt <= kit.now()) return 'changed';
    if (await sendsOf(db, eventId, mode, message) > shown.sends) return 'elsewhere';
    // Only when everyone has been asked, and not when those who are left can't be.
    return plan.tooLate === 0 && plan.lapsed.length === 0 ? { sent: 0 } : 'changed';
  };
  // With guests to ask by now, added since or to be asked anew, it is not done.
  if (before) return plan.count === 0 ? before : 'changed';
  if (plan.count === 0) return nobodyLeft(kit.db);
  if (whatChanged(shown, plan.shown).length > 0) return 'changed';

  return change(kit, eventId, async (tx): Promise<Sent | 'changed' | 'elsewhere'> => {
    // Pressed twice at the same moment: the other press had the lock first.
    const meanwhile = await pressedBefore(tx);
    if (meanwhile) return meanwhile;
    // As it was worked out just now, or the page is asked for again.
    const [is] = await tx.query<{ same: boolean }>('select version = $2 and plain_letters = $3 and invitation is not distinct from $4::jsonb and cancelled_at is null as same from rsvp_events where id = $1', [eventId, event.version, event.plainLetters, event.invitation && JSON.stringify(event.invitation)]);
    if (!is?.same) return 'changed';
    const column = message === 'invitation' ? 'invited_at' : 'asked_again_at';
    // Still as they were: an invitation sent meanwhile, also again, has set a time or the next number.
    const free = await tx.query<{ same: boolean }>(
      `select (g.consent, g.name, g.phone, g.language, g.code) = (n.consent, n.name, n.phone, n.language, n.code) as same from jsonb_to_recordset($2::jsonb) as n (id uuid, no int, asked boolean, consent jsonb, name text, phone text, language text, code text) join rsvp_guests g on g.id = n.id left join rsvp_answers a on a.guest_id = g.id and a.mode = $1
       where a.answer is null and (a.${column} is not null) = n.asked and coalesce(a.invite_no, 0) = n.no`,
      [mode, JSON.stringify(asked.map(({ id, no, invitedAt, consent, name, phone, language, code }) => ({ id, consent, name, phone, language, code, no: no ?? 0, asked: message === 'invitation' && invitedAt !== null })))]);
    if (free.length === 0) return nobodyLeft(tx);
    if (free.length < asked.length || free.some(({ same }) => !same)) return 'changed';

    // After the event's own lock, always: another event may be placing its invitations in the same days.
    await tx.lock('invitations');
    const now = kit.now();
    // By the time of now, also whether permission lasts until each one's turn.
    const { asked: turns, days } = placeIn(await placed(tx, mode, now), limit, asked, now, event.startsAt);
    if (inWords(days, now, event.timeZone) !== shown.days) return 'changed';

    await kit.contacts.saveMany(asked.map(({ id, phone, name, language }) => ({ id, phone, name, language })), { tx });
    const rows = await tx.query<{ row: string; no: number; guest: string }>(
      `insert into rsvp_answers as a (mode, guest_id, ${column}, told_version) select $1, id, at, $3 from jsonb_to_recordset($2::jsonb) as n (id uuid, at timestamptz)
       on conflict (mode, guest_id) do update set ${column} = excluded.${column}, told_version = excluded.told_version${message === 'invitation' ? ', invite_no = a.invite_no + 1, asked_again_at = null' : ''}
       returning id as row, invite_no as no, guest_id as guest`, [mode, JSON.stringify(turns.map(({ guest, at }) => ({ id: guest.id, at }))), event.version]);
    const rowOf = new Map(rows.map((row) => [row.guest, row]));
    // By the guests' ids, the order the kit takes people in, so that no two presses wait for each other.
    for (const { guest, at } of turns.toSorted((a, b) => (a.guest.id < b.guest.id ? -1 : 1))) {
      const { row, no } = rowOf.get(guest.id)!;
      await kit.texts.send({
        contactId: guest.id, message, fill: { ...fillOf(event, guest, address), ...own }, wording, plain: event.plainLetters, key: keyOf(message, row, no),
        ...(at > now && { sendAt: at }), expiresAt: event.startsAt, keepUntil: event.startsAt, consent: guest.consent,
      }, { mode, tx });
    }
    await noteTexts(tx, event, turns.map(({ guest }) => { const { row, no } = rowOf.get(guest.id)!; return { key: keyOf(message, row, no), language: guest.language, wording }; }));
    const sent = { sent: asked.length, now: turns.filter(({ at }) => at <= now).length, last: turns.at(-1)!.at };
    await tx.query('insert into rsvp_sends (event_id, mode, message, form, version, sent, now, last) values ($1, $2, $3, $4, $5, $6, $7, $8)', [eventId, mode, message, shown.form, event.version, sent.sent, sent.now, sent.last]);
    return sent;
  }).catch((err: unknown) => {
    if (err instanceof KitError && err.code === 'OTHER_MODE') return 'changed';
    throw err;
  });
}

/**
 * This event’s own invitation. A language left empty, or as the settings have
 * it, keeps following the settings. Throws the kit's BadInput, whose field is
 * the language, for a wording that can't go out. False when the event is gone.
 */
export async function saveInvitation(kit: Kit, eventId: string, typed: L10n): Promise<boolean> {
  await kit.wording.check('invitation', typed);
  const { text } = await kit.wording.get('invitation');
  const own = (lang: Lang) => { const said = typed[lang].replace(/\r\n?/g, '\n').trim(); return said === text[lang].trim() ? '' : said; };
  const wording = { en: own('en'), fr: own('fr') };
  return change(kit, eventId, async (tx) =>
    (await tx.query('update rsvp_events set invitation = $2 where id = $1 returning 1', [eventId, wording.en || wording.fr ? JSON.stringify(wording) : null])).length > 0);
}
