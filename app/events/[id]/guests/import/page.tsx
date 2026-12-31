import { type Column, type Lang, type List, type Problem, type Row, type Said, showPhone, textDayAndTime } from '@honkio/app-kit';
import { KitField } from '@honkio/app-kit/ui';
import type { ReactNode } from 'react';
import { COPY, count, fill, quoted } from '../../../../../lib/copy';
import { getEvent, type Event } from '../../../../../lib/events';
import { aboutIn, fullName, listIn, problemsIn, rowsIn, sortRows } from '../../../../../lib/guests';
import { kit } from '../../../../../lib/kit';
import { CHECK, Link, Nothing, Notice, teamPage, type Search } from '../../../../parts';
import { about, Consent, Languages } from '../parts';

/** So many rows, or groups of them, are shown. The rest is a number. */
const SHOWN = 20;

/** A pasted list or a file, and then, with what the app has read, the question how they agreed. */
export default async function Page({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Search & Promise<{ read?: string }> }) {
  const [{ id }, { read: asked }] = await Promise.all([params, searchParams]);
  return teamPage(`/events/${id}/guests/import`, searchParams, async ({ lang, mayChange, refused }) => {
    const [say, event] = [COPY[lang], await getEvent(kit, id)];
    if (!event) return <Nothing lang={lang} />;
    if (!mayChange) return <><h1>{say.listTitle}</h1><p className="kit-lead">{say.lookOnlyGuests}</p></>;
    const read = refused(CHECK);
    // Only the list this address is about: without one, the page is for the next list.
    if (read?.typed && read.typed.event === id && read.typed.form === asked) {
      const { sheet, rows } = read.typed;
      const list = sheet === undefined ? null : listIn(sheet);
      if (list) return <Choose lang={lang} event={event} read={read} list={list} />;
      const found = rows === '[]' ? [] : rowsIn(rows ?? '');
      return found ? <Check lang={lang} event={event} read={read} rows={found} /> : <><Notice as="bad">{say.said.unreadable}</Notice><h1>{say.listTitle}</h1><Again lang={lang} event={id} /></>;
    }
    return (
      <>
        <p style={{ marginBottom: '0.5rem' }}><Link to={`/events/${id}/guests`}>{say.toGuests}</Link></p>
        <h1>{say.listTitle}</h1>
        <p className="kit-lead"><bdi>{event.title}</bdi></p>
        <section><ListForm lang={lang} event={id} refused={refused(`list:${id}`)} /></section>
      </>
    );
  });
}

/** `list` alone: to correct what was pasted. The event is in the address too, for a file that is too big to read the form. */
function ListForm({ lang, event, refused, list }: { lang: Lang; event: string; refused: Said | null; list?: string }) {
  const say = COPY[lang];
  return (
    <form method="post" action={`/team/guests/read?event=${event}`} encType="multipart/form-data" className="kit-form">
      <KitField id="list" label={say.paste} help={say.pasteHelp}>
        <textarea {...about(refused, 'list')} rows={8} autoComplete="off" spellCheck={false} placeholder={say.pasteExample} defaultValue={list ?? refused?.typed?.list} />
      </KitField>
      {list === undefined && <KitField id="file" label={say.file} help={say.fileHelp}><input {...about(refused, 'file')} type="file" accept=".csv,.tsv,.txt,text/csv,text/plain" /></KitField>}
      <div>
        <p className="kit-help">{say.checkHelp}</p>
        <div className="kit-actions"><button className={list === undefined ? 'kit-button' : 'kit-button kit-button-quiet'}>{say.check}</button></div>
      </div>
    </form>
  );
}

const Again = ({ lang, event }: { lang: Lang; event: string }) => <p className="kit-actions"><a className="kit-button" href={`/events/${event}/guests/import`}>{COPY[lang].startAgain}</a></p>;

/** The start of both pages before a list is saved. */
const Top = ({ lang, event, title }: { lang: Lang; event: Event; title: string }) => (
  <>
    <p style={{ marginBottom: '0.5rem' }}><Link to={`/events/${event.id}/guests`}>{COPY[lang].toGuests}</Link></p>
    <h1>{title}</h1>
    <p className="kit-lead"><bdi>{event.title}</bdi></p>
  </>
);

/** Columns as the file names them, up to SHOWN: “Cell” and “Notes”, and column C for one without a heading. */
function columnsText(lang: Lang, columns: readonly Column[]): string {
  const more = columns.length - SHOWN;
  const names = columns.slice(0, SHOWN).map(({ letter, heading }) => (heading ? quoted(lang, heading) : fill(COPY[lang].column, { letter })));
  return new Intl.ListFormat(`${lang}-CA`).format([...names, ...(more > 0 ? [count(lang, 'andMore', more)] : [])]);
}

