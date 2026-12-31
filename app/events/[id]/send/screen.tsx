import { dayAndTime, type L10n, type Lang, limitOf, minutesFor, type Said } from '@honkio/app-kit';
import { KitField } from '@honkio/app-kit/ui';
import type { ReactNode } from 'react';
import { COPY, fill } from '../../../../lib/copy';
import { money, numeral, saysHowMany, SEND, sendCount, suggested } from '../../../../lib/copy-send';
import { getEvent, type Event } from '../../../../lib/events';
import { planInvites, shareOf, type Asking, type LeftOut, type Plan } from '../../../../lib/invite';
import { readyToRemind } from '../../../../lib/reminders';
import { dearer, type Dearer } from '../../../../lib/waiting';
import { kit } from '../../../../lib/kit';
import { Link, Nothing, teamPage, whenOf, type Search } from '../../../parts';
import { Waiting } from '../news';

/** So many days are named, and the rest counted. */
const DAYS_NAMED = 7;
const GUESTS_NAMED = 10;

/** Everything a send does, in words, and then its one button. */
export const sendPage = (id: string, message: Asking, search: Search): Promise<ReactNode> => teamPage(`/events/${id}/${message === 'again' ? 'again' : 'send'}`, search, async ({ lang, mayChange, refused }) => {
  const [say, event] = [SEND[lang], await getEvent(kit, id)];
  if (!event) return <Nothing lang={lang} />;
  const top = (
    <>
      <p style={{ marginBottom: '0.5rem' }}><Link to={`/events/${event.id}`}>{say.toEvent}</Link></p>
      <h1>{message === 'again' ? say.againTitle : say.invitationTitle}</h1>
      <p className="kit-lead"><strong><bdi>{event.title}</bdi></strong>, {whenOf(event, lang)}</p>
    </>
  );
  const only = (sentence: string) => <>{top}<p className="kit-notice" style={{ marginTop: '1rem' }}>{sentence}</p></>;
  if (!mayChange) return <>{top}<p className="kit-help" style={{ marginTop: '1rem' }}>{COPY[lang].lookOnlyForm}</p></>;
  if (event.cancelledAt) return only(say.off);
  if (event.startsAt <= kit.now()) return only(say.over);

  const [plan, connection, used] = [await planInvites(kit, event, message), await kit.connection.get(), (await kit.wording.get('invitation')).text];
  // To keep the letters again can cost more, also for what waits.
  const back = event.plainLetters && plan.sample ? { ...event, plainLetters: false } : null;
  const waiting = back && await dearer(kit, back, await readyToRemind(kit, id, { as: back }), true);
  const current: L10n = { en: event.invitation?.en || used.en, fr: event.invitation?.fr || used.fr };
  return (
    <>
      {top}
      {message === 'again' && <p className="kit-help" style={{ marginTop: '0.5rem' }}>{say.againLead}</p>}
      <What lang={lang} event={event} message={message} plan={plan} limit={connection && limitOf(connection)} test={plan.shown.mode === 'TEST'} />
      {plan.sample && <Text lang={lang} event={event} message={message} plan={plan} sample={plan.sample} waiting={waiting} />}
      {message === 'invitation' && event.maxParty > 1 && !(saysHowMany(current.en) && saysHowMany(current.fr)) && <Suggestion lang={lang} event={event} />}
      {message === 'invitation' && <Wording lang={lang} event={event} current={current} refused={refused('wording')} />}
    </>
  );
});

