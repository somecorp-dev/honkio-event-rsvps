/**
 * Who knows of an event as it is now. One rule for every text: a guest who has
 * heard of the event knows of a change once a text whose own words name what
 * changed has really left, or once they answered on their own page. What a text
 * tells is noted when it is stored (rsvp_answers.told_by), and what became of
 * it is asked of the kit each time.
 */
import type { Kit, L10n, Lang, Mode, TextState, Tx } from '@honkio/app-kit';
import type { ChangedIn, Event } from './events';
import { keyOf, keysAnew } from './texts';

const FACTS = ['title', 'place', 'when'] as const;
export type Fact = (typeof FACTS)[number];

/**
 * Each text by its key, with the version of the event it is of and what of it
 * the words name. And versions: `link` for what they last answered on their own
 * page, `answer` for the event as it was when they first answered. `before`:
 * they had texts from a version of the app that did not note them.
 */
export type ToldBy = Record<string, number | { of: number; names: Fact[] }>;

/** What these words tell of an event. The place, only when it has one. */
function namesIn(wording: string, place: string): Fact[] {
  const has = (name: string) => new RegExp(`\\{\\{\\s*${name}\\s*\\}\\}`).test(wording);
  return FACTS.filter((fact) => (fact === 'title' ? has('event') : fact === 'place' ? has('place') && place.trim() !== '' : has('day') && has('time')));
}

/** Notes what these texts tell, by the words they were stored with. In the same transaction. */
export async function noteTexts(tx: Tx, { version, place }: Pick<Event, 'version' | 'place'>, texts: readonly { key: string; language: Lang; wording: L10n }[]): Promise<void> {
  if (texts.length === 0) return;
  const notes = texts.map(({ key, language, wording }) => ({ row: key.split(':')[1], key, told: { of: version, names: namesIn(wording[language], place) } }));
  await tx.query(
    `update rsvp_answers a set told_by = a.told_by || n.by
     from (select row, jsonb_object_agg(key, told) as by from jsonb_to_recordset($1::jsonb) as k (row uuid, key text, told jsonb) group by row) as n where a.id = n.row`, [JSON.stringify(notes)]);
}

const all = (facts: readonly Fact[], version: number): ChangedIn => Object.fromEntries(facts.map((fact) => [fact, version]));
/** In which version each part of what guests are told last changed, once `was` is saved as `next`. When that isn't known, all of it did. */
export function changedIn(was: Event, next: Event): ChangedIn {
  const before = was.changedIn ?? (was.version > 1 ? all(FACTS, was.version) : {});
  if (next.version <= was.version) return before;
  const other = FACTS.filter((fact) => (fact === 'when' ? next.startsAt.getTime() !== was.startsAt.getTime() || next.timeZone !== was.timeZone : next[fact] !== was[fact]));
  return { ...before, ...all(other.length > 0 ? other : FACTS, next.version) };
}

export interface Knower { row: string; phone: string; answer: 'yes' | 'no' | null; invited: boolean; invite: number; thanks: number; by: ToldBy }

/** Whether it went out, or may have: that one is listed for a person to look at, and is not sent again. */
const isOut = ({ leftAt, code }: TextState): boolean => leftAt !== null || code === 'OUTCOME_UNKNOWN';

/**
 * `waits`: a text that tells them is on its way. `not`: none is. `had`: none is
 * either, but the text about this very change went to them, or will, and its
 * words don't name all that changed. They get no second one.
 */
export type Behind = 'waits' | 'not' | 'had';

/**
 * Those of `rows` who know of the event and not of a change to it, or with
 * `off` not that it is cancelled. `next` is the event as it is, or as it is
 * about to be saved over `was`: then only what asks or thanks them waits, since
 * that is written again. A text to another phone than they have now told them
 * nothing of a change, but they know of the event, unless they are still to be
 * invited there: that never comes once it is cancelled. The answer to a no
 * never tells of a change. A reminder does from its time on: until then, which
 * can be weeks, it is no news on its way.
 */
export async function whoIsBehind<R extends Knower>(kit: Kit, mode: Mode, rows: readonly R[], was: Event, next: Event, off: boolean): Promise<Map<R, Behind>> {
  const { version } = next;
  const [changes, saved, now] = [Object.entries(changedIn(was, next)) as [Fact, number][], version === was.version, kit.now()];
  const notesOf = ({ row, by }: R): [string, { of: number; names: Fact[] }][] => [
    // Which words these had is not known, only that they are not to be sent twice.
    ...(by.before === undefined ? [] : [...keysAnew('changed', row, version), ...keysAnew('cancelled', row, 0)].map((key): [string, { of: number; names: Fact[] }] => [key, { of: version, names: [] }])),
    ...Object.entries(by).flatMap(([key, told]): [string, { of: number; names: Fact[] }][] => (key.includes(':') ? [[key, typeof told === 'number' ? { of: told, names: [] } : told]] : [])),
  ];
  const texts = await kit.texts.getMany(rows.flatMap((row) => notesOf(row).map(([key]) => key)), { mode });
  const behind = new Map<R, Behind>();
  for (const row of rows) {
    const theirs = notesOf(row).flatMap(([key, told]) => {
      const text = texts.get(key);
      const waits = text && ['waiting', 'scheduled'].includes(text.state) && !(key.startsWith('reminder:') && text.sendAt && text.sendAt > now);
      return text ? [{ key, ...told, out: isOut(text), waits, here: (text.phone ?? row.phone) === row.phone }] : [];
    });
    const [answered, link] = [row.answer !== null, typeof row.by.link === 'number' ? row.by.link : 0];
    const knewBefore = (change: number) => row.by.before !== undefined || (answered && Number(row.by.answer ?? 0) < change)
      || theirs.some(({ of, out, here }) => out && of < change && (here || row.invited || answered || off));
    const by = (tell: typeof theirs, waiting = tell): Behind | null => (tell.some(({ out }) => out) ? null : waiting.some(({ waits }) => waits) ? 'waits' : 'not');
    const here = theirs.filter((text) => text.here);
    if (off) {
      const is = knewBefore(Infinity) ? by(here.filter(({ key }) => key.startsWith('cancelled:'))) : null;
      if (is) behind.set(row, is);
      continue;
    }
    const again: string[] = answered ? [keyOf('thanks', row.row, row.thanks)] : (['invitation', 'again', 'confirm'] as const).map((message) => keyOf(message, row.row, row.invite));
    const each = changes.filter(([, change]) => link < change && knewBefore(change)).map(([fact, change]) => {
      const names = here.filter((text) => text.names.includes(fact) && !text.key.startsWith('sorry:'));
      const tell = names.filter(({ of }) => of >= change);
      return by(tell, saved ? tell : names.filter(({ key }) => again.includes(key)));
    });
    const had = here.some(({ key, of, out, waits }) => key.startsWith('changed:') && of === version && (out || waits));
    if (each.includes('not')) behind.set(row, had ? 'had' : 'not');
    else if (each.includes('waits')) behind.set(row, 'waits');
  }
  return behind;
}
