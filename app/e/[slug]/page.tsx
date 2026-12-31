import { KitError, type Lang, langOf, LONGEST_NAME } from '@honkio/app-kit';
import { KitField, KitGuestFrame } from '@honkio/app-kit/ui';
import type { Metadata } from 'next';
import { headers } from 'next/headers';
import { cache, type ReactNode } from 'react';
import { COPY, fill, number } from '../../../lib/copy';
import { SIGNUP, wordsOf } from '../../../lib/copy-signup';
import { kit } from '../../../lib/kit';
import { standingAt, type Standing } from '../../../lib/signup';
import { isSlug, refusedIn, type Refused } from '../../../lib/signup-form';
import { Languages } from '../../events/[id]/guests/parts';
import { Link, Notice, whenOf } from '../../parts';

type Search = Promise<Record<string, string | string[] | undefined>>;

/** Once for the page and for what a shared link shows of it. */
const standingOf = cache(async (slug: string) => (isSlug(slug) ? standingAt(kit, slug) : null));
const pageLang = async (asked: string | string[] | undefined): Promise<Lang> => (asked === 'en' || asked === 'fr' ? asked : langOf({ headers: await headers() }));

/** What a chat or a social network shows of a link to the page: what it is for, and a picture (preview/route.tsx). It has nothing the page doesn't. */
export async function generateMetadata({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Search }): Promise<Metadata> {
  const [{ slug }, asked] = [await params, await searchParams];
  const lang = await pageLang(asked.lang);
  const say = SIGNUP[lang];
  try {
    const [standing, address] = await Promise.all([standingOf(slug), kit.address()]);
    if (!standing) return { title: say.noneTitle };
    const { event, organization, is } = standing;
    const title = event.title;
    const description = is === 'cancelled' ? say.cancelled : is === 'over' ? fill(say.over, { event: title }) : fill(say.shared, { when: whenOf(event, lang), place: event.place });
    const card = address && { url: `${address}/e/${slug}/preview?lang=${lang}`, width: 1200, height: 630, alt: `${title}, ${organization}` };
    return {
      title, description,
      openGraph: { type: 'website', title, description, siteName: organization, locale: lang === 'fr' ? 'fr_CA' : 'en_CA', ...(card && { url: `${address}/e/${slug}?lang=${lang}`, images: [card] }) },
      twitter: { card: 'summary_large_image', title, description, ...(card && { images: [card] }) },
    };
  } catch (err) {
    // The page itself logs it.
    if (!(err instanceof KitError)) throw err;
    return { title: say.cannotOpen };
  }
}

/** The public page of an event, where anyone can sign up while the organizer lets them. */
export default async function Page({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Search }) {
  const [{ slug }, asked, visit] = [await params, await searchParams, await headers()];
  const lang = await pageLang(asked.lang);
  let page: ReactNode;
  try {
    const standing = await standingOf(slug);
    page = <Shown lang={lang} standing={standing} sent={asked.sent === '1'} refused={asked.refused === '1' ? refusedIn(visit) : null} />;
  } catch (err) {
    if (!(err instanceof KitError)) throw err;
    // What to do about it is for the team.
    kit.log('A sign-up page can’t open', err);
    page = <><h1>{SIGNUP[lang].cannotOpen}</h1><p className="kit-lead">{SIGNUP[lang].tryLater}</p></>;
  }
  const other = lang === 'fr' ? 'en' : 'fr';
  return (
    <KitGuestFrame kit={kit} lang={lang}>
      <p className="rsvp-language"><a href={`?lang=${other}`} lang={other} hrefLang={other} style={{ color: 'var(--kit-readable)' }}>{SIGNUP[lang].otherLanguage}</a></p>
      {page}
    </KitGuestFrame>
  );
}

