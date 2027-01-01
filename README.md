# Headcount: event RSVPs by text

Invite guests by text, see who is coming and how many, and answer each of them. A free app that you run on your own hosting and connect to your [HonkIO](https://honkio.ca) account. English and French, for you and for your guests.

It is for people who run events for guests they know: open houses, client evenings, member meetings, staff and school events, weddings.

![An event’s page: how many people are coming, who can’t, and who has not answered yet](https://honkio.ca/flock/event-rsvps/event-computer-en.webp)

![The guest list, with each guest’s answer and how many people they bring](https://honkio.ca/flock/event-rsvps/guests-computer-en.webp)

The people, organizations and numbers in the pictures are made up. [See more pictures, a short clip and what it costs](https://honkio.ca/flock/event-rsvps), or [read about it in French](https://honkio.ca/fr/flock/event-rsvps).

## What it does

- **Events.** Several can run at once. Each has a title, a place, a start, a time zone, and how many people one guest can answer for (1 to 20). You can copy an event.
- **Guests.** Add one, paste rows or upload a CSV file. You see which rows are wrong, and why, before anything is saved. For each guest you record why you may text them.
- **Invitations.** You see the number of texts, the price and how long they take before you press send. You can ask again, once, those who have not answered.
- **Answers.** A guest replies YES, NO or YES 3 (three people in all). "oui pour 3" and "yes, 3 of us" are read too. Anything unclear is listed under "Needs a look" for you.
- **Personal link.** Each guest has their own web page for one event, where they can change their answer until it starts. You can put it in a text, or copy it into an email.
- **Public sign-up.** Off until you turn it on for an event. Someone who signs up gets one text and nothing more until they reply YES.
- **Reminders and changes.** Those who are coming get one reminder. If the event moves or is cancelled, you choose whether to tell your guests.

You need a HonkIO account. To text real phones the app has to be at an address that starts with `https://`, and your HonkIO account needs a phone number and money in its balance. HonkIO's test mode is free and texts nobody.

## Your copy, your responsibility

You run this app on hosting you choose. HonkIO does not host, run, monitor or update your copy, and cannot reach its database. Its security, settings, updates, backups, who can use it, the guest list in it and the texts it sends are yours to look after.

We work to make the app secure, but cannot promise that it has no errors or vulnerabilities. It comes "as is", without warranty, under the [MIT license](LICENSE). To connect it in live mode you also accept the "Self-hosted apps" section of the [HonkIO Terms](https://honkio.ca/en/legal/terms).

The app's Status page says when a newer version is out, and when yours has a known security problem. Found a problem yourself? Write to security@honkio.ca.

## Which way to run it

| | Good for | Where your guest list is kept |
| --- | --- | --- |
| [Docker](#with-docker) | Trying it, or a server you already have | On that computer |
| [DigitalOcean](#on-digitalocean-in-toronto) | A hosted app that stays on | In the database you create in Toronto |
| [Vercel](#on-vercel-in-montréal) | If you already use Vercel | In the database you choose |

Docker and DigitalOcean use the official image, [`honkio/event-rsvps`](https://hub.docker.com/r/honkio/event-rsvps). It runs on Intel, AMD and ARM. The same image is at `ghcr.io/somecorp-dev/event-rsvps`. For Vercel you need a copy of the source.

## With Docker

You need [Docker](https://docs.docker.com/engine/install/) 25 or newer, with Compose 2.24 or newer, and a terminal. There are two setups:

- **[With https](docker/https.yml)**, for a server of your own that has nothing else on ports 80 and 443. The app, its database, and Caddy, which gets the https certificate by itself.
- **[Plain](docker/plain.yml)**, to try it on your computer, or behind a proxy, NAS or panel you already have. The app and its database.

In both, only the app can reach the database, its password is random, and the app can't change its own files.

### On a server, with https

1. At your domain's DNS, point a name such as `rsvp.example.com` to your server with an **A** record. Don't add an AAAA (IPv6) record: Docker would hide the addresses of visitors who come that way, and the app's limits would count them all as one. Let ports 80 and 443 through the server's firewall.
2. On the server, make a folder and get the setup:
   ```sh
   mkdir event-rsvps && cd event-rsvps
   curl -fsSL https://raw.githubusercontent.com/somecorp-dev/honkio-event-rsvps/main/docker/https.yml -o compose.yml
   ```
3. Make the secrets. Put your own name in place of `rsvp.example.com`:
   ```sh
   [ -e .env ] || (umask 077; printf 'DOMAIN=%s\nAPP_SECRET=%s\nDB_PASSWORD=%s\n' rsvp.example.com "$(openssl rand -hex 32)" "$(openssl rand -hex 24)" > .env)
   ```
   **Keep a copy of the `.env` file somewhere safe.** Whoever has the app secret can set up, connect and erase the app. With another secret the app has to be connected again.
4. Start it:
   ```sh
   docker compose up -d
   ```
5. Open your name in a browser, with `https://`. Enter the app secret (`grep APP_SECRET .env` shows it), then press "Set up and connect". On HonkIO, an owner or admin of the account chooses test or live mode and approves.
6. Sign in with HonkIO and create your first event.

If the page doesn't open, `docker compose logs caddy` says why there is no certificate. Usually the name doesn't point to the server yet, or port 80 is closed.

### On your computer, or behind your own proxy

1. Make a folder and get the setup:
   ```sh
   mkdir event-rsvps && cd event-rsvps
   curl -fsSL https://raw.githubusercontent.com/somecorp-dev/honkio-event-rsvps/main/docker/plain.yml -o compose.yml
   ```
2. Make the secrets, and keep a copy of the `.env` file somewhere safe:
   ```sh
   [ -e .env ] || (umask 077; printf 'APP_SECRET=%s\nDB_PASSWORD=%s\n' "$(openssl rand -hex 32)" "$(openssl rand -hex 24)" > .env)
   ```
3. Start it with `docker compose up -d`, and open http://localhost:3000. If port 3000 is taken, add a line such as `PORT=3010` to `.env`.

`http://localhost` works in test mode only. To go live, your proxy has to add https in front of that port, on a name of its own. Open the app at that address and set it up there. The proxy has to pass on the `Host` the browser asked for and add the visitor's address at the end of `X-Forwarded-For`, as most do. [The kit's notes](https://www.npmjs.com/package/@honkio/app-kit#behind-a-proxy) say more.

### Update

The app's Status page says when a newer version is out. [Back up](#back-up) first, then, in the folder with `compose.yml`:

```sh
docker compose pull && docker compose up -d
```

Do this once a month even without a new version: the image is rebuilt with fixes to the system under the app. The setups use the tag `1`, which gets every new version that needs nothing else from you. `1.0.0` stays on that version of the app, and also gets those rebuilds.

### Stop or remove

`docker compose down` stops it. Your events and guests are kept. **`docker compose down -v` deletes them.** Disconnect the app on its **Connection** page before you remove it for good.

### Build the image yourself

From the top folder of the source, then use either setup with it:

```sh
docker build -t honkio/event-rsvps:1 .
```

## On DigitalOcean in Toronto

**These steps are not tried on a real account yet.** They follow DigitalOcean's documentation. DigitalOcean charges you for the app and for the database: see its price list.

### With the button

[Deploy to DigitalOcean](https://cloud.digitalocean.com/apps/new?repo=https://github.com/somecorp-dev/honkio-event-rsvps/tree/main)

1. Press it and sign in. DigitalOcean shows the app and a small database, both in Toronto.
2. Give `APP_SECRET` a value: at least 32 random characters, such as what `openssl rand -hex 32` prints. Keep a copy. Then create the app.
3. Open the app at the `https://` address DigitalOcean shows, set it up with the secret and connect it.

That database is DigitalOcean's development kind, for trying things out. Before you count on the app, open the database in the app's settings and upgrade it to a managed one: what is in it comes along.

### With a managed database from the start

1. In DigitalOcean, open **Databases** and create a **PostgreSQL 17** cluster named `event-rsvps-db` in the **Toronto (TOR1)** data centre.
2. Install DigitalOcean's command line tool, [`doctl`](https://docs.digitalocean.com/reference/doctl/how-to/install/), and sign it in with `doctl auth init`. Then get the file [`.do/app.yaml`](.do/app.yaml) and create the app:
   ```sh
   curl -fsSL https://raw.githubusercontent.com/somecorp-dev/honkio-event-rsvps/main/.do/app.yaml -o app.yaml
   doctl apps create --spec app.yaml
   ```
3. Make a secret with `openssl rand -hex 32` and keep a copy of it. In the control panel, open the app, then **Settings**, then the environment variables of the `web` part. Add `APP_SECRET`, tick **Encrypt**, and save. The app deploys again. (If you later apply the file again with `doctl apps update`, check that `APP_SECRET` is still there.)
4. In the database cluster's network settings, add the app as a trusted source, so that nothing else can reach the database.
5. Open the app at the `https://` address DigitalOcean shows, set it up with the secret and connect it. If you want your own web name, add it in DigitalOcean **before** this step.

**To update:** press **Deploy** in the app's control panel, once a month and when the app's Status page says so. DigitalOcean then gets the newest version. It doesn't do so by itself.

With the database in Toronto, your guest list is stored in Canada.

## On Vercel in Montréal

**These steps are not tried on a real account yet.** They follow Vercel's documentation.

You need:
- a Vercel **Pro** plan. The app needs a timer that runs every minute, and on the free Hobby plan the deployment is refused.
- a Postgres database, in or near Montréal. The button below lets you create one, and it is where your guest list is kept. Supabase has a region in Canada; Neon has none.

1. Press [Deploy to Vercel](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2Fsomecorp-dev%2Fhonkio-event-rsvps&project-name=honkio-event-rsvps&repository-name=honkio-event-rsvps&env=APP_SECRET&envDescription=At%20least%2032%20random%20characters.%20Keep%20a%20copy.&envLink=https%3A%2F%2Fgithub.com%2Fsomecorp-dev%2Fhonkio-event-rsvps%23on-vercel-in-montr%C3%A9al&products=%5B%7B%22type%22%3A%22integration%22%2C%22group%22%3A%22postgres%22%7D%5D). It puts a copy of the app in your GitHub account and lets you create a database. Or copy [the app's repository](https://github.com/somecorp-dev/honkio-event-rsvps) yourself and import it in Vercel.
2. Give `APP_SECRET` a value (from `openssl rand -hex 32`; keep a copy). A database you create with the button sets its own address. For one of your own, add that address as `DATABASE_URL`. If your database host gives a CA certificate, add its text as `DATABASE_CA_CERT`. For a small database, end the address with `?sslmode=require&max=2`, or `&max=2` if it already has a `?`.
3. Deploy. The file `vercel.json` has the rest: the app runs in Montréal (`yul1`), and a timer opens `/honkio/wake` every minute, because on Vercel the app sleeps between visits.
4. Open the app at its address, set it up with the app secret and connect it.
5. The timer needs a key. The Status page will soon say that nothing has woken the app, and shows the wake address. Copy what follows `key=`, save it in Vercel as `CRON_SECRET`, and deploy again. Never put this key in `vercel.json`: that file is in the repository.

The region says where the app runs, not where your data is kept. Your guest list is stored in Canada if the database you choose is in Canada. Vercel's own logs are another matter: ask Vercel.

## Settings

These are set where the app runs (the `.env` file, or the host's environment variables).

| Setting | What it is |
| --- | --- |
| `APP_SECRET` | Needed. At least 32 random characters. |
| `DATABASE_URL` | Needed. The address of a Postgres database for this app alone. The Docker setups bring their own. `POSTGRES_URL` is used when this one is not set. |
| `DATABASE_CA_CERT` | Only if your database host gives a CA certificate: its text. |
| `VISITOR_HEADER` | The header in which the proxy in front of the app gives a visitor's address. It is how the sign-up page and personal links limit one visitor. DigitalOcean: `do-connecting-ip` (already in `.do/app.yaml`). Vercel: leave it out. Behind a second proxy such as Cloudflare: `CF-Connecting-IP`, and let requests in only through it. |
| `CRON_SECRET` | Only on Vercel: the key of the wake address. |
| `DOMAIN` | Only in the Docker setup with https: the app's web name, without `https://`. |
| `DB_PASSWORD` | Only in the Docker setups: the database's password. It is set when the database is first made: changing it here later locks the app out. |
| `PORT` | Only in the plain Docker setup: the port on your computer, 3000 if left out. |

`HONKIO_URL` and `HONKIO_API_URL` are for testing the app itself. Leave them out.

Everything else is set in the app, under **Settings**: your organization's name, how to reach you, colour and logo, and the words of every text in both languages. **Fill in the name and how to reach you** before the first text goes out.

## Privacy

**What is kept, and where**
- Your events, guests (name, phone, language, why you may text them) and their answers are in **your own database**.
- HonkIO gets the phone number, the texts and the consent, as for any customer, and keeps its own record of them under your account.
- The app has no tracking and loads no outside scripts or fonts. Your host may keep its own logs of visits.

**How long**
- Guests of past events stay until you delete them. The app points out events over a year old.
- The phone number and words of each text are blanked from the app's record of texts 90 days after the event.
- A sign-up that is not confirmed within 7 days, or by the start of the event, is deleted. For 30 days the app keeps a mark made from the phone number, which cannot be turned back into it, so that the same number is not texted again. Someone who wrote something other than YES or NO stays until you have dealt with it under "Needs a look".
- What is listed under "Needs a look" in the mode the app is not in (test or live) stays until you resolve it there or delete the guest.
- If someone opts out, the app keeps a scrambled form of their number so that it goes on sending them nothing.

**Deleting**
- You can delete a guest, or a whole event with its guests.
- You can erase all of the app's data from its **Connection** page.
- This does not remove HonkIO's own records.

The sign-up and guest pages say who runs the event and how to reach them, from your settings, and that HonkIO delivers the texts. A personal link shows the event, the guest's first name and their answer, never a phone number or another guest. Anyone who has the link can change that answer.

You are responsible for having the right to text the people on your list.

## Texts and what they cost

The app is free. HonkIO charges for the texts, **sent and received**, from your prepaid balance, in Canadian dollars. At the time of writing a text part costs 3¢ before tax, and a local number $2.50 a month plus $1.00 once. See [honkio.ca/en/pricing](https://honkio.ca/en/pricing) for today's prices. STOP, START and HELP replies are free.

- A text of up to 160 characters is one part. A longer one is two or more, each charged.
- Some letters, such as ç, ê or ô, make a text over 70 characters count as more parts. é, è, à and ù do not. The send page shows what they add, and can send without those accents.
- Before you send invitations, the page shows their price and an estimate for the rest: replies, thank-yous and reminders. Asking again and telling guests of a change cost extra.
- One guest gets at most 3 thank-you or sorry texts for one event, however often they change their answer.
- Anyone can type a phone number into the public sign-up page, also one that isn't theirs. That phone gets one text, and no other for that event for 30 days. The page sends at most 50 confirmation texts a day. You can change that number, and you see what it can cost.

**Do not disconnect the app while sign-ups wait for their YES.** A YES that arrives while it is disconnected is not counted afterwards: it is only in your HonkIO inbox, and the sign-up is deleted after its 7 days.

**Daily limit.** When you connect, you choose how many texts a day this app may send (250 is suggested). Invitations use at most half, so that guests who answer are not kept waiting. Your HonkIO account has its own daily limit too, shared with everything else you send. A local number sends about 10 parts a minute, so a large batch takes a while.

## With 1,000 guests

- **Start early.** With a limit of 250 a day, 125 invitations go out each day, so 1,000 take **8 days**. With a limit of 500, 4 days. Send at least two weeks before the event, to leave time for answers. An invitation that would go after the start is not sent.
- **Check the reminders.** At 250 a day, one day holds 200 reminders. With the reminder set for the day before, the app can start up to 3 days before, which holds about 600. If all 1,000 are coming, you need a limit of about 420 or more. The event page warns you when some would be left out. To change the limit, connect the app again; your HonkIO account's own limit must allow it.
- **Budget.** If every text is one part, and 600 of the 1,000 say yes:

  | | Texts | Cost before tax |
  | --- | --- | --- |
  | Invitations | 1,000 | $30 |
  | Their replies | 1,000 | $30 |
  | Thank-you or sorry | 1,000 | $30 |
  | Reminders | 600 | $18 |
  | **Total** | 3,600 | **$108** |

  A long name, title or place can make a text two parts, which doubles its cost. Go by the price the app shows before you send.
- **Your list.** One upload takes up to 2,000 rows and 1 MB. In Excel, format the phone column as text, so that numbers are not turned into something like `4.16556E+09`.
- **Try it first** in test mode, then with a few phones of your own.

## Back up

Two things: the `.env` file (or your `APP_SECRET`), and the database. HonkIO has no copy of either.

With Docker, in the folder with `compose.yml`:

```sh
docker compose exec -T db pg_dump -U rsvps -Fc rsvps > event-rsvps.dump
```

The file holds your guests' names, phone numbers and personal links, which still work: keep it private, and not only on the same server. On DigitalOcean the database cluster makes backups by itself.

**To put a backup back**, first read [these steps](https://www.npmjs.com/package/@honkio/app-kit#before-you-put-back-a-backup-of-the-database), or some texts could go out twice. Then:

```sh
docker compose stop app
docker compose exec -T db pg_restore -U rsvps -d rsvps --clean --if-exists < event-rsvps.dump
docker compose up -d
```

On a new server, put the same `.env` and `compose.yml` in a folder and run `docker compose up -d db` first. Try a backup once before you need it.

## License

MIT
