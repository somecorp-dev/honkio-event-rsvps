/** What every text to a guest has in common: its key, what fills it in, and how a first one says how to stop. */
import { type Attention, type HowToSay, type Kit, type L10n, type Lang, type Mode, NotConnected, textDayAndTime, type TextState, type Tx } from '@honkio/app-kit';
import { linkTo } from './code';
import { modeOf, type Event } from './events';
import { LIMITED, type MessageId } from './messages';

/**
 * The name of a text. `answer` is the id of the guest's row in rsvp_answers,
 * and `n` tells apart those of one message: for an invitation, a confirm
 * and asking again the row's invite_no, for a reminder its reminder_no, for thanks and sorry
 * how many of the two there were, for a change the event's version, and 0 for
 * the others.
 */
export const keyOf = (message: MessageId, answer: string, n: number): string => `${message}:${answer}:${n}`;

/** Above every version an event will have. */
const ANEW = 100_000;
/**
 * The names a text about a change (`n` is the version) or a cancelled event
 * (0) can have for one guest. A key that was taken back can't be used again:
 * once a guest is corrected, theirs goes out under the next.
 */
export const keysAnew = (message: 'changed' | 'cancelled', answer: string, n: number): string[] => Array.from({ length: 10 }, (_, i) => keyOf(message, answer, n + i * ANEW));

/** The row in rsvp_answers that a key names. Null for a key of another make. */
export const rowIn = (key: string): string | null => /^[a-z]+:([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}):\d+$/.exec(key)?.[1] ?? null;

/**
 * What waits for a person, by the guest it is about. `row` is the id of theirs
 * in rsvp_answers. The text it is about says whose it is. Its contact does not:
 * a reply to someone who was removed comes with another guest who has the same
 * phone, perhaps of another event. Only what is about no text goes by it.
 */
export function byGuest(items: readonly Attention[]): (guest: { id: string; row: string | null }) => Attention[] {
  const of = Map.groupBy(items, (item) => { const key = item.kind === 'reply' ? item.to?.key : item.key; return key ? rowIn(key) : item.contact?.id ?? null; });
  // Both are ids that nothing else has.
  return ({ id, row }) => [...(of.get(id) ?? []), ...((row && of.get(row)) || [])].sort((a, b) => a.at.getTime() - b.at.getTime());
}

/**
 * Whether someone who was invited is to be invited anew, by their texts (kit.texts.getMany). One that was taken back, for an answer
 * that was a mistake or a correction, never reached them. Nor did the one that asks again, whose key is used.
 */
export const askedAnew = (texts: ReadonlyMap<string, { state: string }>, row: string, invite: number): boolean =>
  (['invitation', 'again'] as const).some((message) => texts.get(keyOf(message, row, invite))?.state === 'cancelled');

/** Every thank you and sorry a guest can have: one of an earlier answer may still wait. */
export const answersTo = (row: string, thanks: number): string[] => Array.from({ length: thanks }, (_, i) => [keyOf('thanks', row, i + 1), keyOf('sorry', row, i + 1)]).flat();

/** Once there is an answer, nobody is asked for one: what still waits to go out is taken back. In the transaction that saves it, after people are saved. */
export async function stopAsking(kit: Kit, tx: Tx, mode: Mode, row: string, invite: number): Promise<void> {
  await kit.texts.cancelMany([keyOf('invitation', row, invite), keyOf('confirm', row, invite), keyOf('again', row, invite), keyOf('full', row, 0)], { mode, tx });
}

const PENDING: readonly string[] = ['waiting', 'scheduled'];
/** HonkIO is asked for a timed text back by the next wake. Closer to its time than this, it may be too late. */
const TOO_CLOSE = 5 * 60_000;

/**
 * Takes back what has not gone out of these texts. `back`: those that surely
 * won't, by their key, with the time they had, null for now. They can be
 * written again, under another key. `unsure`: HonkIO is asked for them, but
 * their time is so near that one may leave all the same. `held`: the same for
 * those whose time has passed, and that HonkIO had not sent as far as the kit
 * knows, since the day had no room. `gone`: those that went out, or may have,
 * or had ended before. A key that no text has is in none.
 */
