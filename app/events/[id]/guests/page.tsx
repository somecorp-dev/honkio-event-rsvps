import { type Lang, showPhone } from '@honkio/app-kit';
import { KitField, withoutLinks } from '@honkio/app-kit/ui';
import { COPY, fill, number } from '../../../../lib/copy';
import { notTold } from '../../../../lib/changes';
import { CHANGE } from '../../../../lib/copy-change';
import { getEvent } from '../../../../lib/events';
import { fullName, headcount, isIn, listGuests, matches, STATES, type Guest, type State } from '../../../../lib/guests';
import { kit } from '../../../../lib/kit';
import { signedFor } from '../../../../lib/signup';
import { Link, Nothing, teamPage } from '../../../parts';
import { Counts, stateText } from './parts';
import { OtherNumber, OtherPhone, type SignedFor } from './wrote';

const AT_ONCE = 50;

/** Everyone on an event's list, 50 at a time. The search and the page are in the address, so that it works without JavaScript and Back does what it should. */
export default async function Page({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [{ id }, asked] = await Promise.all([params, searchParams]);
  const said = (name: string) => { const value = asked[name]; return typeof value === 'string' ? value : ''; };
  const [here, search, state] = [`/events/${id}/guests`, said('search').slice(0, 100), STATES.find((one) => one === said('state'))];
  return teamPage(here, Promise.resolve({ honkio: said('honkio') }), async ({ lang, mayChange }) => {
    const [say, event] = [COPY[lang], await getEvent(kit, id)];
    if (!event) return <Nothing lang={lang} />;
    const top = <p style={{ marginBottom: '0.5rem' }}><Link to={`/events/${id}`}>{say.toEvent}</Link></p>;
    const [all, signed] = [await listGuests(kit, id), await signedFor(kit)];
    const [untold, news] = [await notTold(kit, event), CHANGE[lang][event.cancelledAt ? 'rowCancelled' : 'rowChanged']];
    if (all.length === 0) {
      return (
        <>
          {top}
          <h1>{mayChange ? say.noGuests : say.guestList}</h1>
          <p className="kit-lead">{mayChange ? say.noGuestsBody : say.noGuestsLook}</p>
          {mayChange && <p className="kit-actions"><a className="kit-button" href={`${here}/import`}>{say.addList}</a></p>}
          {mayChange && <p className="kit-actions"><Link to={`${here}/add`}>{say.addOne}</Link></p>}
        </>
      );
    }
    const found = all.filter((guest) => matches(guest, { search, state }));
    const pages = Math.max(1, Math.ceil(found.length / AT_ONCE));
    const page = Math.min(pages, Math.max(1, Math.floor(Number(said('page'))) || 1));
    const from = (page - 1) * AT_ONCE;
    const shown = found.slice(from, from + AT_ONCE);
    const toPage = (to: number) => `${here}?${new URLSearchParams({ ...(search && { search }), ...(state && { state }), page: String(to) }).toString()}`;
    return (
      <>
        {top}
        <h1>{say.guestList}</h1>
        <p className="kit-lead"><bdi>{event.title}</bdi></p>
        {!mayChange && <p className="kit-help">{say.lookOnly}</p>}
        {mayChange && !event.cancelledAt && (
          <p className="kit-actions">
            <a className="kit-button" href={`${here}/import`}>{say.addList}</a>
            <a className="kit-button kit-button-quiet" href={`${here}/add`}>{say.addOne}</a>
          </p>
        )}
        <section><Counts lang={lang} of={await headcount(kit, id)} /></section>
        <section>
          <form method="get" action={here} className="kit-search">
            <KitField id="search" label={say.search}><input id="search" name="search" type="search" maxLength={100} autoComplete="off" defaultValue={search} /></KitField>
            <KitField id="state" label={say.show}>
              <select id="state" name="state" defaultValue={state ?? ''}>
                <option value="">{say.everyone} ({number(lang, all.length)})</option>
                {STATES.map((one: State) => <option key={one} value={one}>{say[`state_${one}`]} ({number(lang, all.filter((guest) => isIn(guest, one)).length)})</option>)}
              </select>
            </KitField>
            <button className="kit-button kit-button-quiet">{say.showButton}</button>
          </form>
          {shown.length === 0 ? <p style={{ marginTop: '1rem' }}>{say.nobodyFits} <Link to={here}>{say.showEveryone}</Link></p> : (
            <>
              <ul className="kit-list">{shown.map((guest) => <Row mayChange={mayChange} key={guest.id} lang={lang} guest={guest} signedFor={signed} news={untold.has(guest.id) ? news : null} to={`${here}/${guest.id}`} />)}</ul>
              <nav className="kit-pages" aria-label={say.pages}>
                <span className="kit-help">{fill(say.range, { from: number(lang, from + 1), to: number(lang, from + shown.length), n: number(lang, found.length) })}</span>
                {pages > 1 && (
                  <span className="kit-actions" style={{ marginTop: 0 }}>
                    {page > 1 && <a className="kit-button kit-button-quiet" href={toPage(page - 1)}>{say.previous}</a>}
                    {page < pages && <a className="kit-button kit-button-quiet" href={toPage(page + 1)}>{say.next}</a>}
                  </span>
                )}
              </nav>
            </>
          )}
        </section>
        {mayChange && (
          <section aria-labelledby="download">
            <h2 id="download">{say.download}</h2>
            <p className="kit-help">{say.downloadHelp}</p>
            <p className="kit-actions"><a className="kit-button kit-button-quiet" href={`/events/${id}/export`} download>{say.download}</a></p>
          </section>
        )}
      </>
    );
  });
}

const Row = ({ lang, mayChange, guest, signedFor, news, to }: { mayChange: boolean; signedFor: SignedFor; lang: Lang; guest: Guest; news: string | null; to: string }) => (
  <li>
    <div>
      <Link to={to}><bdi>{fullName(guest)}</bdi></Link>
      <p className="kit-help">{showPhone(guest.phone)}</p>
      {guest.shares && <p className="kit-help">{COPY[lang].shares}</p>}
    </div>
    <div>
      <p>{stateText(guest, lang)}</p>
      {guest.optedOut && <p className="kit-help">{COPY[lang].state_opted_out}</p>}
      {news && <p className="kit-help">{news}</p>}
      {guest.look.length > 0 && <p><strong>{COPY[lang].state_look}</strong></p>}
      {guest.look.filter(({ kind }) => kind === 'reply').slice(-1).map((item) => (
        <div key={item.id}><p className="kit-help"><q><bdi>{mayChange ? item.body : withoutLinks(item.body, lang)}</bdi></q></p><OtherPhone lang={lang} item={item} guest={guest} /><OtherNumber lang={lang} item={item} signedFor={signedFor} /></div>
      ))}
    </div>
  </li>
);
