import { COPY, count } from '../../../../lib/copy';
import { countAll, getEvent } from '../../../../lib/events';
import { kit } from '../../../../lib/kit';
import { Nothing, teamPage, whenOf, type Search } from '../../../parts';

/** The second step: it says what goes, and its button holds for that number of guests only. */
export default async function Page({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Search }) {
  const { id } = await params;
  return teamPage(`/events/${id}/delete`, searchParams, async ({ lang, mayChange }) => {
    const [say, event] = [COPY[lang], await getEvent(kit, id)];
    if (!event) return <Nothing lang={lang} />;
    if (!mayChange) return <><h1>{say.deleteTitle}</h1><p className="kit-lead">{say.lookOnlyForm}</p></>;
    const guests = await countAll(kit, event.id);
    return (
      <>
        <h1>{say.deleteTitle}</h1>
        <p className="kit-lead"><strong><bdi>{event.title}</bdi></strong>, {whenOf(event, lang)}</p>
        <section>
          <p id="what">{guests > 0 ? count(lang, 'deletes', guests) : say.deletes_none}</p>
          <p className="kit-help">{say.deleteTexts}</p>
          <form method="post" action="/team/events/delete" className="kit-actions">
            <input type="hidden" name="event" value={event.id} />
            <input type="hidden" name="guests" value={guests} />
            <button className="kit-button" aria-describedby="what">{guests > 0 ? count(lang, 'deleteButton', guests) : say.deleteButton_none}</button>
            <a className="kit-button kit-button-quiet" href={`/events/${event.id}`}>{say.keep}</a>
          </form>
        </section>
      </>
    );
  });
}
