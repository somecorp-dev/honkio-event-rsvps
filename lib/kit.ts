import { createKit } from '@honkio/app-kit';
import pkg from '../package.json';
import { catchUp } from './changes';
import { eraseAll } from './db';
import { hear } from './hear';
import { icon } from './icon';
import { MESSAGES } from './messages';
import { clearSignups } from './signup';

export const kit = createKit({
  // As HonkIO knows it, in its list of apps.
  id: 'event-rsvps',
  name: { en: 'Headcount', fr: 'Présences' },
  version: pkg.version,
  icon,
  messages: MESSAGES,
  onErase: eraseAll,
  onWake: clearSignups,
  onConnected: (kit, { mode }) => catchUp(kit, mode),
});

// Here, so that every copy of the app that wakes can hear.
kit.replies.on((reply) => hear(kit, reply));
