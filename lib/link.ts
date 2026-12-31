/** A guest's own page behind their personal link: what it shows, and the answer they give there. */
import { type Db, type Kit, type Lang, type Mode, plain, type Visit } from '@honkio/app-kit';
import { isCode } from './code';
import { tables } from './db';
import { change, modeOf, type Event } from './events';
import { answer } from './hear';
import { readyToRemind } from './reminders';

/** Codes that lead nowhere, tried by one visitor. */
const WRONG = { visitor: 30, perMs: 60 * 60_000 };
/** Answers saved for one guest. Each yes can write a reminder and take the last one back, so a script on one link could do that without end. */
const SAVED = { visitor: 20, perMs: 60 * 60_000 };

/** All that a guest's page has. Not their last name, their phone or anyone else, so that none can end up in it. */
export interface Mine {
  mode: Mode;
  /** Null where the list has nothing that is surely a first name. */
  firstName: string | null;
  language: Lang;
  event: Pick<Event, 'title' | 'place' | 'description' | 'startsAt' | 'timeZone' | 'maxParty' | 'version'>;
  /** `started` and `cancelled` take no more answers. */
  state: 'open' | 'started' | 'cancelled';
  answer: 'yes' | 'no' | null;
  /** How many a yes was for. It stays with a no. */
  people: number | null;
  answeredAt: Date | null;
}

/**
 * Why a link shows no guest. `nobody`: the code is wrong or old, or is of
 * someone who signed up and has not confirmed, and which of them is not said.
 * `wait`: wrong or old too, after many such from this visitor. `paused`: the app is not
 * connected, so there is no telling test answers from real ones.
 */
export type NoOne = 'nobody' | 'wait' | 'paused';

interface Row extends Event { guest: string; name: string; lastName: string | null; language: Lang; answer: 'yes' | 'no' | null; people: number | null; answeredAt: Date | null }

async function rowOf(db: Db, mode: Mode, code: string): Promise<Row | null> {
  const [row] = await db.query<Row>(
    `select g.id as guest, g.name, g.last_name as "lastName", g.language, e.id, e.title, e.place, e.description, e.starts_at as "startsAt", e.time_zone as "timeZone", e.max_party as "maxParty",
       e.version, e.cancelled_at as "cancelledAt", a.answer, a.people, a.answered_at as "answeredAt"
     from rsvp_guests g join rsvp_events e on e.id = g.event_id left join rsvp_answers a on a.guest_id = g.id and a.mode = $1
     where g.code = $2 and (g.only_mode is null or g.only_mode = $1) and (g.source <> 'signup' or a.confirmed_at is not null)`, [mode, code]);
  return row ?? null;
}

const stateOf = (kit: Kit, { cancelledAt, startsAt }: Row): Mine['state'] => (cancelledAt ? 'cancelled' : startsAt <= kit.now() ? 'started' : 'open');

/** How many a guest can choose. The number they have can be over the event's own, which the team may enter or lower later: they keep it or go down from it, and never up. */
export const mostFor = (maxParty: number, people: number | null): number => Math.max(maxParty, people ?? 1);

const TITLES = /^(m|mr|mrs|ms|miss|mme|mlle|dr|dre|me|prof)\.?$/i;
/** A household, or what could be one: "Les Roy" is a family or a man called Les, and the list does not say which. */
const HOUSEHOLD = /^(the|les|(la )?famille|family)( |$)| (family|famille)$/i;
/** In capitals, as many lists have last names. One letter is an initial. */
const CAPITALS = (word: string): boolean => word === word.toUpperCase() && (word.match(/\p{Lu}/gu)?.length ?? 0) > 1;
/** The words of a name without those of the last one, at its end or its start, however either is written. */
function without(name: string, lastName: string): string {
  const [words, last] = [name.replace(',', ', ').split(/\s+/).filter(Boolean), plain(lastName)];
  const isLast = (some: string[]) => last !== '' && plain(some.join(' ')) === last;
  for (let n = 1; n <= words.length; n++) {
    if (isLast(words.slice(-n))) return words.slice(0, -n).join(' ');
    if (isLast(words.slice(0, n))) return words.slice(n).join(' ');
  }
  return name;
}
/**
 * No last name may be on the page, and a list can have it in `name`: "Marie
 * Tremblay", "Tremblay, Marie" and "TREMBLAY Marie" are Marie, and so is "Marie
 * Tremblay" with Tremblay beside it. "Mme Tremblay" and "Famille Tremblay" have
 * no first name, and are greeted without any. So is "JP Roy": JP are initials or
 * a short last name.
 */
export function firstName({ name, lastName }: { name: string; lastName: string | null }): string | null {
  if (HOUSEHOLD.test(name)) return null;
  if (lastName) {
    const rest = without(name, lastName);
    return !rest || TITLES.test(rest) ? null : rest;
  }
  const words = name.slice(name.indexOf(',') + 1).trim().split(/\s+/);
  const small = words.filter((word) => !CAPITALS(word));
  const [first = ''] = words;
  if (!first || TITLES.test(first) || (small.length > 0 && CAPITALS(first) && first.length < 3)) return null;
  return small[0] ?? first;
}

