/** Putting right what the list has about a guest, without losing their answer. */
import { isDeepStrictEqual } from 'node:util';
import { type Kit, mayText, type Mode, type TextConsent } from '@honkio/app-kit';
import { z } from 'zod';
import { changesTo, writeAnew } from './changes';
import { newCode } from './code';
import { change, getEvent, modeOf } from './events';
import { eventOf, isListed, parsed, type Guest } from './guests';
import { readyToRemind } from './reminders';
import { WAITS } from './signup';
import { answersTo, keyOf, keysAnew, ownOf } from './texts';
import { queueOf } from './turns';

/** What can be put right. */
export type Details = Pick<Guest, 'name' | 'lastName' | 'phone' | 'language' | 'consent'>;
/** Without `consent`, how they agreed stays as it is. */
export type Correction = Omit<Details, 'consent'> & { consent: TextConsent | null };

export const detailsOf = ({ name, lastName, phone, language, consent }: Details): Details => ({ name, lastName, phone, language, consent });
/** What a guest's page showed, as its form sends it back. It is only compared. Null for anything else. */
export const detailsIn = (json: string): Details | null =>
  parsed(json, z.object({ name: z.string(), lastName: z.string().nullable(), phone: z.string(), language: z.enum(['en', 'fr']), consent: z.custom<TextConsent>((value) => typeof value === 'object' && value !== null) }));

/** What of a guest is not as it was. */
export const differing = (from: Details, to: Details): (keyof Details)[] => (Object.keys(from) as (keyof Details)[]).filter((key) => !isDeepStrictEqual(from[key], to[key]));

interface Row { id: string; mode: Mode; answer: string | null; invitedAt: Date | null; invite: number; reminder: number; told: number | null; thanks: number }

type Saved = 'saved' | 'invite' | 'stopped' | 'ended' | 'signed_up';

/**
 * Every text of theirs that has not gone out is taken back when something else
 * than the last name changes: it has the old words, or goes to the old phone
 * or on the old permission. Whoever was waiting to be asked counts as not
 * invited and is in the next send, and so is someone with a new phone, which
 * was never asked. A text that did go out keeps its key, so a reply to it
 * still counts for them, but from the old phone it goes to a person (hear). Their reminder, and news of a change or that the
 * event is off, are written again at once, in the new words and to the new
 * phone (writeAnew). In the other mode that waits until the app is back there.
 *
 * Another phone gets another personal link: the old one can be in a text on a
 * phone that is not theirs, and whoever has a link can answer.
 *
 * `invite`: saved, and they are in the next send. Saved too, but in no send:
 * `stopped`, the phone wants no texts; `ended`, so has the permission;
 * `signed_up`, they are asked on the public page. Not saved: `now`, they are
 * no longer as `shown`, the page. `listed`: another guest of the event has this phone and
 * name. `consent`: another phone, and nobody said how they agreed to texts
 * there. `unconfirmed`: their sign-up is theirs to confirm first.
 */
