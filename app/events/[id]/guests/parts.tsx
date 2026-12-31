import type { Lang, Said } from '@honkio/app-kit';
import { KitConsent } from '@honkio/app-kit/ui';
import { COPY, count, fill, number } from '../../../../lib/copy';
import type { Guest, Headcount } from '../../../../lib/guests';
import { kit } from '../../../../lib/kit';

export function Counts({ lang, of }: { lang: Lang; of: Headcount }) {
  return <dl className="rsvp-count">{(['people', 'yes', 'no', 'silent'] as const).map((key) => <div key={key}><dt>{count(lang, key, of[key])}</dt><dd>{number(lang, of[key])}</dd></div>)}</dl>;
}

/** How a guest stands, with the number of people when a yes is for more than one. */
export const stateText = ({ state, people }: Pick<Guest, 'state' | 'people'>, lang: Lang): string =>
  (state === 'yes' && (people ?? 1) > 1 ? fill(COPY[lang].withPeople, { n: people! }) : COPY[lang][`state_${state}`]);

export { fieldFor as about } from '@honkio/app-kit/ui';

export const Languages = ({ lang }: { lang: Lang }) => <><option value="en">{COPY[lang].english}</option><option value="fr">{COPY[lang].french}</option></>;

/** Why they may be texted. */
export const Consent = ({ lang, one, refused, kept }: { lang: Lang; one?: boolean; refused: Said | null; kept?: { how: string; until: string | null } }) =>
  <KitConsent lang={lang} question={one ? COPY[lang].consentTitleOne : COPY[lang].consentTitle} refused={refused} kept={kept} today={kit.now()} />;
