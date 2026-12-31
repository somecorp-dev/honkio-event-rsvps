import { langOf } from '@honkio/app-kit';
import { headers } from 'next/headers';
import { Bare, Nothing } from './parts';

/** An address with no page behind it. */
export default async function NotFound() {
  const lang = langOf({ headers: await headers() });
  return <Bare lang={lang}><Nothing lang={lang} /></Bare>;
}
