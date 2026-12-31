import { isOwn, KitError, langOf, readShort } from '@honkio/app-kit';
import { after } from 'next/server';
import { SIGNUP } from '../../../../lib/copy-signup';
import { kit } from '../../../../lib/kit';
import { readSignup, sameTime, signUp, standingAt } from '../../../../lib/signup';
import { backTo, isSlug, type Refused } from '../../../../lib/signup-form';

const plain = (text: string, status: number) => new Response(text, { status, headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' } });

/**
 * The form of an event's public page. What it answers says nothing of the
 * phone, and neither does how long it takes: whatever depends on the phone is
 * done after the answer.
 */
export async function POST(req: Request, { params }: { params: Promise<{ slug: string }> }): Promise<Response> {
  let started = performance.now();
  const { slug } = await params;
  if (!isSlug(slug)) return new Response(null, { status: 404 });
  try {
    const address = await kit.address();
    // Another site's page can't have its visitors sign up.
    if (!address || !isOwn(req, address)) return plain(SIGNUP[langOf(req)].wrongOrigin, 403);
    const read = await readShort(req);
    // From here: whoever sends a form slowly could else leave the work a moment of the second, and time it.
    started = performance.now();
    if (!read) return plain(SIGNUP[langOf(req)].wrongOrigin, 400);
    const form: Record<string, string> = Object.fromEntries(read);
    const lang = form.page === 'en' || form.page === 'fr' ? form.page : langOf(req);
    const refuse = (why: Refused['why']) => backTo(slug, lang, { address, refused: { why, name: form.name ?? '', phone: form.phone ?? '', language: form.language ?? '', people: form.people ?? '' } });

    const standing = await standingAt(kit, slug);
    // The page says why.
    if (standing?.is !== 'open') return new Response(null, { status: 303, headers: { location: `/e/${slug}?lang=${lang}`, 'cache-control': 'no-store' } });
    const outcome = await signUp(kit, standing.event, form, req, after);
    if (outcome === 'invalid') {
      const input = readSignup(standing.event, standing.organization, form);
      return refuse('bad' in input ? input.bad : 'changed');
    }
    // Too few places for so many: with none left the page says that instead.
    if (outcome === 'closed') return refuse('places');
    await sameTime(started);
    return backTo(slug, lang, { address, refused: null });
  } catch (err) {
    await sameTime(started);
    if (!(err instanceof KitError)) throw err;
    return plain(err.text[langOf(req)], err.status);
  }
}
