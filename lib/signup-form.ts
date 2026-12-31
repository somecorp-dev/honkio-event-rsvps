/** How the public form goes back to its page: without a script, and with nobody signed in to keep what was typed for. */
import type { Lang } from '@honkio/app-kit';
import { z } from 'zod';

export const isSlug = (text: string): boolean => /^[a-z0-9]+(-[a-z0-9]+)*$/.test(text) && text.length <= 80;

const LONGEST = 200;
const typed = z.string().max(LONGEST).catch('');
const Refused = z.object({ why: z.enum(['name', 'phone', 'abroad', 'language', 'people', 'agree', 'changed', 'places']), name: typed, phone: typed, language: typed, people: typed });
/** Why the form was refused, and what was typed. `agree` is ticked anew each time. */
export type Refused = z.output<typeof Refused>;

const COOKIE = 'rsvp_signup';

/**
 * The answer to a form: back to its page. What was refused goes along in a
 * cookie of that page, for five minutes, since an address with a phone in it
 * ends up in logs. Every form that was not refused gets the very same answer.
 */
export function backTo(slug: string, lang: Lang, { address, refused }: { address: string; refused: Refused | null }): Response {
  const value = refused && Buffer.from(JSON.stringify({ ...refused, ...Object.fromEntries((['name', 'phone', 'language', 'people'] as const).map((name) => [name, refused[name].slice(0, LONGEST)])) })).toString('base64url');
  const secure = address.startsWith('https:') ? '; Secure' : '';
  return new Response(null, {
    status: 303,
    headers: {
      location: `/e/${slug}?lang=${lang}&${refused ? 'refused' : 'sent'}=1#said`, 'cache-control': 'no-store',
      'set-cookie': `${COOKIE}=${value ?? ''}; Path=/e/${slug}; HttpOnly; SameSite=Lax; Max-Age=${value ? 300 : 0}${secure}`,
    },
  });
}

/** What backTo sent along. It comes from the browser, so it is read like any form. */
export function refusedIn(headers: Headers): Refused | null {
  const value = new RegExp(`(?:^|;\\s*)${COOKIE}=([\\w-]+)`).exec(headers.get('cookie') ?? '')?.[1];
  if (!value) return null;
  try {
    return Refused.safeParse(JSON.parse(Buffer.from(value, 'base64url').toString())).data ?? null;
  } catch {
    return null;
  }
}
