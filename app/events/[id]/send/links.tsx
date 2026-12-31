import type { Lang } from '@honkio/app-kit';
import { SEND } from '../../../../lib/copy-send';
import type { Event } from '../../../../lib/events';
import { kit } from '../../../../lib/kit';

/** Whether there is anyone to ask, and still time. */
export const canAsk = (event: Event): boolean => event.guests > 0 && event.cancelledAt === null && event.startsAt > kit.now();

/** On the event's page, while canAsk. */
export function SendLinks({ lang, event }: { lang: Lang; event: Event }) {
  const say = SEND[lang];
  return (
    <section aria-labelledby="invitations">
      <h2 id="invitations">{say.section}</h2>
      <p className="kit-help">{say.sectionHelp}</p>
      <p className="kit-actions">
        <a className="kit-button" href={`/events/${event.id}/send`}>{say.toInvitation}</a>
        <a className="kit-button kit-button-quiet" href={`/events/${event.id}/again`}>{say.toAgain}</a>
      </p>
    </section>
  );
}
