import { COPY } from '../../../../lib/copy';
import { CHANGE } from '../../../../lib/copy-change';
import { fieldsOf, getEvent } from '../../../../lib/events';
import { kit } from '../../../../lib/kit';
import { Nothing, teamPage, type Search } from '../../../parts';
import { EventForm } from '../../form';

export default async function Page({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Search }) {
  const { id } = await params;
  return teamPage(`/events/${id}/edit`, searchParams, async ({ lang, mayChange, refused }) => {
    const [say, event] = [COPY[lang], await getEvent(kit, id)];
    if (!event) return <Nothing lang={lang} />;
    if (!mayChange) return <><h1>{say.edit}</h1><p className="kit-lead">{say.lookOnlyForm}</p></>;
    if (event.cancelledAt) return <><h1>{say.edit}</h1><p className="kit-lead">{CHANGE[lang].offEdit}</p><p className="kit-actions"><a className="kit-button" href={`/events/${event.id}`}>{CHANGE[lang].toEvent}</a></p></>;
    const [saved, again] = [fieldsOf(event), refused(`edit:${event.id}`)];
    return (
      <>
        <h1>{say.edit}</h1>
        {/* `opened` is what this form began from. A refused one keeps it, however often: what someone else has changed since is still to be told. */}
        <EventForm lang={lang} action="/team/events/edit" fields={{ event: event.id, opened: again?.typed?.opened ?? JSON.stringify(saved) }} saved={saved} refused={again} back={`/events/${event.id}`} />
      </>
    );
  });
}
