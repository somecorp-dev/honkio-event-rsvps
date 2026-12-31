import { KitField } from '@honkio/app-kit/ui';
import { notTold } from '../../../../../lib/changes';
import { CHANGE } from '../../../../../lib/copy-change';
import { consentText, dayAndTime, showPhone } from '@honkio/app-kit';
import { COPY, fill } from '../../../../../lib/copy';
import { getEvent } from '../../../../../lib/events';
import { fullName, getGuest, MOST_IN_ANSWER } from '../../../../../lib/guests';
import { kit } from '../../../../../lib/kit';
import { signedFor } from '../../../../../lib/signup';
import { Link, Nothing, teamPage, type Search } from '../../../../parts';
import { Correct } from '../correct';
import { about, stateText } from '../parts';
import { PersonalLink } from './link';
import { Wrote } from '../wrote';

/** One guest: what the list knows, the answer they gave the team, what to put right, and the way off the list. */
export default async function Page({ params, searchParams }: { params: Promise<{ id: string; guest: string }>; searchParams: Search }) {
  const { id, guest: which } = await params;
  return teamPage(`/events/${id}/guests/${which}`, searchParams, async ({ lang, mayChange, refused }) => {
    const [say, event, guest] = [COPY[lang], await getEvent(kit, id), await getGuest(kit, id, which)];
    if (!event || !guest) return <Nothing lang={lang} />;
    const untold = (await notTold(kit, event)).has(guest.id);
    const again = refused(`answer:${guest.id}`);
    const chosen = again?.typed?.answer ?? guest.answer ?? 'none';
    const answer = guest.answer && guest.via && guest.answeredAt
      ? fill(say[`via_${guest.via}`], { answer: stateText(guest, lang), when: fill(say.onDay, dayAndTime(guest.answeredAt, event.timeZone, lang)) }) : stateText(guest, lang);
    return (
      <>
        <p style={{ marginBottom: '0.5rem' }}><Link to={`/events/${id}/guests`}>{say.toGuests}</Link></p>
        <h1><bdi>{fullName(guest)}</bdi></h1>
        <p className="kit-lead"><bdi>{event.title}</bdi></p>
        <section>
          <dl className="kit-facts">
            <div><dt>{say.answer}</dt><dd>{answer}</dd></div>
            {guest.look.some(({ kind }) => kind === 'text') && <div><dt>{say.state_look}</dt><dd>{say.lookHelp} <Link to="/admin/attention">{say.toLook}</Link></dd></div>}
            {guest.optedOut && <div><dt>{say.state_opted_out}</dt><dd>{say.optedOutHelp}</dd></div>}
            {untold && <div><dt>{CHANGE[lang][event.cancelledAt ? 'rowCancelled' : 'rowChanged']}</dt><dd>{CHANGE[lang].rowHelp}</dd></div>}
            <div><dt>{say.phone}</dt><dd>{showPhone(guest.phone)}{guest.shares && <p className="kit-help">{say.shares}. {say.sharesHelp}</p>}</dd></div>
            <div><dt>{say.language}</dt><dd>{guest.language === 'fr' ? say.french : say.english}</dd></div>
            <div><dt>{say.agreed}</dt><dd>{consentText(guest.consent, lang)}</dd></div>
          </dl>
        </section>
        <Wrote lang={lang} event={event} guest={guest} signedFor={await signedFor(kit)} mayChange={mayChange} refused={refused(`decide:${guest.id}`)} />
        {mayChange && (
          <section aria-labelledby="set">
            <h2 id="set">{say.setAnswer}</h2>
            <p className="kit-help">{say.setAnswerHelp}</p>
            <form method="post" action="/team/guests/answer" className="kit-form">
              <input type="hidden" name="event" value={id} />
              <input type="hidden" name="guest" value={guest.id} />
              {/* The answer above: one that comes in after this page was opened is not gone over unseen. */}
              <input type="hidden" name="shown" value={JSON.stringify({ answer: guest.answer, people: guest.people })} />
              <fieldset className="kit-question">
                <legend>{say.answer}</legend>
                {([['yes', say.state_yes], ['no', say.state_no], ['none', say.noAnswer]] as const).map(([value, label]) => (
                  <label key={value} className="kit-check"><input type="radio" name="answer" value={value} required defaultChecked={chosen === value} /> {label}</label>
                ))}
              </fieldset>
              <KitField id="people" label={say.howMany} help={fill(say.howManyHelp, { n: event.maxParty })}>
                <input {...about(again, 'people')} type="number" min={1} max={MOST_IN_ANSWER} step={1} defaultValue={again?.typed?.people ?? guest.people ?? 1} />
              </KitField>
              <div className="kit-actions" style={{ marginTop: 0 }}><button className={guest.look.some(({ kind }) => kind === 'reply') ? 'kit-button kit-button-quiet' : 'kit-button'}>{say.saveAnswer}</button></div>
            </form>
          </section>
        )}
        {mayChange && <PersonalLink guest={guest} lang={lang} />}
        {mayChange && <Correct lang={lang} event={event} guest={guest} refused={refused(`correct:${guest.id}`)} />}
        {mayChange && (
          <section aria-labelledby="remove">
            <h2 id="remove">{say.remove}</h2>
            <p className="kit-help" id="remove-help">{say.removeHelp}</p>
            <form method="post" action="/team/guests/remove" className="kit-actions">
              <input type="hidden" name="event" value={id} />
              <input type="hidden" name="guest" value={guest.id} />
              <button className="kit-button kit-button-quiet" aria-describedby="remove-help">{fill(say.removeButton, { name: fullName(guest) })}</button>
            </form>
          </section>
        )}
      </>
    );
  });
}
