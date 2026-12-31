import { consentText, KitError, langOf, requireRole, sayOnPage, showPhone, writeCsv } from '@honkio/app-kit';
import { COPY } from '../../../../lib/copy';
import { getEvent } from '../../../../lib/events';
import { listGuests } from '../../../../lib/guests';
import { kit } from '../../../../lib/kit';

/** The guest list as a CSV file, with everyone's phone: only for those who may change it. Adding the file to an event gives the same guests. */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }): Promise<Response> {
  const { id } = await params;
  try {
    const { lang } = await requireRole(kit, req, 'change');
    const [say, event] = [COPY[lang], await getEvent(kit, id)];
    if (!event) return new Response(say.notHere, { status: 404, headers: { 'content-type': 'text/plain; charset=utf-8' } });
    const guests = await listGuests(kit, id);
    // Two columns only where they are needed: a whole name under "First name" would look like a mistake.
    const apart = guests.some(({ lastName }) => lastName);
    const file = writeCsv([
      [...(apart ? [say.csv_first, say.csv_last] : [say.csv_name]), say.csv_phone, say.language, say.answer, say.csv_people, say.agreed, say.csv_optedOut],
      ...guests.map((guest) => [
        guest.name, ...(apart ? [guest.lastName ?? ''] : []), showPhone(guest.phone), guest.language === 'fr' ? say.french : say.english, say[`state_${guest.state}`],
        guest.answer === 'yes' ? String(guest.people ?? 1) : '', consentText(guest.consent, lang), guest.optedOut ? say.csv_yes : '',
      ]),
    ], lang);
    return new Response(file, {
      headers: { 'content-type': 'text/csv; charset=utf-8', 'content-disposition': `attachment; filename="${event.slug}-${say.csv_file}.csv"`, 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' },
    });
  } catch (err) {
    if (!(err instanceof KitError)) throw err;
    if (['NOT_SIGNED_IN', 'NOT_ALLOWED', 'NOT_CONFIRMED'].includes(err.code)) {
      const person = await kit.session.current(req);
      return person ? sayOnPage(kit, req, person, { back: '/', spot: 'export', ok: false, text: { en: COPY.en.said.refused, fr: COPY.fr.said.refused } }) : new Response(null, { status: 303, headers: { location: '/' } });
    }
    return new Response(err.text[langOf(req)], { status: err.status, headers: { 'content-type': 'text/plain; charset=utf-8' } });
  }
}