function What({ lang, event, message, plan, limit, test }: { lang: Lang; event: Event; message: Asking; plan: Plan; limit: number | null; test: boolean }) {
  const say = SEND[lang];
  const { cost, count, rest } = plan;
  const dayOf = (at: Date) => dayAndTime(at, event.timeZone, lang).day;
  const today = plan.days[0] && plan.days[0].at <= kit.now() ? plan.days[0] : null;
  const later = plan.days.slice(today ? 1 : 0);
  const named = later.length > DAYS_NAMED + 1 ? later.slice(0, DAYS_NAMED) : later;
  const minutes = minutesFor(today?.parts ?? 0);
  const time = minutes < 90 ? sendCount(lang, 'minutes', minutes) : sendCount(lang, 'hours', Math.round(minutes / 60));
  const what = new Intl.ListFormat(`${lang}-CA`).format(rest.counts.map((one) => say[`rest_${one}`]));
  const left = Object.entries({ ...plan.leftOut, tooLate: plan.tooLate }).filter(([, n]) => n > 0) as [keyof LeftOut | 'tooLate', number][];
  const facts: [string, ReactNode][] = count === 0 ? [] : [
    [say.who, <p key="who">{sendCount(lang, `${message}Who`, count)}</p>],
    [say.when, (
      <>
        <p>{today ? sendCount(lang, 'today', today.count, { time }) : say.nowhere}</p>
        {later.length > 0 && (
          <ul>
            {named.map(({ at, count: n }) => <li key={at.getTime()}>{sendCount(lang, 'day', n, { day: dayOf(at) })}</li>)}
            {named.length < later.length && <li>{sendCount(lang, 'andDays', later.length - named.length, { day: dayOf(later.at(-1)!.at) })}</li>}
          </ul>
        )}
        {later.length > 0 && limit !== null && <p className="kit-help">{fill(say.share, { limit: numeral(lang, limit), share: numeral(lang, shareOf(limit)) })}</p>}
        {plan.crowded && <p className="kit-help">{say.crowded}</p>}
      </>
    )],
    [say.price, (
      <>
        <p>{cost.cents === null ? fill(say.unpriced, { parts: sendCount(lang, 'parts', cost.parts) }) : <strong>{fill(say.priced, { money: money(lang, cost.cents), parts: sendCount(lang, 'parts', cost.parts) })}</strong>}</p>
        <p className="kit-help">{cost.cents === 0 ? say.free : test ? say.inTest : say.partsHelp}</p>
      </>
    )],
    ...(rest.guests > 0 && rest.cents !== 0 ? [[say.after, <p key="after">{rest.cents === null ? fill(say.restUnpriced, { what }) : fill(say.rest, { money: money(lang, rest.cents), what })}</p>] as [string, ReactNode]] : []),
  ];
  return (
    <section aria-labelledby="what">
      <h2 id="what">{say.what}</h2>
      {count === 0 && <p>{say[`nobody_${message}`]}</p>}
      <dl className="kit-facts">
        {facts.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
        {left.length > 0 && <div><dt>{say.leftOut}</dt><dd><ul>{left.map(([why, n]) => <li key={why}>{sendCount(lang, `left_${why}`, n)}{why === 'lapsed' && <Lapsed lang={lang} event={event} guests={plan.lapsed} />}</li>)}</ul></dd></div>}
      </dl>
      {count > 0 && (
        <form method="post" action="/team/events/send" className="kit-actions">
          <Hidden event={event} message={message} />
          {/* It holds for what this page says and nothing else. */}
          {Object.entries(plan.shown).map(([name, value]) => <input key={name} type="hidden" name={name} value={value ?? ''} />)}
          <button className="kit-button" aria-describedby="what">{sendCount(lang, `${message}Button`, count)}</button>
        </form>
      )}
    </section>
  );
}

/** Who they are, since each needs something done, and what. */
const Lapsed = ({ lang, event, guests }: { lang: Lang; event: Event; guests: Plan['lapsed'] }) => (
  <>
    <p className="kit-help">{SEND[lang].lapsedHelp}</p>
    <ul>
      {guests.slice(0, GUESTS_NAMED).map(({ id, name }) => <li key={id}><Link to={`/events/${event.id}/guests/${id}#correct`}><bdi>{name}</bdi></Link></li>)}
      {guests.length > GUESTS_NAMED && <li>{sendCount(lang, 'lapsedMore', guests.length - GUESTS_NAMED)}</li>}
    </ul>
  </>
);

const Hidden = ({ event, message }: { event: Event; message: Asking }) => <><input type="hidden" name="event" value={event.id} /><input type="hidden" name="message" value={message} /></>;

function Text({ lang, event, message, plan: { accents, missingOptOut }, sample, waiting }: { waiting: Dearer | null; lang: Lang; event: Event; message: Asking; plan: Plan; sample: NonNullable<Plan['sample']> }) {
  const say = SEND[lang];
  const differs = sample.text !== sample.plain;
  const values = { parts: sendCount(lang, 'parts', accents.parts), money: accents.cents === null ? '' : money(lang, accents.cents) };
  // A free account is told of the parts, not of $0.00.
  const priced = Boolean(accents.cents);
  const letters = !event.plainLetters ? fill(priced ? say.accents : say.accentsUnpriced, values) : accents.parts === 0 ? say.plainNothing : fill(priced ? say.plainNow : say.plainNowUnpriced, values);
  const bubble = (label: string, text: string) => (
    <div className="kit-preview">
      <p className="kit-preview-label">{label}</p>
      <p className="kit-bubble" lang={sample.language} dir="auto">{text}</p>
    </div>
  );
  return (
    <section aria-labelledby="text">
      <h2 id="text">{say.text}</h2>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '1.25rem 2.5rem' }}>
        {differs ? <>{bubble(say.sampleWith, sample.text)}{bubble(say.samplePlain, sample.plain)}</> : bubble(say.sample, sample.text)}
      </div>
      {missingOptOut && <p className="kit-warning" style={{ marginTop: '1rem', maxWidth: '38rem' }}>{say.noOptOut}</p>}
      {message === 'again' && <p style={{ marginTop: '1rem' }}><Link to="/admin/settings">{say.settings}</Link></p>}
      {(accents.parts > 0 || event.plainLetters) && (
        <form method="post" action="/team/events/letters" style={{ marginTop: '1rem' }}>
          <Hidden event={event} message={message} />
          <input type="hidden" name="plain" value={event.plainLetters ? 'no' : 'yes'} />
          <p id="letters">{letters}</p>
          <p className="kit-help">{say.lettersHelp}</p>
          <Waiting lang={lang} waiting={waiting} />
          <div className="kit-actions"><button className="kit-button kit-button-quiet" aria-describedby="letters">{event.plainLetters ? say.toAccents : say.toPlain}</button></div>
        </form>
      )}
    </section>
  );
}

