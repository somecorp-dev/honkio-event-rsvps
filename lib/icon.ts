import type { AppIcon } from '@honkio/app-kit';

/** One goose from above, flying up, around 0,0. */
const GOOSE = 'M0-16C1.8-13.8 1.7-10 1.4-5.4 5.5-7.3 11.5-5.3 15.5 2 10.8-1.1 6.3-.9 2.3 2.3L1.5 5.2 3.1 9.8 0 8.3-3.1 9.8-1.5 5.2-2.3 2.3C-6.3-.9-10.8-1.1-15.5 2-11.5-5.3-5.5-7.3-1.4-5.4-1.7-10-1.8-13.8 0-16z';
/** Where each one is, how large, and in which colour. */
type Place = [x: number, y: number, size: number, colour: string];
const flock = (geese: Place[]) => geese.map(([x, y, size, colour]) => `<path d="${GOOSE}" transform="translate(${x} ${y}) scale(${size})" fill="${colour}"/>`).join('');

/**
 * Geese in a flying V: who is coming, counted. Drawn in a square of 64, in the
 * colours the kit makes of the organization's own. `small` is for a browser's
 * tab, with fewer and larger parts.
 */
export const icon: AppIcon = ({ main, second }) => ({
  full: flock([[32, 21, 0.86, second], [21.3, 35.5, 0.66, main], [42.7, 35.5, 0.66, main], [13, 48.3, 0.5, main], [51, 48.3, 0.5, main]]),
  small: flock([[32, 26, 1.45, second], [16.5, 48.5, 0.9, main], [47.5, 48.5, 0.9, main]]),
});
