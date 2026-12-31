import type { ReactNode } from 'react';
import { planTell } from '../../../../lib/changes';
import { COPY } from '../../../../lib/copy';
import { CHANGE } from '../../../../lib/copy-change';
import { getEvent } from '../../../../lib/events';
import { kit } from '../../../../lib/kit';
import { Link, Nothing, teamPage, whenOf, type Search } from '../../../parts';
import { About, Choice } from '../news';

/** The second step: what cancelling does, and who is told at what price. Once it is cancelled, it tells those who were not. */
export default async function Page({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Search }) {
  const { id } = await params;
  return teamPage(`/events/${id}/cancel`, searchParams, async ({ lang, mayChange, refused }) => {
    const [say, event] = [CHANGE[lang], await getEvent(kit, id)];
    if (!event) return <Nothing lang={lang} />;
    const off = event.cancelledAt !== null;
    const page = (rest: ReactNode) => (
      <>
        <p style={{ marginBottom: '0.5rem' }}><Link to={`/events/${id}`}>{say.toEvent}</Link></p>
        <h1>{off ? say.callOffLaterTitle : say.callOffTitle}</h1>
        <p className="kit-lead"><strong><bdi>{event.title}</bdi></strong>, {whenOf(event, lang)}</p>
        {rest}
      </>
    );
    if (!mayChange) return page(<p className="kit-help" style={{ marginTop: '1rem' }}>{COPY[lang].lookOnlyForm}</p>);
    if (event.startsAt <= kit.now()) return page(<p className="kit-notice" style={{ marginTop: '1rem' }}>{off ? say.over : say.callOffStarted}</p>);
    const plan = await planTell(kit, event, 'cancelled');
    const some = plan.coming.count > 0;
    return page(
      <>
        <section>
          {!off && <p id="what">{say.callOffWhat}</p>}
          {!some && <p>{off ? say.nobodyLeft : say.callOffNobody}</p>}
          {(some || !off) && (
            <form method="post" action="/team/events/cancel" className="kit-form" style={{ marginTop: '1.25rem' }}>
              <input type="hidden" name="event" value={id} />
              {some ? <Choice lang={lang} event={event} plan={plan} groups={['coming']} nobody={!off} chosen={refused('cancel')?.typed?.tell} /> : <input type="hidden" name="tell" value="nobody" />}
              <div className="kit-actions" style={{ marginTop: 0 }}>
                <button className="kit-button" aria-describedby={off ? undefined : 'what'}>{off ? say.send : say.callOffButton}</button>
                {!off && <a className="kit-button kit-button-quiet" href={`/events/${id}`}>{say.callOffKeep}</a>}
              </div>
            </form>
          )}
        </section>
        <About lang={lang} event={event} plan={plan} among="coming" />
      </>,
    );
  });
}
