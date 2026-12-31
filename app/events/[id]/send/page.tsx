import type { Search } from '../../../parts';
import { sendPage } from './screen';

export default async function Page({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Search }) {
  return sendPage((await params).id, 'invitation', searchParams);
}
