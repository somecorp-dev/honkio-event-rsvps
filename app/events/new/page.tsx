import { randomUUID } from 'node:crypto';
import { COPY } from '../../../lib/copy';
import { lastZone } from '../../../lib/events';
import { kit } from '../../../lib/kit';
import { teamPage, type Search } from '../../parts';
import { EventForm } from '../form';

export default function Page({ searchParams }: { searchParams: Search }) {
  return teamPage('/events/new', searchParams, async ({ lang, mayChange, refused }) => {
    const say = COPY[lang];
    if (!mayChange) return <><h1>{say.newTitle}</h1><p className="kit-lead">{say.lookOnlyForm}</p></>;
    return (
      <>
        <h1>{say.newTitle}</h1>
        <p className="kit-lead">{say.newLead}</p>
        {/* The id is the same however often the button is pressed, so that it makes one event. */}
        <EventForm lang={lang} action="/team/events/new" fields={{ form: randomUUID() }} saved={{ time_zone: await lastZone(kit), max_party: '1', remind_days: '1', remind_time: '10:00' }} refused={refused('new')} back="/" />
      </>
    );
  });
}
