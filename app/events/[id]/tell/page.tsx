import { Fragment, type ReactNode } from 'react';
import type { Lang } from '@honkio/app-kit';
import { planTell, tellsOther } from '../../../../lib/changes';
import { COPY } from '../../../../lib/copy';
import { CHANGE } from '../../../../lib/copy-change';
import { EVENT_FIELDS, EventInput, fieldsOf, getEvent, type Event } from '../../../../lib/events';
import { kit } from '../../../../lib/kit';
import { CHECK, Link, Nothing, Notice, teamPage, whenOf, type Search } from '../../../parts';
import { About, Choice, Waiting } from '../news';

/** Asks who is told of a change before it is saved, and tells those who were not told of one that was. */
export default async function Page({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Search & Promise<{ save?: string }> }) {
  const [{ id }, { save }] = await Promise.all([params, searchParams]);
  return teamPage(`/events/${id}/tell`, searchParams, async ({ lang, mayChange, refused }) => {
    const [say, event] = [CHANGE[lang], await getEvent(kit, id)];
    if (!event) return <Nothing lang={lang} />;
    const typed = refused(CHECK);
    // Only the form this address is about: without it, the page is about what was saved before.
    const input = typed?.typed && save && typed.typed.event === id && typed.typed.save === save ? EventInput.safeParse(typed.typed).data : undefined;
    const page = (title: string, rest: ReactNode, back = true) => (
      <>
        {back && <p style={{ marginBottom: '0.5rem' }}><Link to={`/events/${id}`}>{say.toEvent}</Link></p>}
        <h1>{title}</h1>
        <p className="kit-lead"><strong><bdi>{event.title}</bdi></strong>, {whenOf(event, lang)}</p>
        {rest}
      </>
    );
    const only = (sentence: string) => page(say.tellLaterTitle, <p className="kit-notice" style={{ marginTop: '1rem' }}>{sentence}</p>);
    if (!mayChange) return page(say.tellLaterTitle, <p className="kit-help" style={{ marginTop: '1rem' }}>{COPY[lang].lookOnlyForm}</p>);
    if (event.cancelledAt) return only(say.offEdit);

    if (input) {
      const [was, will] = [fieldsOf(event), fieldsOf(input)];
      const next: Event = { ...event, ...input, version: event.version + (tellsOther(was, will) ? 1 : 0) };
      const plan = await planTell(kit, next, 'changed');
      // Someone who said no may be free on another day. A new room is no news to them.
      const moved = was.when !== will.when || was.time_zone !== will.time_zone;
      const groups = (['coming', 'all'] as const).filter((who) => plan[who].count > 0 && (who === 'coming' || (moved && plan.all.count > plan.coming.count)));
      // Nobody to tell, and only what waits already costs more.
      const asks = groups.length > 0 || plan[moved ? 'all' : 'coming'].late.length > 0 || !plan.waiting;
      return (
        <>
          {typed!.typed!.on === 'changed' && <Notice as="bad">{typed!.text[lang]}</Notice>}
          <h1>{asks ? say.tellTitle : say.dearerTitle}</h1>
          <p className="kit-lead">{asks ? say.tellLead : say.dearerLead}</p>
          <section><dl className="kit-facts"><Details label={say.before} lang={lang} of={event} /><Details label={say.after} lang={lang} of={next} /></dl></section>
          <section>
            <form method="post" action="/team/events/edit" className="kit-form">
              {['event', 'opened', ...EVENT_FIELDS].map((name) => <input key={name} type="hidden" name={name} value={typed!.typed![name] ?? ''} />)}
              {groups.length > 0 ? <Choice lang={lang} event={next} plan={plan} groups={groups} nobody chosen={typed!.typed!.tell} /> : <>{asks && <p>{say.nobodyLeft}</p>}<input type="hidden" name="tell" value="nobody" /></>}
              <Waiting lang={lang} waiting={plan.waiting} />
              <div>
                <p className="kit-help">{say.waits}</p>
                <div className="kit-actions"><button className="kit-button">{say.save}</button><a className="kit-button kit-button-quiet" href={`/events/${id}`}>{say.dontSave}</a></div>
              </div>
            </form>
          </section>
          <About lang={lang} event={event} plan={plan} among={moved ? 'all' : 'coming'} />
        </>
      );
    }

    if (event.startsAt <= kit.now()) return only(say.over);
    const plan = await planTell(kit, event, 'changed');
    const groups = (['coming', 'all'] as const).filter((who) => plan[who].count > (who === 'all' ? plan.coming.count : 0));
    return page(say.tellLaterTitle, (
      <>
        <section>
          {groups.length === 0 ? <p>{say.nobodyLeft}</p> : (
            <form method="post" action="/team/events/tell" className="kit-form">
              <input type="hidden" name="event" value={id} />
              <Choice lang={lang} event={event} plan={plan} groups={groups} nobody={false} chosen={undefined} />
              <div className="kit-actions" style={{ marginTop: 0 }}><button className="kit-button">{say.send}</button></div>
            </form>
          )}
        </section>
        <About lang={lang} event={event} plan={plan} among="all" />
      </>
    ));
  });
}

const Details = ({ label, lang, of }: { label: string; lang: Lang; of: Event }) => (
  <div><dt>{label}</dt><dd>{[of.title, whenOf(of, lang), of.place].map((line, i) => <Fragment key={i}>{i > 0 && <br />}<bdi>{line}</bdi></Fragment>)}</dd></div>
);
