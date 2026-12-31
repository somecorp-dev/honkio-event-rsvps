import { consentEnds, consentText, dayAndTime, type Lang, LONGEST_NAME, mayText, type Said, showPhone } from '@honkio/app-kit';
import { KitField } from '@honkio/app-kit/ui';
import { COPY } from '../../../../lib/copy';
import { detailsOf } from '../../../../lib/correct';
import type { Event } from '../../../../lib/events';
import type { Guest } from '../../../../lib/guests';
import { kit } from '../../../../lib/kit';
import { about, Consent, Languages } from './parts';

/** On a guest's page: the form to put right what the list has about them. */
export function Correct({ lang, event, guest, refused }: { lang: Lang; event: Event; guest: Guest; refused: Said | null }) {
  const [say, typed, now, ends] = [COPY[lang], refused?.typed, kit.now(), consentEnds(guest.consent)];
  // Once it has started, whether the permission lasts is a question of today.
  const until = ends && !mayText(guest.consent, event.startsAt > now ? event.startsAt : now) ? dayAndTime(ends, event.timeZone, lang).day : null;
  const invited = guest.source === 'list' && !guest.answer && !event.cancelledAt && event.startsAt > now;
  return (
    <section aria-labelledby="correct">
      <h2 id="correct">{say.correctGuest}</h2>
      {guest.state === 'unconfirmed' ? <p className="kit-help">{say.correctLater}</p> : (
        <>
          <p className="kit-help">{invited ? `${say.correctGuestHelp} ${say.correctInvited}` : say.correctGuestHelp}</p>
          <form method="post" action="/team/guests/correct" className="kit-form">
            <input type="hidden" name="event" value={event.id} />
            <input type="hidden" name="guest" value={guest.id} />
            {/* The guest as this form first had them: what someone else changes meanwhile is not undone unseen, nor after a refusal for something else. */}
            <input type="hidden" name="shown" value={typed?.shown ?? JSON.stringify(detailsOf(guest))} />
            <KitField id="name" label={say.firstName} help={say.firstNameHelp}><input {...about(refused, 'name')} type="text" required maxLength={LONGEST_NAME} autoComplete="off" defaultValue={typed?.name ?? guest.name} /></KitField>
            <KitField id="last_name" label={say.lastName} help={say.lastNameHelp}><input {...about(refused, 'last_name')} type="text" maxLength={LONGEST_NAME} autoComplete="off" defaultValue={typed?.last_name ?? guest.lastName ?? ''} /></KitField>
            <KitField id="phone" label={say.phone} help={say.correctPhoneHelp}><input {...about(refused, 'phone')} type="tel" required autoComplete="off" defaultValue={typed?.phone ?? showPhone(guest.phone)} /></KitField>
            <KitField id="language" label={say.language} help={say.languageHelp}><select {...about(refused, 'language')} defaultValue={typed?.language === 'en' || typed?.language === 'fr' ? typed.language : guest.language}><Languages lang={lang} /></select></KitField>
            <Consent lang={lang} one refused={refused} kept={{ how: consentText(guest.consent, lang), until }} />
            <div className="kit-actions" style={{ marginTop: 0 }}><button className="kit-button kit-button-quiet">{say.saveCorrection}</button></div>
          </form>
        </>
      )}
    </section>
  );
}