function Shown({ lang, standing, sent, refused }: { lang: Lang; standing: Standing | null; sent: boolean; refused: Refused | null }) {
  const say = SIGNUP[lang];
  if (!standing) return <><h1>{say.noneTitle}</h1><p className="kit-lead">{say.none}</p></>;
  const { event, organization, mode, is } = standing;
  const names = { event: event.title, organization };
  const test = mode === 'TEST';
  if (is === 'cancelled') return <><h1><bdi>{event.title}</bdi></h1><p className="kit-lead">{say.cancelled}</p></>;
  // Before anything that is said of the event now: their own sign-up may have taken the last place, and the page doesn't tell.
  if (sent) {
    return (
      <>
        <h1>{say.sentTitle}</h1>
        <p id="said" tabIndex={-1} role="status" className="kit-lead">{say.sent}</p>
        {test && <p className="kit-notice kit-note" style={{ marginTop: '1rem' }}>{say.sentTest}</p>}
        <p style={{ marginTop: '1rem', maxWidth: '38rem' }}>{fill(say.sentHelp, names)}</p>
        <p className="kit-actions"><Link to={`/e/${event.slug}?lang=${lang}`}>{say.back}</Link></p>
      </>
    );
  }
  if (is === 'over') return <><h1><bdi>{event.title}</bdi></h1><p className="kit-lead">{fill(say.over, names)}</p></>;
  return (
    <>
      {test && <p className="kit-notice kit-note">{say.test}</p>}
      <h1><bdi>{event.title}</bdi></h1>
      <dl className="rsvp-about">
        <div><dt>{say.start}</dt><dd>{whenOf(event, lang)}</dd></div>
        <div><dt>{say.place}</dt><dd>{event.place}</dd></div>
      </dl>
      {event.description && <p style={{ whiteSpace: 'pre-line', maxWidth: '38rem', marginTop: '1rem' }}>{event.description}</p>}
      <section aria-labelledby="sign-up">
        <h2 id="sign-up">{is === 'full' ? say.fullTitle : say.title}</h2>
        {is === 'full' ? <p>{fill(say.full, names)}</p> : <Form lang={lang} standing={standing} refused={refused} />}
      </section>
    </>
  );
}

function Form({ lang, standing: { event, organization }, refused }: { lang: Lang; standing: Standing; refused: Refused | null }) {
  const say = SIGNUP[lang];
  const words = wordsOf(lang, organization, event.title);
  /** The sentence at the top says what is wrong, and the field points at it. */
  const about = (name: 'name' | 'phone' | 'language' | 'people', help = false) => {
    const bad = refused?.why === name || (name === 'people' && refused?.why === 'places') || (name === 'phone' && refused?.why === 'abroad');
    return { id: name, name, required: true, 'aria-invalid': bad || undefined, 'aria-describedby': [bad && 'said', help && `${name}-help`].filter(Boolean).join(' ') || undefined };
  };
  return (
    <form method="post" action={`/e/${event.slug}/signup`} className="kit-form">
      {refused && <Notice as="bad">{say[`bad_${refused.why}`]}</Notice>}
      <input type="hidden" name="page" value={lang} />
      <input type="hidden" name="words" value={words} />
      <KitField id="name" label={say.name}><input {...about('name')} type="text" maxLength={LONGEST_NAME} autoComplete="name" defaultValue={refused?.name} /></KitField>
      <KitField id="phone" label={say.phone} help={say.phoneHelp}><input {...about('phone', true)} type="tel" maxLength={30} autoComplete="tel" defaultValue={refused?.phone} /></KitField>
      {event.maxParty > 1 ? (
        <KitField id="people" label={say.people} help={fill(say.peopleHelp, { n: event.maxParty })}>
          <select {...about('people', true)} defaultValue={refused?.people || '1'}>
            {Array.from({ length: event.maxParty }, (_, i) => <option key={i} value={i + 1}>{number(lang, i + 1)}</option>)}
          </select>
        </KitField>
      ) : <input type="hidden" name="people" value="1" />}
      <KitField id="language" label={say.language}><select {...about('language')} defaultValue={refused?.language || lang}><Languages lang={lang} /></select></KitField>
      {/* Nobody sees or reaches it, and a robot fills it in. */}
      <div aria-hidden="true" style={{ position: 'absolute', left: '-9999px' }}>
        <label htmlFor="leave_empty">{say.leaveEmpty}</label>
        <input id="leave_empty" name="leave_empty" type="text" tabIndex={-1} autoComplete="off" />
      </div>
      <label className="kit-check rsvp-agree"><input type="checkbox" name="agree" value="yes" required aria-describedby={refused?.why === 'agree' ? 'said' : undefined} /> <span>{words}</span></label>
      <p className="kit-help">{event.capacity === null ? say.next : say.nextPlaces}</p>
      <div className="kit-actions" style={{ marginTop: 0 }}><button className="kit-button">{say.button}</button></div>
      <p className="kit-help">{fill(say.privacy, { organization })}</p>
    </form>
  );
}