/** Whose phones are these? Nothing is chosen beforehand: a parent or an emergency contact never agreed to be texted. */
function Choose({ lang, event, read, list }: { lang: Lang; event: Event; read: Said; list: List }) {
  const say = COPY[lang];
  const bad = read.field === 'phones';
  const nameOf = ({ letter, heading }: Column) => {
    const column = fill(say.column, { letter });
    return !heading ? column.replace(/^./, (first) => first.toUpperCase()) : list.phones.filter((one) => one.heading === heading).length > 1 ? `${heading} (${column})` : heading;
  };
  return (
    <>
      <Notice as={bad ? 'bad' : 'note'}>{read.text[lang]}</Notice>
      <Top lang={lang} event={event} title={say.phonesTitle} />
      <section>
        <form method="post" action="/team/guests/phones" encType="multipart/form-data" className="kit-form">
          <input type="hidden" name="event" value={event.id} />
          <input type="hidden" name="form" value={read.typed!.form} />
          <input type="hidden" name="sheet" value={read.typed!.sheet} />
          {read.typed!.list && <input type="hidden" name="list" value={read.typed!.list} />}
          <fieldset className="kit-question" aria-describedby="phones-help">
            <legend>{say.phonesQuestion}</legend>
            <p className="kit-help" id="phones-help">{say.phonesHelp}</p>
            {list.phones.map((column, i) => (
              <label key={column.letter} className="kit-check">
                <input type="radio" name="phones" value={i} required aria-describedby={bad ? 'said' : undefined} />
                <span><strong><bdi>{nameOf(column)}</bdi>{say.colon}</strong> <bdi>{column.example}</bdi></span>
              </label>
            ))}
            {list.empty.length > 0 && <p className="kit-help">{fill(say.emptyColumns, { columns: columnsText(lang, list.empty) })}</p>}
          </fieldset>
          <div className="kit-actions" style={{ marginTop: 0 }}>
            <button className="kit-button">{say.phonesButton}</button>
            <a className="kit-button kit-button-quiet" href={`/events/${event.id}/guests/import`}>{say.startAgain}</a>
          </div>
        </form>
      </section>
    </>
  );
}

