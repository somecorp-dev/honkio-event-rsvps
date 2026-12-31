import type { Db, Kit, Tx } from '@honkio/app-kit';

/** Beside the kit's own tables, which all start with honkio_kit_. Times are the kit's (kit.now), never the database's. */
const TABLES = `
create table if not exists rsvp_events (
  id uuid primary key,
  -- The end of its public page's address. Made from the title, and never changed: it may be on a poster.
  slug text not null unique,
  title text not null,
  place text not null,
  description text,
  starts_at timestamptz not null,
  time_zone text not null,
  -- The most people one guest can answer for, themselves included.
  max_party integer not null default 1 check (max_party between 1 and 20),
  remind_days integer not null default 1 check (remind_days between 0 and 3),
  -- On the clock of the event's time zone, such as 10:00.
  remind_time text not null default '10:00' check (remind_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  -- Texts without the accents that make them cost more.
  plain_letters boolean not null default false,
  -- This event's own invitation, {"en": …, "fr": …}, in place of the one on the settings page.
  invitation jsonb,
  signup_open boolean not null default false,
  capacity integer check (capacity > 0),
  -- Raised with each change of the title, place, start or zone: what guests are told.
  version integer not null default 1,
  -- In which version each of these last changed, {"title": …, "place": …, "when": …}.
  changed_in jsonb,
  cancelled_at timestamptz,
  created_at timestamptz not null
);
-- Every page address there ever was, that of a deleted event too: the next event of that name must not open from an old poster.
create table if not exists rsvp_slugs (
  slug text primary key
);
create table if not exists rsvp_guests (
  -- Also the id of their contact in the kit.
  id uuid primary key,
  event_id uuid not null references rsvp_events (id) on delete cascade,
  -- Someone who signed up while the app was in test mode is there in test mode only. Null: in both.
  only_mode text check (only_mode in ('LIVE', 'TEST')),
  source text not null check (source in ('list', 'signup')),
  -- What the texts say: the first name when the last one is apart, and else the name as it was given.
  name text not null,
  last_name text,
  -- As +16135550123.
  phone text not null,
  language text not null check (language in ('en', 'fr')),
  -- Why they may be texted, as the kit takes it (TextConsent).
  consent jsonb not null,
  -- The end of their personal link.
  code text not null unique,
  created_at timestamptz not null
);
create index if not exists rsvp_guests_event on rsvp_guests (event_id);
create index if not exists rsvp_guests_phone on rsvp_guests (phone);
-- What was asked and answered. By mode: an answer made up in test mode is nobody's real one.
create table if not exists rsvp_answers (
  -- Names their texts, <message>:<this id>:<number>, so it goes with the guest and the mode.
  id uuid not null default gen_random_uuid() unique,
  mode text not null check (mode in ('LIVE', 'TEST')),
  guest_id uuid not null references rsvp_guests (id) on delete cascade,
  invited_at timestamptz,
  -- A key once used can't be used again, so an invitation taken back and sent again is the next number. So is a reminder.
  invite_no integer not null default 0,
  asked_again_at timestamptz,
  answer text check (answer in ('yes', 'no')),
  -- How many a yes is for, themselves included. For a sign-up, the number from the form until they confirm. Kept with a no.
  -- Null while nobody has said, which counts as one: an older "YES 3" can still come in.
  people integer check (people > 0),
  answered_at timestamptz,
  via text check (via in ('text', 'link', 'team')),
  -- When someone who signed up themselves replied YES.
  confirmed_at timestamptz,
  -- How many answers to their answers went out.
  thanks integer not null default 0,
  -- The version their newest text is of, on its way or gone: one that waits with an older one is written again. Who knows of it is told_by's to say.
  told_version integer,
  -- What each text to them tells, and what they answered on their own page (ToldBy in lib/knows.ts).
  told_by jsonb not null default '{}',
  reminder_no integer not null default 0,
  reminder_at timestamptz,
  -- The event as that reminder tells of it. Null for no reminder.
  reminder_of jsonb,
  primary key (mode, guest_id)
);
-- For a database that an earlier version of the app made. Only where a column is missing: altering a table waits for whoever reads it.
do $$ begin
  if not exists (select 1 from pg_attribute where attrelid = 'rsvp_events'::regclass and attname = 'changed_in') then
    alter table rsvp_events add column if not exists changed_in jsonb;
  end if;
  if not exists (select 1 from pg_attribute where attrelid = 'rsvp_answers'::regclass and attname = 'told_by') then
    alter table rsvp_answers add column if not exists told_by jsonb not null default '{}';
    -- What their texts told is not known any more.
    update rsvp_answers set told_by = '{"before": 0}' where told_version is not null or answer is not null;
  end if;
end $$;
create index if not exists rsvp_answers_guest on rsvp_answers (guest_id);
-- Each press that sent invitations or asked again, by the page it was pressed on: a second press of the same page is told the same.
create table if not exists rsvp_sends (
  form uuid not null,
  event_id uuid not null references rsvp_events (id) on delete cascade,
  mode text not null check (mode in ('LIVE', 'TEST')),
  message text not null check (message in ('invitation', 'again')),
  version integer not null,
  sent integer not null,
  now integer not null,
  last timestamptz not null,
  primary key (event_id, mode, message, form)
);
-- Phones that were texted from the public page not long ago, as marks from which nobody can read them (kit.mark). And for as long, by the id
-- of an answer alone: which sign-up became part of whom, and which number of people a dropped one was for.
create table if not exists rsvp_marks (
  mark text primary key,
  at timestamptz not null
);
-- Some hosts, Supabase among them, give a public user every table that has no row level security. With it on and no policy, only the
-- owner can: the user in DATABASE_URL, who made them. Whichever tables there are, and only where it is off: it waits for whoever reads them.
do $$ declare name text; begin
  for name in select relname from pg_class where relkind = 'r' and relnamespace = current_schema()::regnamespace and relname like 'rsvp\\_%' and not relrowsecurity order by relname loop
    execute format('alter table %I enable row level security', name);
  end loop;
end $$;`;

/** Two copies of the app can start at once, and "if not exists" alone lets both try. */
async function makeTables(tx: Tx): Promise<void> {
  await tx.lock('rsvp tables');
  await tx.query(TABLES);
}

const made = new WeakMap<Kit, Promise<void>>();

/** The kit's database, once the app's own tables are there. */
export async function tables(kit: Kit): Promise<Db> {
  if (!made.has(kit)) {
    made.set(kit, kit.db.tx(makeTables).catch((err: unknown) => {
      made.delete(kit);
      throw err;
    }));
  }
  await made.get(kit);
  return kit.db;
}

/** With the kit's own data, or not at all. */
export async function eraseAll(tx: Tx): Promise<void> {
  // An app whose first page was never opened has none yet.
  await makeTables(tx);
  await tx.query('delete from rsvp_events');
  await tx.query('delete from rsvp_slugs');
  await tx.query('delete from rsvp_marks');
}
