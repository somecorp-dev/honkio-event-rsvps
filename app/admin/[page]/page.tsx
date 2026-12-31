import { isAdminPage, KitAdmin } from '@honkio/app-kit/ui';
import { notFound } from 'next/navigation';
import { PAGES } from '../../../lib/copy';
import { kit } from '../../../lib/kit';

/** The kit's own pages: status, what needs a look, settings and the connection. */
export default async function Page({ params, searchParams }: { params: Promise<{ page: string }>; searchParams: Promise<{ honkio?: string }> }) {
  const [{ page }, { honkio }] = await Promise.all([params, searchParams]);
  if (!isAdminPage(page)) notFound();
  return <KitAdmin kit={kit} page={page} notice={honkio} pages={PAGES} />;
}
