import { randomUUID } from 'node:crypto';
import { KitField } from '@honkio/app-kit/ui';
import { COPY } from '../../../../../lib/copy';
import { LONGEST_NAME } from '@honkio/app-kit';
import { getEvent } from '../../../../../lib/events';
import { kit } from '../../../../../lib/kit';
import { Link, Nothing, teamPage, type Search } from '../../../../parts';
import { about, Consent, Languages } from '../parts';

/** One guest, by hand. */
export default async function Page({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Search }) {
  const { id } = await params;
  return teamPage(`/events/${id}/guests/add`, searchParams, async ({ lang, mayChange, refused }) => {
    const [say, event, again] = [COPY[lang], await getEvent(kit, id), refused(`add:${id}`)];
    if (!event) return <Nothing lang={lang} />;
    if (!mayChange) return <><h1>{say.addOneTitle}</h1><p className="kit-lead">{say.lookOnlyGuests}</p></>;
    const typed = again?.typed;
    return (
      <>
        <p style={{ marginBottom: '0.5rem' }}><Link to={`/events/${id}/guests`}>{say.toGuests}</Link></p>
        <h1>{say.addOneTitle}</h1>
        <p className="kit-lead"><bdi>{event.title}</bdi></p>
        <p className="kit-help" style={{ marginTop: '0.5rem' }}><Link to={`/events/${id}/guests/import`}>{say.several}</Link></p>
        <section>
          <form method="post" action="/team/guests/add" className="kit-form">
            <input type="hidden" name="event" value={id} />
            <input type="hidden" name="form" value={typed?.form ?? randomUUID()} />
            <KitField id="name" label={say.firstName} help={say.firstNameHelp}><input {...about(again, 'name')} type="text" required maxLength={LONGEST_NAME} autoComplete="off" defaultValue={typed?.name} /></KitField>
            <KitField id="last_name" label={say.lastName} help={say.lastNameHelp}><input {...about(again, 'last_name')} type="text" maxLength={LONGEST_NAME} autoComplete="off" defaultValue={typed?.last_name} /></KitField>
            <KitField id="phone" label={say.phone} help={say.phoneHelp}><input {...about(again, 'phone')} type="tel" required maxLength={40} autoComplete="off" defaultValue={typed?.phone} /></KitField>
            <KitField id="language" label={say.language} help={say.languageHelp}><select {...about(again, 'language')} defaultValue={typed?.language ?? lang}><Languages lang={lang} /></select></KitField>
            <Consent lang={lang} one refused={again} />
            <div className="kit-actions" style={{ marginTop: 0 }}>
              <button className="kit-button">{say.addOneButton}</button>
              <a className="kit-button kit-button-quiet" href={`/events/${id}/guests`}>{say.cancel}</a>
            </div>
          </form>
        </section>
      </>
    );
  });
}