/**
 * Whose link this is. A right code always works and is never counted: nobody
 * can guess one of 31^12, while one address can be that of a whole guest list,
 * behind an office's network or with a wrong VISITOR_HEADER. The limit is for
 * wrong ones. What can be no code at all is not even looked up.
 */
async function find(kit: Kit, visit: Visit, typed: string): Promise<{ mode: Mode; row: Row } | NoOne> {
  const mode = await modeOf(kit);
  if (!mode) return 'paused';
  const code = typed.toLowerCase();
  if (!isCode(code)) return 'nobody';
  const row = await rowOf(await tables(kit), mode, code);
  if (row) return { mode, row };
  return await kit.limits.take(visit, 'link', WRONG) ? 'nobody' : 'wait';
}

/** What the page at a personal link shows. Opening it changes no answer, whoever or whatever does: phones open links by themselves to preview them. */
export async function openLink(kit: Kit, visit: Visit, code: string): Promise<Mine | NoOne> {
  const found = await find(kit, visit, code);
  if (typeof found === 'string') return found;
  const { mode, row } = found;
  const { title, place, description, startsAt, timeZone, maxParty, version } = row;
  return { mode, firstName: firstName(row), language: row.language, event: { title, place, description, startsAt, timeZone, maxParty, version }, state: stateOf(kit, row), answer: row.answer, people: row.people, answeredAt: row.answeredAt };
}

/** An answer as the page's form sends it, with what the page showed. Nothing in it is taken for true. */
export interface Pressed {
  answer: 'yes' | 'no';
  /** Null keeps the number there is, or else is one. */
  people: number | null;
  shown: { mode: Mode; version: number; answeredAt: number | null };
}

/**
 * Nothing is stored but with `saved`. `newer`: an answer came in that the page
 * did not show. `event`: the day, time, place or title is not the one the page
 * showed. `full`: they came by the public sign-up page, and there are not so
 * many places left. `often`: they changed it 20 times within the hour. `closed`: it has started, or is called off. `again`: the form can't
 * be read, or is of a page from before. `browser`: it does not say that it is
 * from the app's own page, and pressing again would not help.
 */
export type Outcome = 'saved' | 'newer' | 'event' | 'full' | 'often' | 'closed' | 'again' | 'browser';
export const OUTCOMES: readonly Outcome[] = ['saved', 'newer', 'event', 'full', 'often', 'closed', 'again', 'browser'];

/** Saves what a guest pressed on their page, and sends no text. `answeredAt` is when the answer that counts now was given. */
export async function answerByLink(kit: Kit, visit: Visit, code: string, pressed: Pressed): Promise<{ outcome: Outcome; answeredAt: Date | null } | NoOne> {
  const found = await find(kit, visit, code);
  if (typeof found === 'string') return found;
  const { mode, row: { id: event, guest } } = found;
  const ready = await readyToRemind(kit, event, { guest });
  return change(kit, event, async (tx) => {
    // As it is now, under the event's lock.
    const is = await rowOf(tx, mode, code.toLowerCase());
    if (!is) return 'nobody';
    const { answer: said, people, shown } = pressed;
    const but = (outcome: Outcome) => ({ outcome, answeredAt: is.answeredAt });
    if (stateOf(kit, is) !== 'open') return but('closed');
    if (shown.mode !== mode) return but('again');
    if (shown.version !== is.version) return but('event');
    if (said === 'yes' && people !== null && (people < 1 || people > mostFor(is.maxParty, is.people))) return but('again');
    if ((is.answeredAt?.getTime() ?? null) !== shown.answeredAt) {
      // Pressed twice, it is saved.
      return but(is.answer === said && (said === 'no' || people === null || people === (is.people ?? 1)) ? 'saved' : 'newer');
    }
    if (!await kit.limits.take(visit, 'answer', SAVED, { tx, who: guest })) return but('often');
    // Someone whose link was sent by email has not been asked by text, and has no row yet.
    const [answers] = await tx.query<{ id: string }>('insert into rsvp_answers (mode, guest_id) values ($1, $2) on conflict (mode, guest_id) do update set mode = excluded.mode returning id', [mode, guest]);
    const now = kit.now();
    // HonkIO's clock dates a reply, and can be a little ahead of this one.
    const at = is.answeredAt && is.answeredAt > now ? is.answeredAt : now;
    const done = await answer(kit, tx, answers!.id, { answer: said, people: said === 'yes' ? people : null, at, via: 'link', ready });
    if (done === 'full') return but('full');
    // They have read the event as it is now.
    await tx.query('update rsvp_answers set told_version = $2 where id = $1', [answers!.id, is.version]);
    return { outcome: 'saved' as const, answeredAt: at };
  });
}
