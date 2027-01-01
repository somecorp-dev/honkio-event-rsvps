import { KitError, langOf } from '@honkio/app-kit';
import { ImageResponse } from 'next/og';
import { SIGNUP } from '../../../../lib/copy-signup';
import { kit } from '../../../../lib/kit';
import { standingAt } from '../../../../lib/signup';
import { isSlug } from '../../../../lib/signup-form';
import { whenOf } from '../../../parts';

const SIZE = { width: 1200, height: 630 };
/** The last few drawn: anyone can ask for one, and drawing takes a moment. */
const drawn = new Map<string, Promise<ArrayBuffer>>();
const KEPT = 20;

/**
 * Only letters the font that comes with Next.js has. For any other, and for
 * an emoji, it would ask Google or a CDN, which is then told of the event.
 */
const plain = (text: string, most: number): string => {
  const has = text.normalize('NFC').replace(/[^ -~\u00a0-\u00ffŒœŸ–—‘’“”…€]/gu, '').replace(/\s+/g, ' ').trim();
  return has.length > most ? `${has.slice(0, most - 1).trimEnd()}…` : has;
};

function draw(organization: string, title: string, when: string, act: string): Promise<ArrayBuffer> {
  return new ImageResponse(
    <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', padding: 72, backgroundColor: '#f4f5f7', color: '#17242b' }}>
      <div style={{ display: 'flex', fontSize: 36, color: '#c80d0d' }}>{organization}</div>
      <div style={{ display: 'flex', flexDirection: 'column' }}>
        <div style={{ display: 'flex', fontSize: title.length > 40 ? 60 : 84, lineHeight: 1.1 }}>{title}</div>
        <div style={{ display: 'flex', fontSize: 36, marginTop: 28, color: '#45555d' }}>{when}</div>
      </div>
      <div style={{ display: 'flex' }}><div style={{ display: 'flex', fontSize: 34, padding: '18px 36px', borderRadius: 14, backgroundColor: '#c80d0d', color: '#ffffff' }}>{act}</div></div>
    </div>, SIZE).arrayBuffer();
}

/** The picture beside a shared link to an event's public page. It is there only while the page is. */
export async function GET(req: Request, { params }: { params: Promise<{ slug: string }> }): Promise<Response> {
  const { slug } = await params;
  const none = () => new Response(null, { status: 404, headers: { 'cache-control': 'no-store' } });
  if (!isSlug(slug)) return none();
  try {
    const standing = await standingAt(kit, slug);
    if (!standing) return none();
    const asked = new URL(req.url).searchParams.get('lang');
    const lang = asked === 'en' || asked === 'fr' ? asked : langOf(req);
    const { event, organization, is } = standing;
    const say = SIGNUP[lang];
    const act = is === 'open' ? say.title : is === 'full' ? say.fullTitle : is === 'cancelled' ? say.cancelled : say.closed;
    const words = [plain(organization, 60), plain(event.title, 90), plain(whenOf(event, lang), 90), plain(act, 60)] as const;
    const key = JSON.stringify(words);
    let picture = drawn.get(key);
    if (!picture) {
      picture = draw(...words);
      drawn.set(key, picture);
      picture.catch(() => drawn.delete(key));
      if (drawn.size > KEPT) drawn.delete(drawn.keys().next().value!);
    }
    return new Response(await picture, { headers: { 'content-type': 'image/png', 'cache-control': 'public, max-age=300' } });
  } catch (err) {
    if (!(err instanceof KitError)) throw err;
    kit.log('The picture of a sign-up page can’t be made', err);
    return new Response(null, { status: 503, headers: { 'cache-control': 'no-store' } });
  }
}
