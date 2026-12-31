import { both } from '../../lib/copy-send';
import { SIGNUP } from '../../lib/copy-signup';
import { isId } from '../../lib/events';
import { kit } from '../../lib/kit';
import { MOST_CAPACITY, MOST_DAILY, setDailyTexts, setSignup } from '../../lib/signup';
import type { Action, Outcome } from './[...action]/route';

type Say = keyof (typeof SIGNUP)['en']['said'];
const said = (key: Say) => both((lang) => SIGNUP[lang].said[key]);
const bad = (key: Say, field?: string): Outcome => ({ ok: false, text: said(key), ...(field && { field }) });
/** A whole number as typed, from 1 to `most`. */
const upTo = (text: string | undefined, most: number): number | null => (/^\d{1,6}$/.test(text ?? '') && Number(text) >= 1 && Number(text) <= most ? Number(text) : null);

/** The form that lets anyone sign up for an event. */
export const SIGNUPS: Record<string, Action> = {
  'events/signup': {
    page: (form) => (isId(form.event ?? '') ? `/events/${form.event}` : '/'),
    spot: () => 'signup',
    async work(form) {
      if (!isId(form.event ?? '') || form.capacity === undefined || form.daily === undefined) return bad('unreadable');
      const [open, typed, daily] = [form.open === 'yes', form.capacity.trim(), upTo(form.daily.trim(), MOST_DAILY)];
      const capacity = typed ? upTo(typed, MOST_CAPACITY) : null;
      if (typed && !capacity) return bad('bad_capacity', 'capacity');
      if (!daily) return bad('bad_daily', 'daily');
      // Those who sign up have to read whom the texts are from, and how to reach them.
      const { organization, contact } = await kit.branding.get();
      if (open && !(organization && contact)) return bad('needsName');
      if (!await setSignup(kit, form.event!, { open, capacity })) return { ...bad('gone'), to: '/' };
      await setDailyTexts(kit, daily);
      return { ok: true, text: said(open ? 'on' : 'off') };
    },
  },
};
