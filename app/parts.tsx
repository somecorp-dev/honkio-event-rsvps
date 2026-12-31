import { dayAndTime, KitError, type Lang, langOf, readSaid, requireRole, type Said, TIME_ZONES } from '@honkio/app-kit';
import { KitFrame, KitSignIn } from '@honkio/app-kit/ui';
import { headers } from 'next/headers';
import type { ReactNode } from 'react';
import { COPY, fill, PAGES } from '../lib/copy';
import type { Event } from '../lib/events';
import { kit } from '../lib/kit';

/** What a page's address ends with. The kit adds `honkio` when it comes back from HonkIO. */
export type Search = Promise<{ honkio?: string }>;

/** The name of the form on the page that shows a list before it is saved (View.refused). That page alone tells of it, for as long as it is open. */
export const CHECK = 'check';

/** What became of a form: done, refused, or a `note` when neither. The browser comes back to it, by its id. */
export const Notice = ({ as, children }: { as: 'good' | 'bad' | 'note'; children: ReactNode }) => (
  <p id="said" tabIndex={-1} role={as === 'bad' ? 'alert' : 'status'} className={{ good: 'kit-notice', bad: 'kit-notice kit-notice-bad', note: 'kit-notice kit-note' }[as]}>{children}</p>
);

/** What each page for the team is given. */
export interface View {
  lang: Lang;
  /** Whether this person may change things now. Without it, no button that would: a look is all they get. */
  mayChange: boolean;
  /** The form of that name when it was just refused, to fill in again with what was typed. */
  refused(form: string): Said | null;
}

/**
 * One of the team's pages, at the address `here`: the way in for someone
 * signed out, the kit's frame around it, and at the top what became of the
 * form just sent. When it can't open, the kit's own sentence says why.
 */
export async function teamPage(here: string, search: Search, show: (view: View) => Promise<ReactNode>): Promise<ReactNode> {
  const visit = { headers: await headers() };
  const { honkio } = await search;
  try {
    const person = await kit.session.current(visit);
    if (!person) return <Bare lang={langOf(visit)}><KitSignIn kit={kit} here={here} notice={honkio} /></Bare>;
    const { lang } = person;
    const [mayChange, said] = await Promise.all([requireRole(kit, visit, 'change').then(() => true, () => false), readSaid(kit, visit, person)]);
    const page = await show({ lang, mayChange, refused: (form) => (said && !said.ok && mayChange && said.spot === form ? said : null) });
    return (
      <KitFrame kit={kit} lang={lang} person={person} pages={PAGES} here="/">
        {said && said.spot !== CHECK && !isOfOther(here, said) && <Notice as={said.ok ? 'good' : 'bad'}>{said.text[lang]}</Notice>}
        {page}
      </KitFrame>
    );
  } catch (err) {
    // A wrong setting, or a database that can't be reached.
    if (!(err instanceof KitError)) throw err;
    const lang = langOf(visit);
    return <Bare lang={lang}><h1>{COPY[lang].cannotOpen}</h1><p className="kit-lead">{err.text[lang]}</p></Bare>;
  }
}

/** The two pages to add guests lead to each other, and what one was told is about its own form. */
const isOfOther = (here: string, { ok, spot }: Said): boolean => !ok && ((here.endsWith('/guests/import') && Boolean(spot?.startsWith('add:'))) || (here.endsWith('/guests/add') && Boolean(spot?.startsWith('list:'))));

/** A page outside the menu: nobody is signed in, or it can't open. */
export const Bare = ({ lang, children }: { lang: Lang; children: ReactNode }) => (
  <div className="kit" lang={lang}>
    <a className="kit-skip" href="#page">{COPY[lang].skip}</a>
    <main id="page" tabIndex={-1} className="kit-width">{children}</main>
  </div>
);

/** In place of an event that was deleted, or that never was. Not Next's notFound(): thrown this late, its page needs JavaScript. */
export const Nothing = ({ lang }: { lang: Lang }) => (
  <>
    <h1>{COPY[lang].notHere}</h1>
    <p className="kit-lead">{COPY[lang].notHereBody}</p>
    <p className="kit-actions"><a className="kit-button" href="/">{COPY[lang].toEvents}</a></p>
  </>
);

/** A link in a sentence or a list, in the organization's colour. */
export const Link = ({ to, children }: { to: string; children: ReactNode }) => <a href={to} style={{ color: 'var(--kit-readable)' }}>{children}</a>;

const zoneName = (zone: string, lang: Lang): string => TIME_ZONES[zone]?.[lang] ?? zone;

/** "Saturday, January 9, 2027 at 7:00 p.m. (Eastern time)" */
export const whenOf = ({ startsAt, timeZone }: Pick<Event, 'startsAt' | 'timeZone'>, lang: Lang): string =>
  fill(COPY[lang].when, { ...dayAndTime(startsAt, timeZone, lang), zone: zoneName(timeZone, lang) });
