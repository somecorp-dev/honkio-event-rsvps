import { type Lang, type Said, TIME_ZONES } from '@honkio/app-kit';
import { KitField } from '@honkio/app-kit/ui';
import type { InputHTMLAttributes } from 'react';
import { COPY } from '../../lib/copy';
import { LONGEST_DESCRIPTION, MOST_PEOPLE } from '../../lib/events';
import { LONGEST_PLACE, LONGEST_TITLE } from '../../lib/messages';

/**
 * An event's fields, for a new one and for a change. `saved` is what they hold
 * at first, by name, and what was typed in a refused form goes before it.
 * Without JavaScript or a browser's own checks it still works: lib/events.ts
 * (EventInput) reads each of them again.
 */
export function EventForm({ lang, action, fields, saved, refused, back }: {
  lang: Lang; action: string; fields: Record<string, string>; saved: Record<string, string>; refused: Said | null; back: string;
}) {
  const say = COPY[lang];
  const valueOf = (name: string) => refused?.typed?.[name] ?? saved[name];
  /** The sentence at the top says what is wrong, and the field points at it. */
  const about = (name: string, help?: boolean) => {
    const bad = refused?.field === name;
    return { id: name, name, 'aria-invalid': bad || undefined, 'aria-describedby': [bad && 'said', help && `${name}-help`].filter(Boolean).join(' ') || undefined };
  };
  const input = (name: string, label: string, help: string | undefined, rest: InputHTMLAttributes<HTMLInputElement>) => (
    <KitField id={name} label={label} help={help}><input {...about(name, Boolean(help))} autoComplete="off" defaultValue={valueOf(name)} required {...rest} /></KitField>
  );
  /** A choice that isn't in the list any more, or never was, shows as the saved one. */
  const chosen = (name: string, among: Record<string, string>) => { const typed = valueOf(name) ?? ''; return Object.hasOwn(among, typed) ? typed : saved[name]; };
  const list = (name: string, label: string, help: string | undefined, among: Record<string, string>) => (
    <KitField id={name} label={label} help={help}>
      <select {...about(name, Boolean(help))} defaultValue={chosen(name, among)}>{Object.entries(among).map(([value, text]) => <option key={value} value={value}>{text}</option>)}</select>
    </KitField>
  );
  const zones = Object.fromEntries(Object.entries(TIME_ZONES).map(([zone, name]) => [zone, name[lang][0]!.toUpperCase() + name[lang].slice(1)]));
  const days = { 0: say.remindDay_0, 1: say.remindDay_1, 2: say.remindDay_2, 3: say.remindDay_3 };
  return (
    <section>
      <form method="post" action={action} className="kit-form">
        {Object.entries(fields).map(([name, value]) => <input key={name} type="hidden" name={name} value={value} />)}
        {input('title', say.title, say.titleHelp, { type: 'text', maxLength: LONGEST_TITLE })}
        {input('place', say.place, say.placeHelp, { type: 'text', maxLength: LONGEST_PLACE })}
        {input('when', say.startsAt, undefined, { type: 'datetime-local' })}
        {list('time_zone', say.timeZone, undefined, zones)}
        <KitField id="description" label={say.descriptionLabel} help={say.descriptionHelp}>
          <textarea {...about('description', true)} rows={4} maxLength={LONGEST_DESCRIPTION} defaultValue={valueOf('description')} />
        </KitField>
        {input('max_party', say.maxParty, say.maxPartyHelp, { type: 'number', min: 1, max: MOST_PEOPLE, step: 1 })}
        {list('remind_days', say.remindDays, say.remindDaysHelp, days)}
        {input('remind_time', say.remindTime, undefined, { type: 'time' })}
        <div className="kit-actions">
          <button className="kit-button">{say.save}</button>
          <a className="kit-button kit-button-quiet" href={back}>{say.cancel}</a>
        </div>
      </form>
    </section>
  );
}
