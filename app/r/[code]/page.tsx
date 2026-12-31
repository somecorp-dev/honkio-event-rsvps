import { KitError, langOf, type Lang } from '@honkio/app-kit';
import { KitField, KitGuestFrame } from '@honkio/app-kit/ui';
import type { Metadata } from 'next';
import { headers } from 'next/headers';
import { cache } from 'react';
import { fill } from '../../../lib/copy';
import { answerText, LINK } from '../../../lib/copy-link';
import { kit } from '../../../lib/kit';
import { mostFor, openLink, OUTCOMES, type Mine, type NoOne, type Outcome } from '../../../lib/link';
import { Link, Notice, whenOf } from '../../parts';
import '../guest.css';

interface Props { params: Promise<{ code: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }

/** Once for the page and its title, so that a wrong code counts once. */
const open = cache(async (code: string): Promise<Mine | NoOne> => {
  try {
    return await openLink(kit, { headers: await headers() }, code);
  } catch (err) {
    // A wrong setting, or a database that can't be reached: it is for the team, and in the log.
    if (!(err instanceof KitError)) throw err;
    kit.log('A personal link could not be opened', err);
    return 'paused';
  }
});

export async function generateMetadata({ params }: Pick<Props, 'params'>): Promise<Metadata> {
  const mine = await open((await params).code);
  return { title: typeof mine === 'string' ? LINK[langOf({ headers: await headers() })][mine] : mine.event.title };
}

/**
 * What became of the answer just pressed, as the route puts it in the address:
 * the outcome, and when the answer that counted then was given. It is told only
 * while that is so, and nothing is said to be saved because an address says it.
 * `again` and `browser` come without the time: the form was not looked into.
 * Where nothing can be answered any more, that is all there is to say.
 */
function saidIn(said: string | string[] | undefined, mine: Mine): Outcome | null {
  const [outcome, at] = typeof said === 'string' ? said.split('.') : [];
  const is = OUTCOMES.find((one) => one === outcome);
  if (!is || (is !== 'again' && is !== 'browser' && at !== String(mine.answeredAt?.getTime() ?? 0))) return null;
  if (is === 'saved') return mine.answer ? is : null;
  if (mine.state !== 'open') return 'closed';
  return is === 'closed' ? null : is;
}

/** A guest's own page, for whoever has its link. Opening it changes nothing: only its buttons do. */
export default async function Page({ params, searchParams }: Props) {
  const [{ code }, search] = [await params, await searchParams];
  const mine = await open(code);
  const chosen = typeof search.lang === 'string' ? search.lang : undefined;
  // In the browser's own language for a link that leads nowhere: the guest's would say that there is one.
  const lang = langOf({ headers: await headers() }, chosen ?? (typeof mine === 'string' ? undefined : mine.language));
  const other = lang === 'en' ? 'fr' : 'en';
  return (
    <KitGuestFrame kit={kit} lang={lang}>
      <p className="guest-lang"><Link to={`/r/${encodeURIComponent(code)}?lang=${other}`}><span lang={other}>{LINK[lang].other}</span></Link></p>
      {typeof mine === 'string' ? <Nobody why={mine} lang={lang} /> : <Guest mine={mine} code={code} lang={lang} said={saidIn(search.said, mine)} />}
    </KitGuestFrame>
  );
}

const Nobody = ({ why, lang }: { why: NoOne; lang: Lang }) => (
  <>
    <h1>{LINK[lang][why]}</h1>
    <p className="kit-lead">{LINK[lang][`${why}Body`]}</p>
    {why !== 'paused' && <p className="kit-lead">{LINK[lang][`${why}Else`]}</p>}
  </>
);

async function Guest({ mine, code, lang, said }: { mine: Mine; code: string; lang: Lang; said: Outcome | null }) {
  const { event, state, answer, people } = mine;
  const say = LINK[lang];
  const { organization } = await kit.branding.get();
  const several = mostFor(event.maxParty, people) > 1;
  return (
    <>
      {said === 'saved' && <Notice as="good">{answerText(lang, { answer, people, several, saved: true })}{state === 'open' && <> {say.said.keep}</>}</Notice>}
      {said && said !== 'saved' && <Notice as="bad">{say.said[said]}</Notice>}
      {mine.mode === 'TEST' && <p className="kit-notice kit-note">{say.test}</p>}
      <p className="guest-hello">{mine.firstName ? fill(say.hello, { name: mine.firstName }) : say.helloNobody}</p>
      <h1><bdi>{event.title}</bdi></h1>
      {state === 'cancelled' && <p className="kit-notice kit-notice-bad">{say.cancelled}</p>}
      <dl className="guest-facts">
        <div><dt>{say.when}</dt><dd>{whenOf(event, lang)}</dd></div>
        <div><dt>{say.where}</dt><dd>{/^https?:\/\/\S+$/i.test(event.place) ? <Link to={event.place}>{event.place}</Link> : <bdi>{event.place}</bdi>}</dd></div>
      </dl>
      {event.description && <p className="guest-about">{event.description}</p>}
      {state !== 'cancelled' && (
        <section aria-labelledby="answer">
          <h2 id="answer">{answer || state === 'started' ? say.yours : say.question}</h2>
          {(answer || state === 'started') && <p className="guest-answer">{answerText(lang, { answer, people, several, saved: false })}</p>}
          {state === 'started' ? <p className="kit-help">{say.started}</p> : <Answer mine={mine} code={code} lang={lang} />}
        </section>
      )}
      <p className="kit-help guest-who">{organization ? fill(say.organizes, { organization }) : say.delivers}</p>
    </>
  );
}

/** The buttons, each as wide as a phone. The first is the answer that stands to be given: a yes, or for someone who is coming their number. */
function Answer({ mine: { mode, event, answer, people, answeredAt }, code, lang }: { mine: Mine; code: string; lang: Lang }) {
  const say = LINK[lang];
  const numbers = Array.from({ length: mostFor(event.maxParty, people) }, (_, i) => i + 1);
  const several = numbers.length > 1;
  return (
    <form method="post" action={`/r/${encodeURIComponent(code)}/answer?lang=${lang}`} className="guest-form">
      <input type="hidden" name="mode" value={mode} />
      <input type="hidden" name="version" value={event.version} />
      <input type="hidden" name="answered_at" value={answeredAt?.getTime() ?? ''} />
      {answer && <h3>{say.changed}</h3>}
      {several && (
        <KitField id="people" label={answer === 'yes' ? say.howManyNow : say.howMany}>
          <select id="people" name="people" defaultValue={people ?? 1}>{numbers.map((n) => <option key={n} value={n}>{n}</option>)}</select>
        </KitField>
      )}
      {answer !== 'yes' && <button className="kit-button" name="answer" value="yes">{answer ? say.afterAllYes : say.yes}</button>}
      {answer === 'yes' && several && <button className="kit-button" name="answer" value="yes">{say.saveNumber}</button>}
      {answer !== 'no' && <button className="kit-button kit-button-quiet" name="answer" value="no">{answer ? say.afterAllNo : say.no}</button>}
      <p className="kit-help">{say.later}</p>
    </form>
  );
}
