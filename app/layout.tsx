import type { Metadata } from 'next';
import { headers } from 'next/headers';
import type { ReactNode } from 'react';
import { langOf } from '@honkio/app-kit';
import { kit } from '../lib/kit';
import './app.css';

export async function generateMetadata(): Promise<Metadata> {
  return { title: kit.app.name[langOf({ headers: await headers() })], icons: await kit.branding.icons() };
}

export default async function Layout({ children }: { children: ReactNode }) {
  return (
    <html lang={langOf({ headers: await headers() })}>
      <body>{children}</body>
    </html>
  );
}