export async function takeBack(kit: Kit, tx: Tx, mode: Mode, keys: readonly string[]): Promise<{ back: Map<string, Date | null>; unsure: Set<string>; held: Set<string>; gone: Set<string> }> {
  const texts = await kit.texts.getMany(keys, { mode, tx });
  const pending = [...texts].filter(([, { state }]) => PENDING.includes(state));
  const outcomes = await kit.texts.cancelMany(pending.map(([key]) => key), { mode, tx });
  const now = kit.now();
  const asked = pending.filter(([key, { sendAt }]) => outcomes.get(key) === 'asked' && sendAt && sendAt > now);
  // One whose request is under way counts as well, though it still says that it waits here.
  const unsure = new Set(asked.flatMap(([key, { sendAt }]) => (isNear(sendAt!, now) ? [key] : [])));
  const back = new Map([...pending.filter(([key]) => outcomes.get(key) === 'cancelled'), ...asked.filter(([key]) => !unsure.has(key))].map(([key, { sendAt }]) => [key, sendAt]));
  const held = new Set(pending.flatMap(([key, { state, sendAt }]) => (state === 'scheduled' && sendAt && sendAt <= now ? [key] : [])));
  return { back, unsure, held, gone: new Set([...texts.keys()].filter((key) => !back.has(key) && !unsure.has(key) && !held.has(key))) };
}
const isNear = (sendAt: Date, now: Date): boolean => sendAt.getTime() <= now.getTime() + TOO_CLOSE;
/** Whether it is too late to be sure of having it back from HonkIO. One that is still here can be, up to its time. */
export const atHonkio = ({ state, sendAt }: Pick<TextState, 'state' | 'sendAt'>, now: Date): boolean => state === 'scheduled' && sendAt !== null && isNear(sendAt, now);

/** For {{people}}: "1 person", "3 personnes". */
export const peopleText = (n: number, lang: Lang): string => (lang === 'fr' ? `${n} ${n === 1 ? 'personne' : 'personnes'}` : `${n} ${n === 1 ? 'person' : 'people'}`);

interface Guest { name: string; language: Lang; code: string; people: number | null }
/** What a guest's texts are filled in with. `people` is how many they answer for, one when nobody has said. */
export const fillOf = (
  event: Pick<Event, 'title' | 'place' | 'startsAt' | 'timeZone'>, guest: Guest, address: string,
): Record<string, string> => ({
  name: guest.name, event: event.title, place: event.place, people: peopleText(guest.people ?? 1, guest.language), link: linkTo(address, guest.code), ...textDayAndTime(event.startsAt, event.timeZone, guest.language),
});

/** The text that asks a stranger to confirm: without a name, and with a word on the places where there is a maximum. */
export const fillConfirm = (event: Parameters<typeof fillOf>[0] & Pick<Event, 'capacity'>, guest: Omit<Guest, 'name'>, address: string): Record<string, string> => ({
  ...fillOf(event, { ...guest, name: '' }, address), limit: event.capacity === null ? '' : LIMITED[guest.language],
});
/** Until when it may go out. They wait for it, and a day later it would only puzzle them. */
export const confirmUntil = (startsAt: Date, signedUpAt: Date): Date => new Date(Math.min(startsAt.getTime(), signedUpAt.getTime() + 24 * 60 * 60_000));

/** The names the kit fills in by itself, unless they are given. */
export interface Own extends Record<string, string> { organization: string; contact: string }
/** Whom a text is from. Given with each one, so that it goes out as it was counted, whatever the settings say by then. */
export async function ownOf(kit: Kit): Promise<Own> {
  const { name, contact } = await kit.branding.get();
  return { organization: name, contact: contact ?? '' };
}

/** So many questions to the database at once, of the 5 connections a copy of the app has. */
const AT_ONCE = 4;
export type Counted = { segments: number; accents: number; missingOptOut: boolean };
/** Counts a message for many guests. Two of one name and language get texts of one length, so each is counted once: a link is as long for everyone. */
export function counter(kit: Kit, event: Parameters<typeof fillOf>[0], address: string, own?: Own) {
  return async (message: MessageId, guests: readonly Guest[], wording: L10n): Promise<Counted[]> => {
    const nameOf = ({ language, name, people }: Guest) => JSON.stringify([language, name, people]);
    const known = new Map<string, Counted>();
    const todo = [...new Map(guests.map((guest) => [nameOf(guest), guest]))];
    const next = async () => {
      for (let one = todo.pop(); one; one = todo.pop()) {
        const [name, guest] = one;
        known.set(name, await kit.wording.render(message, guest.language, { ...fillOf(event, guest, address), ...own }, { wording }));
      }
    };
    await Promise.all(Array.from({ length: AT_ONCE }, next));
    return guests.map((guest) => known.get(nameOf(guest))!);
  };
}

