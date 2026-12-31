import { NextResponse, type NextRequest } from 'next/server';

/**
 * An address with a % that stands for no letter, such as one cut off in an
 * email, is an error of the server to Next.js. Here it leads where any other
 * wrong address does. It has to go back through the browser: Next.js reads the
 * address that was asked for, also after a rewrite.
 */
export function proxy(req: NextRequest): NextResponse {
  const url = new URL(req.url);
  try {
    decodeURIComponent(url.pathname);
    return NextResponse.next();
  } catch {
    url.pathname = url.pathname.replaceAll('%', '-');
    return NextResponse.redirect(url, 303);
  }
}
