import type { Lang } from '@honkio/app-kit';
import { KitField } from '@honkio/app-kit/ui';
import { linkTo } from '../../../../../lib/code';
import { LINK } from '../../../../../lib/copy-link';
import type { Guest } from '../../../../../lib/guests';
import { kit } from '../../../../../lib/kit';
import { modeOf } from '../../../../../lib/events';

/** A guest's personal link, to copy into an email. For those who may change the answer: whoever has the link can. */
export async function PersonalLink({ guest, lang }: { guest: Guest; lang: Lang }) {
  const [address, mode] = [await kit.address(), await modeOf(kit)];
  // It leads nowhere before the app has an address, and until someone who signed up has confirmed.
  if (!address || guest.state === 'unconfirmed') return null;
  const say = LINK[lang];
  return (
    <section aria-labelledby="link-title">
      <h2 id="link-title">{say.teamTitle}</h2>
      <div className="kit-form">
        <KitField id="link" label={say.teamLabel} help={mode === 'TEST' ? `${say.teamHelp} ${say.teamTest}` : say.teamHelp}>
          <input id="link" type="text" readOnly value={linkTo(address, guest.code)} aria-describedby="link-help" />
        </KitField>
      </div>
    </section>
  );
}