/** Every text but an invitation. Most say nothing of STOP, since one went before them. Not always: someone can say yes on the phone, have a new one, or sign up on the public page. */
export type Later = 'confirm' | 'full' | 'thanks' | 'sorry' | 'reminder' | 'changed' | 'cancelled';
const LATER: readonly Later[] = ['confirm', 'full', 'thanks', 'sorry', 'reminder', 'changed', 'cancelled'];
const OPT_OUT: L10n = { en: 'Reply STOP to opt out.', fr: 'Répondez ARRET pour vous désabonner.' };

/** What a transaction that sends texts needs, and can't read within itself. */
export interface Ready {
  mode: Mode;
  /** The app's own address, for links. */
  address: string;
  /** What each of the later texts says when it is the first one a phone gets. */
  first: Record<Later, L10n>;
  /** What the text that asks again says. */
  again: L10n;
}

/** To be called before the transaction: each of these reads on a connection of its own. `known` for a reply, which is heard while the app is disconnected too: the mode it is in. */
export async function ready(kit: Kit, known?: Mode): Promise<Ready> {
  const mode = await modeOf(kit) ?? known;
  if (!mode) throw new NotConnected();
  return { mode, address: await kit.address() ?? '', first: await firstWords(kit), again: (await kit.wording.get('again')).text };
}

/** Each of the later texts as the first one to a phone. */
export async function firstWords(kit: Kit): Promise<Ready['first']> {
  const first = {} as Ready['first'];
  for (const message of LATER) {
    const { text } = await kit.wording.get(message);
    first[message] = { en: await withOptOut(kit, message, 'en', text.en), fr: await withOptOut(kit, message, 'fr', text.fr) };
  }
  return first;
}

/** On a line of its own: a wording can end with a web address, or without a full stop. */
async function withOptOut(kit: Kit, message: Later, lang: Lang, wording: string): Promise<string> {
  const nothing = Object.fromEntries(['name', 'event', 'day', 'time', 'place', 'people', 'link', 'limit'].map((name) => [name, '']));
  // The kit tells it of first texts only, which an invitation is, whatever its words. The one to confirm has a fill-in of its own.
  const { missingOptOut } = await kit.wording.render(message === 'confirm' ? message : 'invitation', lang, nothing, { wording: { en: wording, fr: wording } });
  return missingOptOut ? `${wording}\n${OPT_OUT[lang]}` : wording;
}

/**
 * How to say one of the later texts to each of these phones, for texts.send
 * and wording.render: as the settings have it, or with how to opt out at its
 * end where no text of a guest who has it now is known to have gone to that
 * phone in this mode. One that went to a guest's earlier phone, or never left,
 * told this one nothing. `plain` is the event's own choice, for the caller to add.
 */
export async function sayLater(kit: Kit, tx: Tx, { mode, first }: Ready, message: Later, phones: readonly string[]): Promise<Map<string, HowToSay>> {
  const rows = await tx.query<{ id: string; invites: number; reminders: number; thanks: number; version: number }>(
    `select a.id, a.invite_no as invites, a.reminder_no as reminders, a.thanks, e.version
     from rsvp_guests g join rsvp_answers a on a.guest_id = g.id and a.mode = $1 join rsvp_events e on e.id = g.event_id where g.phone = any($2)`, [mode, phones]);
  const keys = rows.flatMap(({ id, invites, reminders, thanks, version }) => {
    const upTo = (is: MessageId, last: number) => Array.from({ length: last + 1 }, (_, n) => keyOf(is, id, n));
    return [...upTo('invitation', invites), ...upTo('confirm', invites), ...upTo('again', invites), ...upTo('reminder', reminders), ...Array.from({ length: version + 1 }, (_, n) => keysAnew('changed', id, n)).flat(), ...keysAnew('cancelled', id, 0), ...upTo('thanks', thanks), ...upTo('sorry', thanks), ...upTo('full', 0)];
  });
  const states = await kit.texts.getMany(keys, { mode, tx });
  const reached = new Set([...states.values()].flatMap(({ state, phone }) => (state === 'sent' || state === 'delivered' ? [phone] : [])));
  return new Map(phones.map((phone) => [phone, reached.has(phone) ? {} : { wording: first[message] }]));
}
