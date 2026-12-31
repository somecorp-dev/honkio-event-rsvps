/** What an event's pages say of its reminders, of a change nobody was told of, and of a cancelled event. */
import { dayAndTime, daysBefore, type Lang } from '@honkio/app-kit';
import type { ReactNode } from 'react';
import { untold, type Group, type TellPlan } from '../../../lib/changes';
import { COPY, fill } from '../../../lib/copy';
import { CHANGE, changeCount, dearerText, priceText } from '../../../lib/copy-change';
import { money, numeral, SEND, sendCount } from '../../../lib/copy-send';
import type { Event } from '../../../lib/events';
import { kit } from '../../../lib/kit';
import { crowded, readyToRemind, remindersOf } from '../../../lib/reminders';
import { roomPrice, type Dearer } from '../../../lib/waiting';
import { Link } from '../../parts';

/** When the reminders go out, and who gets none. */
export async function ReminderDays({ lang, event, mayChange }: { lang: Lang; event: Event; mayChange: boolean }) {
  const [say, all] = [CHANGE[lang], COPY[lang]];
  const at = daysBefore(event.startsAt, event.timeZone, event.remindDays, event.remindTime);
  const plan = dayAndTime(at, event.timeZone, lang);
  if (event.cancelledAt || event.startsAt <= kit.now()) return <>{fill(all.onDay, plan)}</>;
  const { days, full, lapsed } = await remindersOf(kit, event.id);
  const fits = full > 0 && mayChange && await kit.connection.get() ? await roomPrice(kit, event, await readyToRemind(kit, event.id)) : null;
  const text = ({ at: day, count }: (typeof days)[number]) => changeCount(lang, 'remindersOn', count, dayAndTime(day, event.timeZone, lang));
  return (
    <>
      {days.length === 0 ? fill(all.onDay, plan) : days.length === 1 ? text(days[0]!) : <ul>{days.map((day) => <li key={day.at.getTime()}>{text(day)}</li>)}</ul>}
      {at <= kit.now() && <p className="kit-help">{all.reminderPassed}{mayChange && ` ${all.reminderLater}`}</p>}
      {days.some((day) => day.at < at) && <p className="kit-help">{say.early}</p>}
      {await crowded(kit, days) && <p className="kit-help">{say.crowded}</p>}
      {full > 0 && (
        <>
          <p style={{ marginTop: '0.75rem' }}>{changeCount(lang, 'full', full)}</p>
          {fits && <p id="fits" style={{ marginTop: '0.5rem' }}>{fill(say.fitPrice, { now: priceText(lang, fits) })}</p>}
          {mayChange && (
            <form method="post" action="/team/events/remind" className="kit-actions" style={{ marginTop: '0.5rem' }}>
              <input type="hidden" name="event" value={event.id} />
              <button className="kit-button kit-button-quiet" aria-describedby={fits ? 'fits' : undefined}>{say.fit}</button>
            </form>
          )}
        </>
      )}
      {lapsed > 0 && <p style={{ marginTop: '0.75rem' }}>{changeCount(lang, 'lapsed', lapsed)}</p>}
    </>
  );
}

/** Up to so many names stand on the page by themselves. */
const NAMED = 10;

/** Who knows something that is no longer so, by name: those whose text still waits, and those whom none will tell, with the way to do it. Nothing when everyone knows. */
export async function Untold({ lang, event, mayChange }: { lang: Lang; event: Event; mayChange: boolean }) {
  if (event.startsAt <= kit.now()) return null;
  const { waiting = [], not = [] } = Object.groupBy(await untold(kit, event), ({ is }) => (is === 'waits' ? 'waiting' : 'not'));
  const n = not.length;
  if (n + waiting.length === 0) return null;
  const say = CHANGE[lang];
  const named = (who: typeof not) => {
    const names = <ul>{who.map(({ id, name }) => <li key={id}><Link to={`/events/${event.id}/guests/${id}`}><bdi>{name}</bdi></Link></li>)}</ul>;
    return who.length > NAMED ? <details><summary>{say.whoWaits}</summary>{names}</details> : names;
  };
  return (
    <section aria-labelledby="untold">
      <h2 id="untold">{say.untold}</h2>
      {waiting.length > 0 && (
        <>
          <p>{changeCount(lang, event.cancelledAt ? 'waitCancelled' : 'waitChanged', waiting.length, dayAndTime(event.startsAt, event.timeZone, lang))}</p>
          {named(waiting)}
        </>
      )}
      {n > 0 && <p>{changeCount(lang, event.cancelledAt ? 'untoldCancelled' : 'untoldChanged', n)}</p>}
      {n > 0 && named(not)}
      {mayChange && not.some(({ is }) => is === 'not') && <p className="kit-actions"><a className="kit-button kit-button-quiet" href={`/events/${event.id}/${event.cancelledAt ? 'cancel' : 'tell'}`}>{say.toTell}</a></p>}
    </section>
  );
}

