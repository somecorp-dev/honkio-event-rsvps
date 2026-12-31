import type { Lang } from '@honkio/app-kit';
import { COPY, count } from '../lib/copy';
import { CHANGE } from '../lib/copy-change';
import { listEvents, type Event } from '../lib/events';
import { kit } from '../lib/kit';
import { Link, teamPage, whenOf, type Search } from './parts';

const YEAR = 365 * 24 * 60 * 60_000;

/** Every event, those to come first. */
export default function Page({ searchParams }: { searchParams: Search }) {
  return teamPage('/', searchParams, async ({ lang, mayChange }) => {
    const [say, events, now] = [COPY[lang], await listEvents(kit), kit.now()];
    const [toCome, started] = [events.filter(({ startsAt }) => startsAt > now), events.filter(({ startsAt }) => startsAt <= now)];
    const create = mayChange && <p className="kit-actions"><a className="kit-button" href="/events/new">{say.create}</a></p>;
    if (events.length === 0) {
      return (
        <>
          <h1>{mayChange ? say.noEvents : say.events}</h1>
          <p className="kit-lead">{mayChange ? say.noEventsBody : say.noEventsLook}</p>
          {create}
        </>
      );
    }
    return (
      <>
        <h1>{say.events}</h1>
        {!mayChange && <p className="kit-help">{say.lookOnly}</p>}
        {create}
        <section aria-labelledby="coming">
          <h2 id="coming">{say.comingUp}</h2>
          {toCome.length === 0 ? <p>{say.nothingComing}</p> : <List lang={lang} events={toCome} />}
        </section>
        {started.length > 0 && (
          <section aria-labelledby="started">
            <h2 id="started">{say.started}</h2>
            <List lang={lang} events={started} oldBefore={mayChange ? new Date(now.getTime() - YEAR) : undefined} />
          </section>
        )}
      </>
    );
  });
}

const List = ({ lang, events, oldBefore }: { lang: Lang; events: Event[]; oldBefore?: Date | undefined }) => (
  <ul className="kit-items">
    {events.map((event) => (
      <li key={event.id}>
        <h3><Link to={`/events/${event.id}`}><bdi>{event.title}</bdi></Link></h3>
        <div>
          {event.cancelledAt && <p><strong>{CHANGE[lang].offList}</strong></p>}
          <p>{whenOf(event, lang)}</p>
          <p className="kit-help"><bdi>{event.place}</bdi></p>
          {oldBefore && event.startsAt < oldBefore && <p className="kit-help">{COPY[lang].old}</p>}
        </div>
        <div>
          <p><strong>{count(lang, 'coming', event.coming)}</strong></p>
          <p className="kit-help">{count(lang, 'guests', event.guests)}</p>
        </div>
      </li>
    ))}
  </ul>
);
