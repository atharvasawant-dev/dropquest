# DropQuest

**DropQuest brings people to real places through quests. Players always join free. Local businesses sponsor quests with perks to get real visitors.**

DropQuest is a mobile-first app for location-based scavenger hunts and creative challenges. The app is a work in progress; the business-funded Quest Perks model below is planned and is not built yet.

## Screenshots

| Map | Host a quest |
| --- | --- |
| ![DropQuest map around the Gateway of India](docs/screenshots/map.png) | ![DropQuest quest creation form](docs/screenshots/host-quest.png) |

| Quest detail | Mobile layout |
| --- | --- |
| ![DropQuest quest details](docs/screenshots/quest-detail.png) | ![DropQuest mobile map and quest sheet](docs/screenshots/mobile.png) |

## The idea: Quest Perks — Planned

Quest Perks is a planned business sponsorship model. It is not available in the current app.

- A business contacts DropQuest and becomes a partner.
- The business runs a quest at its location.
- Everyone who reaches the location and checks in gets a small perk, such as a discount.
- The winner gets a bigger reward, such as a free meal.
- Perks are one-time coupon codes that the business redeems in the app.
- The business pays the platform per verified visit. Players never pay.

This plan has no betting, entry fees, or pooled player money. Partner accounts, coupon issuance and redemption, and per-visit billing have not been built.

## Who it is for

- Cafes and shops
- College clubs and fests
- Creators
- Communities

## What works today

- Browse quests on a map and in a feed, search places, and filter quests by status or type.
- Use local demo mode without an account or Supabase configuration.
- Create a quest for review, inspect quest details, and join an open quest with available capacity.
- Use check-in and treasure clue flows, or submit creative work for eligible quests.
- Host eligible creative quests and select a winner after the quest ends; an admin decision path is included for overdue cases.
- Use profile, report, host follow, alerts, XP and badges, city leaderboard, and repeat-play screens.
- Use private creative submission storage and server-side RPCs for live quest operations when connected to Supabase.

The app includes these areas, but live behavior has not all been verified end to end. See [PROGRESS.md](PROGRESS.md) for tested and untested flows. Players always join free. Money rewards are disabled; there are no payments, wallets, entry fees, or pooled money features.

## What we are building next

**Planned Quest Perks work:**

- Partner accounts for local businesses
- One-time perk coupons and in-app code redemption
- Verified visit counts and business billing based on those visits
- A “Partner with us” page
- Later: streak perks and a multi-shop city pass

These are roadmap items, not current features. No partner, user, visit, or pricing claims are made here.

## How a quest works today

1. Browse quests on the map or in the list, then read a quest’s rules and timing.
2. Join an open quest if it has capacity. Joining is free.
3. When the quest starts, go to its public location and check in.
4. Complete a treasure clue or submit creative work, depending on the quest type.
5. For treasure hunts, the server validates clue submissions and decides the first eligible correct submission. For creative quests, the host selects an eligible submission after the quest ends; an admin decision path is available if the host misses the judging window.

## Tech stack

- React and TypeScript
- Vite
- MapLibre GL JS with OpenFreeMap tiles and Photon place search
- Supabase Auth, Postgres, Row Level Security (RLS), Storage, and server-side RPCs
- PostGIS for quest locations and proximity checks

## Security highlights

- RLS protects account, participation, report, and submission data.
- The public quest feed exposes approximate quest positions; exact locations and clue codes stay out of the public feed.
- Quest mutations and winner checks run through database functions. Treasure code attempts are rate limited, and the server decides the first valid checked-in participant atomically.
- Creative submissions use private storage policies. Winner selection checks quest state, participant eligibility, and host restrictions on the server.
- The `challenge_feed` view intentionally uses `security_invoker=false` to expose safe feed columns. Supabase may show a `security_definer_view` advisory; do not change the view to remove it.

These are design properties in the current schema and code. Review [PROGRESS.md](PROGRESS.md) before relying on them in a public launch.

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

## Status

**Work in progress.** The app builds and includes a local demo, but live flows and the full security matrix are not yet verified end to end. Public launch also needs operational and legal review. See [PROGRESS.md](PROGRESS.md) for what has and has not been tested.

## Safety and legal pages

The privacy, terms, safety, report, and contact pages in `public/` are drafts for owner review. Replace placeholder contact details and complete legal and operational review before public sign-up.