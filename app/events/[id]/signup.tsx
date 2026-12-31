import type { Lang, Said } from '@honkio/app-kit';
import { KitField } from '@honkio/app-kit/ui';
import { fill, number } from '../../../lib/copy';
import { money, SEND, sendCount } from '../../../lib/copy-send';
import { SIGNUP } from '../../../lib/copy-signup';
import type { Event } from '../../../lib/events';
import { kit } from '../../../lib/kit';
import { costAtMost, dailyTexts, MOST_CAPACITY, MOST_DAILY, pageOf, standingAt, textsToday } from '../../../lib/signup';
import { Link } from '../../parts';

/** On an event's page: whether anyone can sign up, where, how many, and what the texts to them can cost. */
export async function PublicSignup({ lang, event, mayChange, refused }: { lang: Lang; event: Event; mayChange: boolean; refused: Said | null }) {
  const say = SIGNUP[lang];
  if (event.cancelledAt || event.startsAt <= kit.now()) return null;
  const [address, { organization, contact }, standing] = await Promise.all([kit.address(), kit.branding.get(), standingAt(kit, event.slug)]);
  const named = Boolean(organization && contact);
  const state = !event.signupOpen ? say.isOff : !named ? say.isUnnamed : standing?.is === 'full' ? say.isFull : say.isOn;
  const page = address && pageOf(address, event.slug);
  return (
    <section aria-labelledby="signup">
      <h2 id="signup">{say.section}</h2>
      <p className="kit-help" style={{ marginBottom: '0.75rem' }}>{say.sectionHelp}</p>
      <p>{state}</p>
      {event.signupOpen && standing && page && (
        <div className="kit-form" style={{ marginTop: '1rem' }}>
          <KitField id="signup-address" label={say.address} help={say.addressHelp}><input id="signup-address" type="text" readOnly value={page} aria-describedby="signup-address-help" /></KitField>
          <p><Link to={`/e/${event.slug}`}>{say.see}</Link></p>
          {standing.mode === 'TEST' && <p className="kit-notice kit-note" style={{ marginBottom: 0 }}>{say.inTest}</p>}
        </div>
      )}
      {mayChange && !named && (
        <>{!event.signupOpen && <p className="kit-help" style={{ marginTop: '0.75rem' }}>{say.needsName}</p>}<p className="kit-actions"><a className="kit-button kit-button-quiet" href="/admin/settings">{say.toSettings}</a></p></>
      )}
      {mayChange && (named || event.signupOpen) && <Settings lang={lang} event={event} refused={refused} />}
    </section>
  );
}

async function Settings({ lang, event, refused }: { lang: Lang; event: Event; refused: Said | null }) {
  const say = SIGNUP[lang];
  const connection = await kit.connection.get();
  const [daily, { parts, cents }, used] = [await dailyTexts(kit), await costAtMost(kit, event), connection ? await textsToday(kit, connection.mode) : 0];
  const typed = refused?.typed;
  const about = (name: string) => ({ id: name, name, 'aria-invalid': refused?.field === name || undefined, 'aria-describedby': [refused?.field === name && 'said', `${name}-help`].filter(Boolean).join(' ') });
  return (
    <form method="post" action="/team/events/signup" className="kit-form" style={{ marginTop: '1rem' }}>
      <input type="hidden" name="event" value={event.id} />
      <label className="kit-check rsvp-agree"><input type="checkbox" name="open" value="yes" defaultChecked={typed ? typed.open === 'yes' : event.signupOpen} /> <span>{say.open}</span></label>
      <KitField id="capacity" label={say.capacity} help={say.capacityHelp}><input {...about('capacity')} type="number" min={1} max={MOST_CAPACITY} defaultValue={typed ? typed.capacity : event.capacity ?? ''} /></KitField>
      <KitField id="daily" label={say.daily} help={say.dailyHelp}><input {...about('daily')} type="number" min={1} max={MOST_DAILY} required defaultValue={typed ? typed.daily : daily} /></KitField>
      <div className="kit-help">
        <p>{cents === null ? say.costUnknown : cents === 0 ? say.costFree : fill(say.cost, { n: number(lang, daily), money: money(lang, daily * cents) })}</p>
        {cents !== null && cents > 0 && <p>{sendCount(lang, 'parts', parts)} × {money(lang, cents / parts)} × {number(lang, daily)}. {SEND[lang].partsHelp}</p>}
        {connection?.mode === 'TEST' && !!cents && <p>{say.costTest}</p>}
        {used > 0 && <p>{fill(used === 1 ? say.used_one : say.used_other, { n: number(lang, used) })}{used >= daily && ` ${say.usedUp}`}</p>}
      </div>
      <div className="kit-actions" style={{ marginTop: 0 }}><button className="kit-button kit-button-quiet">{say.save}</button></div>
    </form>
  );
}
