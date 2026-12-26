# DropQuest deployment guide

Do not deploy until the release gates below pass. Use a separate staging project before production and keep production data out of staging.

## Supabase setup

1. For a new Supabase project, apply `supabase/schema.sql` once in its SQL editor. The schema enables `pg_cron` and schedules `finish_due_challenges()` every minute itself. Verify the job in `cron.job` and inspect `cron.job_run_details`; do not create a duplicate schedule. The `dropquest-staging` project already has the updated schema applied by its owner. Do not rerun it there.
2. In Supabase Auth → URL Configuration, set the Site URL to the app's canonical origin and add exact Redirect URLs for every app origin. For local development include `http://localhost:5173/`; add the staging and production URLs separately. The magic link returns to `window.location.origin`.
3. Configure custom SMTP before allowing anyone outside the project team to log in. Supabase's default email service has a low send limit and can throttle sign-in links.
4. Configure email templates and verify links return to the correct app origin.
5. Add trusted admin UUIDs to `public.admin_users` through a trusted database operator path. Never grant admin status from client input and never expose a service-role key in the frontend.
6. Confirm the `quest-submissions` bucket is private and has the schema's size and MIME restrictions. Test upload and signed reads as a checked-in participant and host; confirm unrelated accounts cannot read an object.
7. Keep `feature_flags.money_rewards.enabled` false and all `money_reward_countries.enabled` values false. The client does not offer money rewards.
8. Supabase may report a `security_definer_view` advisory for `challenge_feed`. This is intentional: the view exposes only safe feed columns while underlying data stays private. Do not change the view to silence the warning.

## Configure the web host

The app is a Vite static site. Set these environment variables in the host:

| Variable | Value |
| --- | --- |
| `VITE_SUPABASE_URL` | Supabase project URL for this environment |
| `VITE_SUPABASE_ANON_KEY` | Supabase publishable/anon key for this environment |

Use no service-role key. Keep staging and production values separate. Use `npm ci` to install, `npm run build` to build, and `dist` as the output directory. Serve `index.html` for the app route and serve the static legal pages directly.

## Verify staging before promotion

1. Run `npm ci` and `npm run build` from the release commit.
2. Use four separate test accounts: one host, two players and one admin. Test sign-in, profile, create, approval, join/capacity, minimum-player cancellation, start/end job, near/far/denied check-in, wrong/right clue, simultaneous code race, private upload isolation, winner selection/deadline/admin fallback, XP, ratings, reports, blocks and attack cases.
3. Run `supabase/tests/release_security.sql` with its documented fixture IDs. Sequential browser clicks do not prove the simultaneous-code race; use two authenticated sessions at once.
4. Check phone and desktop layouts, browser console, email links, storage permissions, scheduled job runs and rollback to the prior static build. Record only observed results as passed.
5. Replace placeholder contact details and complete legal review before public sign-up.

## Promote and rollback

Promotion is a manual operator action after all gates pass. Deploy the same tested artifact to production, confirm the production Supabase URL/key and Auth redirect origin, then smoke test the map, sign-in link, safe quest feed, report form and legal pages. Keep email support staffed before enabling sign-up.

For a web rollback, select the previous known-good static deployment and restore its alias. If the new frontend depends on schema changes, first verify the old bundle against the expanded schema in staging. Do not drop columns or restore an older database backup as a quick rollback. Prefer a forward database fix; if database restore is necessary, pause writes and follow the provider's point-in-time recovery procedure with an approved recovery point.

## Current release gates

- The updated schema is present in `supabase/schema.sql` and the owner says it is already applied to `dropquest-staging`; this workspace did not execute SQL.
- Build and logged-out staging browser observations are recorded in `PROGRESS.md`.
- Live auth, four-account quest journey, geolocation checks, simultaneous code race, upload isolation, creative winner deadline/admin fallback, XP, ratings, reports, blocks and security attacks still require authenticated staging verification.
- Legal drafts and operator/support contacts still need review and replacement.
- No deployment was performed.