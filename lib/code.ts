import { randomInt } from 'node:crypto';

/** Without the letters and digits that look alike: 0 and o, 1, i and l. */
const LETTERS = '23456789abcdefghjkmnpqrstuvwxyz';

/** What a guest's personal link ends with: nobody can guess one (over 59 bits), and it can be read out on the phone. */
export const newCode = (): string => Array.from({ length: 12 }, () => LETTERS[randomInt(LETTERS.length)]).join('');

/** A guest's own page. `address` is the app's (kit.address). */
export const linkTo = (address: string, code: string): string => `${address}/r/${code}`;

/** Whether newCode could have made it. */
export const isCode = (text: string): boolean => text.length === 12 && [...text].every((letter) => LETTERS.includes(letter));