export async function correctGuest(kit: Kit, id: string, { consent, ...to }: Correction, shown: Details): Promise<Saved | { now: Details } | 'listed' | 'consent' | 'unconfirmed' | 'gone'> {
  const event = await eventOf(kit, id);
  if (!event || !await modeOf(kit)) return 'gone';
  const [able, own] = [await readyToRemind(kit, event, { guest: id, who: { name: to.name, language: to.language } }), await ownOf(kit)];
  const { mode } = able;
  const is = await getEvent(kit, event);
  if (!is) return 'gone';
  const queue = await queueOf(kit, mode, is, is.cancelledAt ? 'cancelled' : 'changed');
  // What is known of an opt-out is about the phone the kit has. Whether the new one has any is looked up below.
  const known = (await kit.contacts.get(id))?.phone === to.phone;
  const outcome = await change(kit, event, async (tx): ReturnType<typeof correctGuest> => {
    const [row] = await tx.query<Details & { source: Guest['source']; unconfirmed: boolean; open: boolean }>(
      `select g.name, g.last_name as "lastName", g.phone, g.language, g.consent, g.source, (${WAITS}) as unconfirmed,
         (e.starts_at > $3 and e.cancelled_at is null) as open
       from rsvp_guests g join rsvp_events e on e.id = g.event_id left join rsvp_answers a on a.guest_id = g.id and a.mode = $2 where g.id = $1`, [id, mode, kit.now()]);
    if (!row) return 'gone';
    const [is, next] = [detailsOf(row), { ...to, consent: consent ?? row.consent }];
    // Pressed twice, as well.
    if (isDeepStrictEqual(is, next)) return 'saved';
    if (row.unconfirmed) return 'unconfirmed';
    if (!isDeepStrictEqual(is, shown)) return { now: is };
    const moved = next.phone !== is.phone;
    if (moved && !consent) return 'consent';
    if (await isListed(tx, mode, event, id, is, next)) return 'listed';
    await tx.query('update rsvp_guests set name = $2, last_name = $3, phone = $4, language = $5, consent = $6, code = coalesce($7, code) where id = $1',
      [id, next.name, next.lastName, next.phone, next.language, JSON.stringify(next.consent), moved ? newCode() : null]);
    if (isDeepStrictEqual({ ...is, lastName: null }, { ...next, lastName: null })) return 'saved';

    await kit.contacts.save({ id, name: next.name, phone: next.phone, language: next.language }, { tx });
    // In test and live mode: a live text can wait while the app is in test mode.
    const rows = await tx.query<Row>('select id, mode, answer, invited_at as "invitedAt", invite_no as invite, reminder_no as reminder, told_version as told, thanks from rsvp_answers where guest_id = $1', [id]);
    const back = await kit.texts.cancelMany(rows.flatMap(({ id: of, mode: its, invite, reminder, told, thanks }) => [
      ...(['invitation', 'confirm', 'again'] as const).map((message) => keyOf(message, of, invite)), keyOf('full', of, 0),
      ...(its === mode ? [] : [keyOf('reminder', of, reminder), ...changesTo(of, told ?? 0), ...keysAnew('cancelled', of, 0)]),
      ...answersTo(of, thanks),
    ]), { mode: 'both', tx });
    const taken = (key: string) => ['cancelled', 'asked'].includes(back.get(key) ?? '');
    // One HonkIO is asked back for may leave all the same. Its time stays, and it counts or not once that is known (choose in invite.ts).
    const of = (row: Row) => (['invitation', 'again'] as const).map((message) => back.get(keyOf(message, row.id, row.invite)));
    const anew = rows.filter((one) => moved || of(one).includes('cancelled'));
    // One that went out stays noted, or the app would send it again once it is back in that mode.
    const others = rows.filter((one) => one.mode !== mode);
    await tx.query('update rsvp_answers set reminder_at = null, reminder_of = null where id = any($1::uuid[]) and (reminder_at is null or id = any($2::uuid[]))',
      [others.map((one) => one.id), others.filter((one) => taken(keyOf('reminder', one.id, one.reminder))).map((one) => one.id)]);
    await tx.query('update rsvp_answers set told_version = told_version - 1 where id = any($1::uuid[])', [others.filter((one) => changesTo(one.id, one.told ?? 0).some(taken)).map((one) => one.id)]);
    await tx.query('update rsvp_answers set invited_at = null, asked_again_at = null where id = any($1::uuid[])', [anew.map((one) => one.id)]);
    const here = rows.find((one) => one.mode === mode);
    if (here) await writeAnew(kit, tx, known ? able : { ...able, optedOut: new Set() }, event, here.id, own, moved, queue);
    if (!row.open || here?.answer) return 'saved';
    if (row.source === 'signup') return 'signed_up';
    if (!here?.invitedAt || !(anew.includes(here) || of(here).includes('asked'))) return 'saved';
    return mayText(next.consent, kit.now()) ? 'invite' : 'ended';
  });
  // The kit has the new phone now, and knows whether it opted out: then HonkIO would refuse those texts. They are taken back, and the pages say why.
  if (known || !(await kit.contacts.get(id))?.optedOutAt) return outcome;
  await change(kit, event, async (tx) => {
    const [here] = await tx.query<{ id: string }>('select id from rsvp_answers where guest_id = $1 and mode = $2', [id, mode]);
    if (here) await writeAnew(kit, tx, { ...able, optedOut: new Set([id]) }, event, here.id, own, false, queue);
  });
  return outcome === 'invite' ? 'stopped' : outcome;
}
