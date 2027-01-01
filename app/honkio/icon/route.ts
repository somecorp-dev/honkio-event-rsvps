import { iconRoute } from '@honkio/app-kit';
import { ImageResponse } from 'next/og';
import { kit } from '../../../lib/kit';

/** The app's icon, in the organization's colour. */
export const GET = iconRoute(kit, ImageResponse);
