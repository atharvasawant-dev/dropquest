# DropQuest

**DropQuest brings people to real places through quests. Players always join free. Partner businesses run quests that lead to one-time coupons for check-ins and winners.**

DropQuest is a mobile-first map for partner shop quests and player check-ins.

The interface uses a dark glass map shell, amber actions, and Pip's pixel-art guide. Map locations and quest cards come from the live Supabase feed; the map uses OpenFreeMap's Liberty streets and Photon place search. The prototype's harbor illustration is not used as map data.

## Screenshots

| Map | New quest |
| --- | --- |
| ![DropQuest map around the Gateway of India](docs/screenshots/map.png) | ![DropQuest partner quest form](docs/screenshots/host-quest.png) |

| Quest detail | Phone layout |
| --- | --- |
| ![DropQuest quest detail](docs/screenshots/quest-detail.png) | ![DropQuest phone map and quest sheet](docs/screenshots/mobile.png) |

## What it does

- Players search or locate on a retro-styled map, open a quest, read the shop, task, times and winner coupon, then join for free.
- Joined players check in at the quest location. Treasure quests validate a secret code on the server; photo quests accept uploads for host judging; custom quests let the shop choose from checked-in players.
- Winners and eligible check-ins receive one-time coupons in My Coupons.
- Partner staff can create treasure, photo, or custom quests with a free-text type label. Saving both required coupons publishes the quest automatically. Shops can review quests, choose eligible winners, and redeem short-lived coupon codes. Treasure winners are decided by the server; hosts select photo winners after the quest ends and custom winners from checked-in players.
- Non-partner businesses can send a partner request. Scout HQ admins can review partner requests, manage shops and staff, review reports, see billing activity and handle overdue creative winners.
- Quest cards and the map include short Pip tips. Players can report a quest.

The app does not seed sample quests or keep a local demo account. With no approved quests in the connected project, the map and quest list show their empty state.

Joining is always free. Money rewards, entry fees, pooled money and betting are not part of the product.

## The idea: Quest Perks

The partner model brings people to local businesses through quests. A business runs a quest at its location, players check in for an optional coupon, and the winner receives the advertised coupon. Coupons are one-time codes redeemed in the app. Any platform billing is handled outside the app; the current admin report provides activity counts and does not charge a business.

## Who it is for

- Cafes and shops
- College clubs and fests
- Creators
- Communities

## What we are building next

**Planned:**

- Partner accounts and a public “Partner with us” page
- More complete coupon operations and visit reporting
- Later: streak perks and a multi-shop city pass

No partner, user, visit, or pricing claims are made here.

## Tech stack

- React and TypeScript
- Vite
- MapLibre GL JS with OpenFreeMap tiles and Photon place search
- Supabase Auth, Postgres, Row Level Security (RLS), Storage, and server-side RPCs
- PostGIS for quest locations and proximity checks

## Security highlights

- RLS protects account, participation, reports and submission data.
- The public quest feed exposes safe quest details; exact locations and clue codes stay out of public feed data.
- Join, check-in, coupon redemption and winner checks run through database functions. Treasure code attempts are rate limited, and the server decides the first eligible correct submission.
- Creative submissions use private storage policies. Winner selection checks quest state, participant eligibility and host restrictions on the server.
- The `challenge_feed` view intentionally uses `security_invoker=false` to expose safe feed columns. Supabase may show a `security_definer_view` advisory; do not change the view to remove it.

These are design properties in the current schema and code. Staging and release verification remain necessary before public launch.

## Testing status

Some browser journeys have been exercised with Playwright while Supabase requests were mocked in the test script. These checks cover UI and RPC payload wiring only; they do not prove staging database behavior. See [TESTING.md](TESTING.md) for the exact checked and unchecked cases.

## Run locally

Requirements: Node.js 20 or later and npm.

```sh
npm install
```

Copy `.env.example` to `.env.local` and set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` to your Supabase project URL and publishable/anon key. Keep `.env.local` private. Never put a service-role key in the client. Account access supports email and password, followed by the name and birth-date profile step. Existing accounts can also request an email sign-in link.

```sh
npm run dev
```

Open the local URL printed by Vite (normally `http://localhost:5173/`). Map tiles and place search need internet access. Geolocation works on localhost or HTTPS; plain HTTP LAN addresses use a default map center without a user marker.

```sh
npm run build
```

## Supabase setup

For a new project, apply `supabase/schema.sql` once. It enables `pg_cron` and schedules the quest lifecycle job itself; verify the job rather than creating a duplicate. Configure the Supabase Auth Site URL and exact Redirect URLs for local and hosted origins. Custom SMTP is required before other people can sign in because Supabase’s default email service has a low send limit.

See [DEPLOY.md](DEPLOY.md) for hosting setup and release checks. Database release tests are in `supabase/tests/release_security.sql` and need suitable fixtures in an applied test database.

## Status

**Work in progress.** The interface and Supabase actions are implemented, and `npm run build` is the current local build check. Some UI and RPC wiring flows have been exercised with Playwright mocks; real staging behavior and the remaining cases are still unverified. See [TESTING.md](TESTING.md). Review [PROGRESS.md](PROGRESS.md) for the tested and untested flows. Public launch also needs operational and legal review.

The privacy, terms, safety, report and contact pages in `public/` are drafts for owner review.
