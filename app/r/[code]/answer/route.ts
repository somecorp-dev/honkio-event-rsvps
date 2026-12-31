import { isOwn, KitError, readShort } from '@honkio/app-kit';
import { kit } from '../../../../lib/kit';
import { answerByLink, type Pressed } from '../../../../lib/link';
import { sameTime } from '../../../../lib/signup';

/** What the page's form sends, or null for anything else. */
function pressedIn(form: URLSearchParams | null): Pressed | null {
  const [answer, mode, version, answeredAt, people] = ['answer', 'mode', 'version', 'answered_at', 'people'].map((name) => form?.get(name) ?? null);
  if ((answer !== 'yes' && answer !== 'no') || (mode !== 'LIVE' && mode !== 'TEST') || !/^\d{1,9}$/.test(version ?? '') || !/^(\d{1,15})?$/.test(answeredAt ?? 'x')) return null;
  // A no comes with the number too, and it counts for nothing.
  if (answer === 'yes' && people !== null && !/^\d{1,2}$/.test(people!)) return null;
  return { answer, people: answer === 'yes' && people !== null ? Number(people) : null, shown: { mode, version: Number(version), answeredAt: answeredAt ? Number(answeredAt) : null } };
}

/** A guest's answer, pressed on their own page, and back to it. A form that is refused leads there too, at the right address, and the page says what to do. */
export async function POST(req: Request, { params }: { params: Promise<{ code: string }> }): Promise<Response> {
  let started = performance.now();
  try {
    // From when the form is read: whoever sends it slowly could else leave the work a moment of the second, and time it.
    return await answered(req, (await params).code, () => { started = performance.now(); });
  } finally {
    // It can have waited for a sign-up to the same event that is being stored, and its time would say so.
    await sameTime(started);
  }
}

async function answered(req: Request, code: string, isRead: () => void): Promise<Response> {
  // In the address, so that it is known of a form that is not read.
  const lang = new URL(req.url).searchParams.get('lang');
  let [address, said] = ['', 'again.0'];
  try {
    address = await kit.address() ?? '';
    if (address && !isOwn(req, address)) {
      // From the app itself at another address, the next press is from the right one.
      said = req.headers.get('sec-fetch-site') === 'same-origin' ? 'again.0' : 'browser.0';
    } else if (address) {
      const pressed = pressedIn(await readShort(req));
      isRead();
      const done = pressed && await answerByLink(kit, req, code, pressed);
      // For a link that leads nowhere the page itself says so.
      if (done && typeof done !== 'string') said = `${done.outcome}.${done.answeredAt?.getTime() ?? 0}`;
    }
  } catch (err) {
    if (!(err instanceof KitError)) throw err;
    kit.log('An answer on a personal link was not saved', err);
  }
  const back = new URLSearchParams({ ...(lang === 'en' || lang === 'fr' ? { lang } : {}), said });
  return new Response(null, { status: 303, headers: { location: `${address}/r/${encodeURIComponent(code)}?${back}#said`, 'cache-control': 'no-store' } });
}
