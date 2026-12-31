import { dayAndTime, type Lang, type Said, showPhone } from '@honkio/app-kit';
import { KitField, withoutLinks } from '@honkio/app-kit/ui';
import { COPY, fill } from '../../../../lib/copy';
import { SEND } from '../../../../lib/copy-send';
import { SIGNUP } from '../../../../lib/copy-signup';
import type { Event } from '../../../../lib/events';
import { MOST_IN_ANSWER, type Guest } from '../../../../lib/guests';
import type { signedFor as readSignedFor } from '../../../../lib/signup';
import { Link } from '../../../parts';

export type SignedFor = Awaited<ReturnType<typeof readSignedFor>>;

/** Under a reply: what someone had put in the public form with this phone, which this reply did not confirm. Never as the guest's own words. */
export function OtherNumber({ lang, item, signedFor }: { lang: Lang; item: Guest['look'][number]; signedFor: SignedFor }) {
  const n = signedFor(item);
  return n === null ? null : <p className="kit-help">{fill(SIGNUP[lang][n === 1 ? 'signedFor_one' : 'signedFor_other'], { n })}</p>;
}

/** Under a reply from another phone than the guest has now: a stranger may have the old one. */
export const OtherPhone = ({ lang, item, guest }: { lang: Lang; item: Guest['look'][number]; guest: Pick<Guest, 'phone'> }) =>
  item.phone && item.phone !== guest.phone ? <p className="kit-warning">{fill(SEND[lang].otherPhone, { phone: showPhone(item.phone) })}</p> : null;

/** The replies of a guest that are no clear yes or no, and a form to say what they mean. */
export function Wrote({ lang, event, guest, signedFor, mayChange, refused }: { signedFor: SignedFor; lang: Lang; event: Event; guest: Guest; mayChange: boolean; refused: Said | null }) {
  const [say, replies] = [SEND[lang], guest.look.filter(({ kind }) => kind === 'reply')];
  if (replies.length === 0) return null;
  const bad = refused?.field === 'means';
  return (
    <section aria-labelledby="wrote">
      <h2 id="wrote">{say.wrote}</h2>
      <div className="kit-said">
        {replies.map((item) => (
          <div key={item.id}>
            <p className="kit-bubble" dir="auto">{(mayChange ? item.body : withoutLinks(item.body, lang)) || say.noWords}</p>
            <p className="kit-help">{fill(COPY[lang].onDay, dayAndTime(item.at, event.timeZone, lang))}</p>
            <OtherPhone lang={lang} item={item} guest={guest} />
            <OtherNumber lang={lang} item={item} signedFor={signedFor} />
          </div>
        ))}
      </div>
      {mayChange && (
        <form method="post" action="/team/guests/decide" className="kit-form">
          <p className="kit-help" id="means-help">{say.wroteHelp}</p>
          <input type="hidden" name="event" value={event.id} />
          <input type="hidden" name="guest" value={guest.id} />
          {/* It holds for the replies above and the answer that counted then, and for nothing that comes in meanwhile. */}
          <input type="hidden" name="replies" value={replies.map(({ id }) => id).join(' ')} />
          <input type="hidden" name="answeredAt" value={guest.answeredAt?.toISOString() ?? ''} />
          <KitField id="means" label={say.meansPeople}>
            <input id="means" name="people" type="number" min={1} max={MOST_IN_ANSWER} step={1} defaultValue={refused?.typed?.people ?? guest.people ?? 1} aria-invalid={bad || undefined} aria-describedby={bad ? 'said' : undefined} />
          </KitField>
          <div className="kit-actions" style={{ marginTop: 0 }}>
            <button className="kit-button" name="answer" value="yes" aria-describedby="means-help">{say.meansYes}</button>
            <button className="kit-button kit-button-quiet" name="answer" value="no" aria-describedby="means-help">{say.meansNo}</button>
          </div>
        </form>
      )}
      {mayChange && <p className="kit-help" style={{ marginTop: '1rem' }}>{say.wroteOther} <Link to="/admin/attention">{say.onAttention}</Link>.</p>}
    </section>
  );
}
