/**
 * The name on the public form. Whoever types it may be a stranger with another
 * person's phone, so it is a name and has no room for a message.
 */
import { clean, LONGEST_NAME } from '@honkio/app-kit';

/** All that a text says is the first word. */
const LONGEST_FIRST = 30;

/** A word is in one of them: letters of another look like it, and are not. */
const SCRIPTS = [
  ...['Latin', 'Greek', 'Cyrillic', 'Arabic', 'Hebrew', 'Armenian', 'Georgian', 'Ethiopic', 'Devanagari', 'Bengali', 'Gurmukhi', 'Gujarati', 'Tamil', 'Telugu', 'Kannada',
    'Malayalam', 'Sinhala', 'Thai', 'Lao', 'Khmer', 'Myanmar', 'Hangul', 'Canadian_Aboriginal'].map((script) => `\\p{Script=${script}}`),
  // One name can have all three.
  '\\p{Script=Han}\\p{Script=Hiragana}\\p{Script=Katakana}',
];
/** Letters that look like ! | · and the like, and those that only change another letter. 々 repeats the letter before it, in Japanese names. */
const NO_LETTER = /[\u01c0-\u01c3\ua78f\u1100-\u11ff\u1427\ua960-\ua97f\ud7b0-\ud7ff]|(?!々)\p{Lm}/u;

/** Letters with one apostrophe among them at most, a full stop at the end of a short form, and up to two hyphens: D'Arcy-Smith, J.-F., Jr. */
const WORDS = SCRIPTS.map((letters) => {
  // A vowel sign or a mark of a script's own is part of its letters. Loose accents belong to none.
  const some = `(?:(?=[\\p{L}\\p{M}])[${letters}])+`;
  const part = `${some}(?:['’]${some})?\\.?`;
  return new RegExp(`^(?!\\p{M})(?!.*['’].*['’])${part}(?:-${part}){0,2}$`, 'u');
});
const isWord = (word: string): boolean => !NO_LETTER.test(word) && WORDS.some((letters) => letters.test(word));

/** The first word, and the others apart. Null for what is no name. */
export function nameIn(typed: string): { name: string; lastName: string | null } | null {
  const whole = clean(typed);
  // Letters written wide, in a circle or as one sign for several become others here.
  if (whole.length > LONGEST_NAME || whole.normalize('NFKC') !== whole) return null;
  const [first = '', ...rest] = whole.split(' ');
  if (first.length > LONGEST_FIRST || ![first, ...rest].every(isWord)) return null;
  return { name: first.replaceAll('.', ''), lastName: rest.join(' ') || null };
}