export const CallOff = ({ lang, event }: { lang: Lang; event: Event }) => (
  <section aria-labelledby="call-off">
    <h2 id="call-off">{CHANGE[lang].callOff}</h2>
    <p className="kit-help">{CHANGE[lang].callOffHelp}</p>
    <p className="kit-actions"><a className="kit-button kit-button-quiet" href={`/events/${event.id}/cancel`}>{CHANGE[lang].callOff}</a></p>
  </section>
);

/** What the texts that wait will cost, when that is more than now. The form's button holds for it (changing.ts). */
export const Waiting = ({ lang, waiting }: { lang: Lang; waiting: Dearer | null }) => waiting && (
  <div>
    <p><strong>{dearerText(lang, waiting)}</strong></p>
    <input type="hidden" name="waiting" value={JSON.stringify({ parts: waiting.parts, cents: waiting.cents })} />
  </div>
);

type Who = 'coming' | 'all';
/** What each choice comes to goes with the form, so that its button holds for what the page says (changing.ts). */
const Shows = ({ plan, groups }: { plan: TellPlan; groups: readonly Who[] }) => <>{groups.map((who) => <input key={who} type="hidden" name={who} value={JSON.stringify(plan[who].shown)} />)}</>;

function Costs({ lang, event, group: { cost, waits, last }, limit }: { lang: Lang; event: Event; group: Group; limit: number | null }) {
  const [say, send] = [CHANGE[lang], SEND[lang]];
  const parts = sendCount(lang, 'parts', cost.parts);
  const time = cost.minutes < 90 ? changeCount(lang, 'minutes', cost.minutes) : changeCount(lang, 'hours', Math.round(cost.minutes / 60));
  const wait = waits > 0 && last && changeCount(lang, 'toWait', waits, { limit: numeral(lang, limit!), ...dayAndTime(last, event.timeZone, lang) });
  return <>{cost.cents === null ? fill(send.unpriced, { parts }) : fill(wait ? say.costsOnly : say.costs, { money: money(lang, cost.cents), parts, time })}{wait && ` ${wait}`}</>;
}

/** Who gets a text, each with its price. `nobody` is there, and chosen, while something else is saved with it. */
export function Choice({ lang, event, plan, groups, nobody, chosen }: { lang: Lang; event: Event; plan: TellPlan; groups: readonly Who[]; nobody: boolean; chosen: string | undefined }) {
  const say = CHANGE[lang];
  const values = [...(nobody ? ['nobody'] : []), ...groups];
  const first = chosen && values.includes(chosen) ? chosen : values[0];
  const radio = (value: string, label: ReactNode, help?: ReactNode) => (
    <div key={value} className="kit-choice">
      <label className="kit-check"><input type="radio" name="tell" value={value} required defaultChecked={value === first} aria-describedby={help ? `${value}-cost` : undefined} /> <span>{label}</span></label>
      {help && <p className="kit-help" id={`${value}-cost`} style={{ margin: '0 0 0.75rem 2.25rem' }}>{help}</p>}
    </div>
  );
  const { cost, shown } = plan[groups.at(-1)!];
  return (
    <fieldset className="kit-question">
      <legend>{say.who}</legend>
      {nobody && radio('nobody', say.nobody)}
      {groups.map((who) => radio(who, changeCount(lang, who, plan[who].count), <Costs lang={lang} event={event} group={plan[who]} limit={plan.limit} />))}
      <p className="kit-help">{cost.cents === 0 ? SEND[lang].free : shown.mode === 'TEST' ? SEND[lang].inTest : SEND[lang].partsHelp}</p>
      <Shows plan={plan} groups={groups} />
    </fieldset>
  );
}

/** One text as it goes out, and who of `among` can't get it. */
export function About({ lang, event, plan, among }: { lang: Lang; event: Event; plan: TellPlan; among: Who }) {
  const [say, { sample }, { late, lapsed }] = [CHANGE[lang], plan, plan[among]];
  const left = { ...plan.left, lapsed };
  const out = (['optedOut', 'lapsed', 'unconfirmed'] as const).filter((why) => left[why] > 0);
  return (
    <>
      {sample && (
        <section aria-labelledby="text">
          <h2 id="text">{SEND[lang].text}</h2>
          <div className="kit-preview"><p className="kit-preview-label">{say.sample}</p><p className="kit-bubble" lang={sample.language} dir="auto">{sample.text}</p></div>
          <p style={{ marginTop: '1rem' }}><Link to="/admin/settings">{say.wording}</Link></p>
        </section>
      )}
      {out.length + late.length > 0 && (
        <section aria-labelledby="left">
          <h2 id="left">{say.left}</h2>
          <ul>
            {late.length > 0 && (
              <li>
                {changeCount(lang, 'left_late', late.length)}
                <ul>{late.map(({ id, name }) => <li key={id}><Link to={`/events/${event.id}/guests/${id}`}><bdi>{name}</bdi></Link></li>)}</ul>
              </li>
            )}
            {out.map((why) => <li key={why}>{changeCount(lang, `left_${why}`, left[why])}</li>)}
          </ul>
        </section>
      )}
    </>
  );
}
