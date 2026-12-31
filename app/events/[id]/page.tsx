import { randomUUID } from 'node:crypto';
import type { Lang } from '@honkio/app-kit';
import { COPY, count } from '../../../lib/copy';
import { CHANGE } from '../../../lib/copy-change';
import { getEvent, type Event } from '../../../lib/events';
import { headcount } from '../../../lib/guests';
import { kit } from '../../../lib/kit';
import { CallOff, ReminderDays, Untold } from './news';
import { canAsk, SendLinks } from './send/links';
import { Link, Nothing, teamPage, whenOf, type Search } from '../../parts';
import { Counts } from './guests/parts';
import { PublicSignup } from './signup';

/** One event: what it is, and what can be done with it. */
export default async function Page({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Search }) {
  const { id } = await params;
  return teamPage(`/events/${id}`, searchParams, async ({ lang, mayChange, refused }) => {
    const [say, event] = [COPY[lang], await getEvent(kit, id)];
    if (!event) return <Nothing lang={lang} />;
    // The next step once there are guests: everything else on the page is quieter.
    const asks = mayChange && canAsk(event);
    const facts: [string, string | number][] = [
      [say.start, whenOf(event, lang)], [say.place, event.place], [say.mostPeople, event.maxParty],
    ];
    return (
      <>
        <p style={{ marginBottom: '0.5rem' }}><Link to="/">{say.toEvents}</Link></p>
        <h1><bdi>{event.title}</bdi></h1>
        {event.cancelledAt && <p className="kit-notice kit-notice-bad">{CHANGE[lang].off}</p>}
        {!mayChange && <p className="kit-help">{say.lookOnly}</p>}
        <section aria-labelledby="guests">
          <h2 id="guests">{say.guests}</h2>
          {event.guests > 0 ? <Counts lang={lang} of={await headcount(kit, event.id)} /> : <p>{mayChange ? say.noGuestsBody : say.noGuestsLook}</p>}
          <p className="kit-actions">
            {event.guests > 0 && <a className={asks ? 'kit-button kit-button-quiet' : 'kit-button'} href={`/events/${event.id}/guests`}>{say.seeGuests}</a>}
            {mayChange && !event.cancelledAt && <a className={event.guests > 0 ? 'kit-button kit-button-quiet' : 'kit-button'} href={`/events/${event.id}/guests/import`}>{say.addGuests}</a>}
          </p>
        </section>
        <Untold lang={lang} event={event} mayChange={mayChange} />
        {asks && <SendLinks lang={lang} event={event} />}
        <section>
          <dl className="kit-facts">
            {facts.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
            <div>
              <dt>{say.reminder}</dt>
              <dd><ReminderDays lang={lang} event={event} mayChange={mayChange} /></dd>
            </div>
            {event.description && <div><dt>{say.description}</dt><dd style={{ whiteSpace: 'pre-line' }}>{event.description}</dd></div>}
          </dl>
          {mayChange && !event.cancelledAt && <p className="kit-actions"><a className="kit-button kit-button-quiet" href={`/events/${event.id}/edit`}>{say.edit}</a></p>}
        </section>
        <PublicSignup lang={lang} event={event} mayChange={mayChange} refused={refused('signup')} />
        {mayChange && <Copy lang={lang} event={event} />}
        {mayChange && !event.cancelledAt && event.startsAt > kit.now() && <CallOff lang={lang} event={event} />}
        {mayChange && (
          <section aria-labelledby="delete">
            <h2 id="delete">{say.delete}</h2>
            <p className="kit-help">{say.deleteHelp}</p>
            <p className="kit-actions"><a className="kit-button kit-button-quiet" href={`/events/${event.id}/delete`}>{say.delete}</a></p>
          </section>
        )}
      </>
    );
  });
}

function Copy({ lang, event }: { lang: Lang; event: Event }) {
  const say = COPY[lang];
  return (
    <section aria-labelledby="copy">
      <h2 id="copy">{say.copy}</h2>
      <p className="kit-help">{say.copyHelp}</p>
      <form method="post" action="/team/events/copy" className="kit-form">
        <input type="hidden" name="event" value={event.id} />
        <input type="hidden" name="form" value={randomUUID()} />
        {event.listed > 0 && (
          <div>
            <label className="kit-check"><input type="checkbox" name="guests" value="yes" aria-describedby="guests-help" /> {count(lang, 'copyGuests', event.listed)}</label>
            <p className="kit-help" id="guests-help">{say.copyGuestsHelp}</p>
          </div>
        )}
        <div className="kit-actions" style={{ marginTop: 0 }}><button className="kit-button kit-button-quiet">{say.copyButton}</button></div>
      </form>
    </section>
  );
}