/** What was read, before any of it is saved: the rows go back with the form, the same ones that are shown here. */
async function Check({ lang, event, read, rows }: { lang: Lang; event: Event; read: Said; rows: Row[] }) {
  const [say, typed] = [COPY[lang], read.typed!];
  const [problems, columns] = [problemsIn(typed.problems ?? ''), aboutIn(typed.about ?? '')];
  const { fresh, already, twice, phones } = await sortRows(kit, event.id, rows);
  const groups = [...Map.groupBy(fresh, ({ phone }) => phone)];
  const repeated = groups.filter(([, same]) => same.length > 1);
  const listed = groups.filter(([phone]) => phones.has(phone));
  const codes = (['phone', 'name', 'language', 'scientific'] as const).map((code) => [code, problems.filter((problem) => problem.code === code)] as const).filter(([, found]) => found.length > 0)
    .sort(([, a], [, b]) => a[0]!.line - b[0]!.line);
  const rest = (n: number) => n > SHOWN && <p className="kit-help">{count(lang, 'andMore', n - SHOWN)}</p>;
  return (
    <>
      {fresh.length === 0 ? <Notice as="note">{already.length > 0 && problems.length === 0 ? say.said.all_listed : say.nobodyToAdd}</Notice>
        : <Notice as={read.field === undefined ? 'note' : 'bad'}>{read.text[lang]}</Notice>}
      <Top lang={lang} event={event} title={say.checkTitle} />
      {columns?.phone && (
        <p className="kit-help" style={{ marginTop: '0.5rem' }}>
          {fill(say.phonesFrom, { column: columnsText(lang, [columns.phone]) })}
          {columns.unused.length > 0 && ` ${fill(count(lang, 'notUsed', columns.unused.length), { columns: columnsText(lang, columns.unused) })}`}
        </p>
      )}
      {columns && columns.skipped.length > 0 && (
        <section aria-labelledby="above">
          <h2 id="above">{say.above}</h2>
          <ul className="kit-notes">{columns.skipped.map((row) => <li key={row.line}><strong>{rowsText(lang, [row])}{say.colon}</strong> <bdi>{row.text}</bdi></li>)}</ul>
        </section>
      )}
      {problems.length > 0 && (
        <section aria-labelledby="left">
          <h2 id="left">{count(lang, 'left', problems.length)}</h2>
          <ul className="kit-notes">{codes.map(([code, found]) => <li key={code}><strong>{rowsText(lang, found)}{say.colon}</strong> {say[`problem_${code}`]}</li>)}</ul>
          {(fresh.length > 0 || rows.length === 0) && <p className="kit-help" style={{ marginTop: '1rem' }}>{rows.length > 0 ? say.leftHelp : say.leftAll}</p>}
        </section>
      )}
      {typed.list && problems.length > 0 && <section aria-labelledby="correct"><h2 id="correct">{say.correct}</h2><ListForm lang={lang} event={event.id} refused={null} list={typed.list} /></section>}
      {([['already', already, say.alreadyHelp], ['twice', twice, say.twiceHelp]] as const).map(([key, found, help]) => found.length > 0 && (
        <section key={key} aria-labelledby={key}>
          <h2 id={key}>{count(lang, key, found.length)}</h2>
          <p style={{ maxWidth: '46rem' }}><strong>{rowsText(lang, found)}{say.colon}</strong> {help}</p>
        </section>
      ))}
      {fresh.length === 0 ? <Again lang={lang} event={event.id} /> : (
        <>
          {repeated.length > 0 && (
            <section aria-labelledby="repeated">
              <h2 id="repeated">{say.repeated}</h2>
              <ul className="kit-notes">{repeated.slice(0, SHOWN).map(([phone, same]) => <li key={phone}><strong>{showPhone(phone)}{say.colon}</strong> {rowsText(lang, same)}</li>)}</ul>
              {rest(repeated.length)}
              <p className="kit-help" style={{ marginTop: '0.5rem' }}>{say.repeatedHelp}</p>
            </section>
          )}
          {listed.length > 0 && (
            <section aria-labelledby="listed">
              <h2 id="listed">{say.listed}</h2>
              <ul className="kit-notes">{listed.slice(0, SHOWN).map(([phone, same]) => <li key={phone}><strong>{showPhone(phone)}</strong>, <bdi>{phones.get(phone)![0]}</bdi>{say.colon} {rowsText(lang, same)}</li>)}</ul>
              {rest(listed.length)}
              <p className="kit-help" style={{ marginTop: '0.5rem' }}>{say.repeatedHelp}</p>
            </section>
          )}
          <section aria-labelledby="read">
            <h2 id="read">{count(lang, 'read', fresh.length)}</h2>
            <FirstText lang={lang} event={event} first={fresh[0]!} />
            <table className="kit-rows" style={{ marginTop: '1.5rem' }}>
              <thead><tr><th scope="col">{say.row}</th><th scope="col">{say.name}</th><th scope="col">{say.phone}</th><th scope="col">{say.language}</th></tr></thead>
              <tbody>
                {fresh.slice(0, SHOWN).map((row) => (
                  <tr key={row.line}><td>{row.line}</td><td><bdi>{fullName(row)}</bdi></td><td>{showPhone(row.phone)}</td><td>{row.language && (row.language === 'fr' ? say.french : say.english)}</td></tr>
                ))}
              </tbody>
            </table>
            {rest(fresh.length)}
          </section>
          <section>
            <form method="post" action="/team/guests/import" encType="multipart/form-data" className="kit-form">
              <input type="hidden" name="event" value={event.id} />
              <input type="hidden" name="form" value={typed.form} />
              <input type="hidden" name="rows" value={typed.rows} />
              <input type="hidden" name="problems" value={typed.problems} />
              {typed.about && <input type="hidden" name="about" value={typed.about} />}
              {fresh.some(({ language }) => !language)
                ? <KitField id="language" label={say.someLanguage}><select {...about(read, 'language', false)} defaultValue={typed.language ?? lang}><Languages lang={lang} /></select></KitField>
                : <input type="hidden" name="language" value={lang} />}
              <Consent lang={lang} refused={read} />
              <div className="kit-actions" style={{ marginTop: 0 }}>
                <button className="kit-button">{count(lang, 'addAll', fresh.length)}</button>
                <a className="kit-button kit-button-quiet" href={`/events/${event.id}/guests/import`}>{say.startAgain}</a>
              </div>
            </form>
          </section>
        </>
      )}
    </>
  );
}

/** "Rows 2, 5 and 9", by the numbers the spreadsheet shows. */
function rowsText(lang: Lang, found: readonly Pick<Row | Problem, 'line'>[]): string {
  const more = found.length - SHOWN;
  const rows = [...found.slice(0, SHOWN).map(({ line }) => String(line)), ...(more > 0 ? [count(lang, 'andMore', more)] : [])];
  return fill(COPY[lang][found.length === 1 ? 'rows_one' : 'rows_other'], { rows: new Intl.ListFormat(`${lang}-CA`).format(rows) });
}

/** The first guest's own invitation: columns that changed places, and letters that were read wrong, are seen here. */
async function FirstText({ lang, event, first }: { lang: Lang; event: Event; first: Row }): Promise<ReactNode> {
  const [say, theirs] = [COPY[lang], first.language ?? lang];
  const { text } = await kit.wording.render('invitation', theirs, {
    name: first.name, event: event.title, ...textDayAndTime(event.startsAt, event.timeZone, theirs), place: event.place, people: '', link: `${await kit.address() ?? ''}/r/…`,
  }, { plain: event.plainLetters, ...(event.invitation && { wording: event.invitation }) });
  return (
    <div className="kit-said">
      <p>{fill(say.firstText, { name: fullName(first) })}</p>
      <p className="kit-bubble" lang={theirs}>{text}</p>
      <p className="kit-help">{say.firstTextHelp}</p>
    </div>
  );
}