const Suggestion = ({ lang, event }: { lang: Lang; event: Event }) => {
  const [say, wording] = [SEND[lang], suggested(event.maxParty)];
  return (
    <section aria-labelledby="suggestion">
      <h2 id="suggestion">{say.suggestion}</h2>
      <p className="kit-help" id="suggestion-help">{fill(say.suggestionHelp, { n: event.maxParty })}</p>
      <div className="kit-said" style={{ marginTop: '1rem' }}>{(['en', 'fr'] as const).map((of) => <p key={of} className="kit-bubble" lang={of}>{wording[of]}</p>)}</div>
      <form method="post" action="/team/events/wording" className="kit-actions">
        <Hidden event={event} message="invitation" />
        <input type="hidden" name="en" value={wording.en} />
        <input type="hidden" name="fr" value={wording.fr} />
        <button className="kit-button kit-button-quiet" aria-describedby={event.invitation ? 'suggestion-help replaces' : 'suggestion-help'}>{say.useSuggestion}</button>
        {event.invitation && <span className="kit-help" id="replaces">{say.replaces}</span>}
      </form>
    </section>
  );
};

function Wording({ lang, event, current, refused }: { lang: Lang; event: Event; current: L10n; refused: Said | null }) {
  const say = SEND[lang];
  const field = (of: Lang, label: string) => (
    <KitField id={of} label={label}>
      <textarea id={of} name={of} lang={of} rows={5} defaultValue={refused?.typed?.[of] ?? current[of]} aria-invalid={refused?.field === of || undefined} aria-describedby={refused?.field === of ? 'said wording-help' : 'wording-help'} />
    </KitField>
  );
  return (
    <section aria-labelledby="wording">
      <h2 id="wording">{say.wording}</h2>
      <p className="kit-help" id="wording-help">{say.wordingHelp}</p>
      <form method="post" action="/team/events/wording" className="kit-form">
        <Hidden event={event} message="invitation" />
        {field('en', say.inEnglish)}
        {field('fr', say.inFrench)}
        <div className="kit-actions" style={{ marginTop: 0 }}><button className="kit-button kit-button-quiet">{say.saveWording}</button></div>
      </form>
    </section>
  );
}
