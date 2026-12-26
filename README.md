# DropQuest

**Find a local quest, team up, and explore your city.** DropQuest is a mobile-first app for free, location-based scavenger hunts and creative challenges.

## Screenshots

| Map | Host a quest |
| --- | --- |
| ![DropQuest map around the Gateway of India](docs/screenshots/map.png) | ![DropQuest quest creation form](docs/screenshots/host-quest.png) |

| Quest detail | Mobile layout |
| --- | --- |
| ![DropQuest quest details](docs/screenshots/quest-detail.png) | ![DropQuest mobile map and quest sheet](docs/screenshots/mobile.png) |

## What it does

DropQuest shows nearby quests on a map and in a feed. Players can browse quest details, join while spaces remain, check in at the location, and complete a treasure clue or submit creative work. Hosts can create quests for review, then choose a winner for eligible creative quests. A scheduled database job updates quests when their start and end times arrive.

The app includes a local demo mode that works without an account or Supabase settings. Live account and quest actions use Supabase. Live flows and security tests still need broader staging verification; see [PROGRESS.md](PROGRESS.md).

Implemented app areas include quest search and filters, profiles, quest creation and approval, joins, check-ins, clue validation, private creative submissions, winner decisions, reporting, host following, alerts, XP and badges, a city leaderboard, and repeat-play suggestions. Their presence in the app and schema is not a claim that every live flow has passed staging tests.

Joining is free. The app has no entry fees, wallet, or payment flow. Money rewards are disabled. The planned **Quest Perks** roadmap is for local businesses to offer coupons while players continue to join for free.

## How a quest works

1. Browse quests on the map or in the list, then open a quest to read its rules and timing.
2. Join an open quest if it has capacity.
3. When the quest starts, go to its public location and check in.
4. Complete the clue for a treasure hunt, or submit creative work for a photo or creative quest.
5. Treasure hunt winners are selected by server-side code validation. For creative quests, the host selects an eligible submission after the quest ends; an admin decision path is available if the host misses the judging window.

## Tech stack

- React and TypeScript
- Vite
- MapLibre GL JS with OpenFreeMap tiles and Photon place search
- Supabase Auth, Postgres, Row Level Security (RLS), Storage, and server-side RPCs
- PostGIS for quest locations and proximity checks

## Security highlights

- RLS protects account, participation, report, and submission data.
- The public quest feed exposes approximate quest positions; exact locations and clue codes stay out of the public feed.
- Quest mutations and winner checks run through database functions. Treasure code attempts are rate limited and the server decides the first valid checked-in participant atomically.
- Creative submissions use private storage policies. Winner selection checks quest state, participant eligibility, and host restrictions on the server.
- The `challenge_feed` view intentionally uses `security_invoker=false` to expose safe feed columns. Supabase may show a `security_definer_view` advisory; do not change the view to remove it.

These are design properties in the current schema and code. Review the test status in `PROGRESS.md` before relying on them in a public launch.

## Run locally

Requirements: Node.js 20 or later and npm.

```sh
npm install
npm run dev
```

Open the local URL printed by Vite (normally `http://localhost:5173/`). The local demo does not need environment variables. Map tiles and place search need internet access. Geolocation works on localhost or HTTPS; on plain HTTP LAN addresses the app uses a default map center without a user marker.

To build the app:

```sh
npm run build
```

## Connect a Supabase project

Copy `.env.example` to `.env.local` and set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` to that project's URL and publishable/anon key. Keep `.env.local` private; it is ignored by Git. Never use a service-role key in the client.

Apply `supabase/schema.sql` once to a new project. It enables `pg_cron` and schedules the quest lifecycle job itself; verify the job rather than creating a duplicate. Configure the Supabase Auth Site URL and exact Redirect URLs for local and hosted app origins. Custom SMTP is required before allowing other people to sign in because Supabase's default email service has a low send limit.

See [DEPLOY.md](DEPLOY.md) for staging setup and release checks. `supabase/tests/release_security.sql` contains database security tests that require suitable fixtures and an applied schema.

## Status and roadmap

**Work in progress.** The app builds and includes a local demo, but live flows and the full security matrix are not yet verified end to end. Public launch also needs operational and legal review. See [PROGRESS.md](PROGRESS.md) for what has and has not been tested.

Roadmap: **Quest Perks** — local businesses offer coupons as quest rewards, and players always join free.

## Safety and legal pages

The privacy, terms, safety, report, and contact pages in `public/` are drafts for owner review. Replace placeholder contact details and complete legal and operational review before public sign-up.