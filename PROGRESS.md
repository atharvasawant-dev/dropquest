# DropQuest build progress

Updated: 2026-12-23

## Milestone 1 — game UI, map and tutorial
- [x] React/TypeScript/Vite project scaffold and design tokens from Stitch
- [x] MapLibre map using OpenFreeMap dark style, map attribution, status pins, locate control, city search, radar, ticker and responsive console frame
- [x] Demo quest cards, challenge detail panel, local quest creation and approval flow
- [x] Pip tutorial, replay affordance, reduced-motion support, responsive bottom sheets and 44px controls
- [x] `npm run build` passes after source repair
- [ ] Phone/desktop browser verification and console inspection (blocked: browser origin approval denied access to `http://localhost:5174/`)
- [x] Dev server started at `http://localhost:5174/`

## CODEX-FIXES Part 1 — visible problems
- [x] Dark title text on the cream title plate
- [x] Pip replaced with an original pixel-art SVG fox scout, green scarf and compass, with pose variants
- [x] Radar repositioned away from MapLibre zoom and attribution controls
- [x] Map fills the game frame; mission board is a collapsible overlay
- [x] Phone quest list is a pull-up bottom sheet, collapsed by default
- [x] `npm run build` passed after Part 1
- [ ] 390px and 1440px browser review (blocked: local browser reports `ERR_HTTP_RESPONSE_CODE_FAILURE` for `http://localhost:5174/`)

## CODEX-FIXES Part 2 — broken behaviour
- [x] Photon geocoding replaces the Mumbai-only special case and reports not-found/unavailable results
- [x] First-load geolocation, rounded reverse-geocoded place label, and 1/5/10/25 km/anywhere distance filter
- [x] Future start time and minimum/maximum validation
- [x] Create form can switch to map pin selection; quest coordinates use the selected point
- [x] Demo clue validation rejects wrong codes and only opens result on a matching code
- [x] New quest start times display in local readable format
- [x] Quests remain open until start time, then go live if minimum is met or cancel otherwise
- [x] Sign-in requires an 18+ confirmation
- [x] Quest creation requires sign-in; Scout HQ is only shown for the local demo Admin profile and guarded at render
- [x] DOM markers refresh independently of map style load state
- [x] `npm run build` passed after Part 2
- [ ] 390px and 1440px browser review and console inspection (same local browser connection blocker)

## Milestones 2–5 — implementation status
- [x] Local demo sign-in/profile, create/review quest, join and status transition when minimum count is met
- [x] UI entry points for GPS check-in, hunt code, creative upload, profile, reports and Scout HQ moderation
- [x] Supabase schema starter with RLS, approximate public location feed, private exact location/code columns, participant/report/rating/submission tables
- [ ] Hosted Supabase auth/data operations, server-validated join/check-in/code/winner and upload flows
- [ ] Start-time cancellation, full result/rating flow, persistent report/block enforcement and admin authorization
- [ ] Phone and desktop checks after every milestone

## Environment blocker and next action
Dependencies are installed. Source was restored and split into readable React screen components. Part 1 and Part 2 each passed `npm run build`; Vite reports a 1,059 kB MapLibre chunk (286 kB gzip). The dev server is running at `http://localhost:5174/`. Browser access returns `ERR_HTTP_RESPONSE_CODE_FAILURE`, so 390px/1440px visual checks and console inspection remain outstanding. Photon public demo use is limited to occasional requests; extensive usage may be throttled and availability is not guaranteed. Continue the server-backed work in Part 3 before deployment.

## Local setup
See README.md and `.env.example`. Demo mode requires no keys. No deployment was performed.

## Desktop city search overlap fix
- [x] Root cause: desktop `.map-hud` used `justify-content: space-between`, placing search at the map’s right edge under the quest sheet (`z-index: 4` over HUD `z-index: 3`).
- [x] At desktop widths (`min-width: 901px`), the HUD is now content-width and left-aligned, so search stays at the top-left of the map while the panel is open or collapsed.
- [x] `npm run build` passes after the CSS fix.
- [ ] Visual checks at 390px, 768px, 1366px and 1920px: the browser tool cannot load `http://localhost:5174/` (`ERR_HTTP_RESPONSE_CODE_FAILURE`).
- [ ] Live “London” map movement: Photon response could not be fetched from this environment, and the local app is unreachable in the browser. The search handler resolves geocoded coordinates and calls `map.flyTo` on a result; end-to-end confirmation remains blocked.

## UI/experience pass — map, quests, game feel and layout
- [x] Map palette overrides for land, water, roads, parks and labels; user location marker and selected-radius circle
- [x] Map HUD stacks nearby quests, radius and collapsible key; filters for All/Open/Live/Sponsored and selected/bouncing quest pins
- [x] Photon search suggestions use a 450ms typing debounce and a 1.1s minimum interval between requests
- [x] Quest cards and details show distance, countdown, filled slots, minimum, reward, type and clear lifecycle status; demo quest links can be shared
- [x] Empty map offers Pip's host prompt; demo mode offers clearly labelled demo quests when the area has none
- [x] Pip contextual feedback, optional off-by-default 8-bit sounds, win confetti, reduced-motion handling
- [x] Quest creation uses a three-step progress flow with a final preview
- [x] Responsive sheet has closed/peek/open states, safe-area spacing, 44px controls and viewport-constrained layout rules
- [x] `npm run build` passed after this pass; Vite reports the existing large MapLibre chunk (1,059 kB minified)
- [ ] Browser layout checks at 390px, 768px, 1366px and 1920px and console inspection (blocked: saved browser permission denies `http://localhost:5174/`)
- [ ] Search `London` map movement and live Photon suggestions (blocked by the same browser permission; handler calls `map.flyTo` after geocoding but end-to-end behavior could not be observed)
- [x] No deployment performed

## Supabase staging configuration (requested 2026-12-25)
- [x] Created root `.env.local` with the provided `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` staging values; no service-role key present
- [x] `.gitignore` has `.env*` and the `!.env.example` exception; `.env.local` matches the ignore pattern (Git metadata is absent in this workspace, so no tracked-file status can be queried)
- [x] Static client/schema audit: all 23 literal RPC names (including dynamic `admin_select_winner`), `challenge_feed`, `in_app_alerts`, `xp_ledger`, `passport_badges`, and `quest-submissions` bucket are defined in `supabase/schema.sql`
- [x] `npm run build` passes using the staging env configuration; Vite still warns about the 1.06 MB MapLibre bundle
- [ ] `supabase/schema.sql` was not run, per request. SQL runtime compatibility and staging auth/backend operations remain unverified.

## Blank blue startup report
- [x] Added a visible startup state and boot-failure message in `index.html`; failed module loads no longer leave only the blue page background
- [x] `npm run build` passes after the startup fallback change
- [ ] Root cause from the live page console remains unverified because browser access is blocked by the saved permission setting; screenshot was on port 5173 while the prior browser attempt targeted 5174

## Marker startup crash fix
- [x] Quest markers now receive validated coordinates with `setLngLat()` before `addTo(map)`; user markers are created only for valid actual positions
- [x] Stored quest data with missing, non-finite or out-of-range coordinates is discarded before rendering or marker creation
- [x] Geolocation handles missing API, denied permission, callback errors and insecure non-local HTTP by keeping the default center and omitting the user marker
- [x] Map initialization, map style and individual marker failures are caught so they do not unmount the rest of the interface
- [x] `npm run build` passes; marker call-site audit confirms both constructors set coordinates before adding to the map
- [ ] Allowed/denied/unavailable browser geolocation scenarios remain untested because browser access to localhost was declined

## Demo timing, quest list and ticker layout
- [x] Seed demo quests now replace stale saved copies on startup, restoring relative demo start times
- [x] Map count and quest panel use the same filtered open/live quest set with singular/plural wording
- [x] Quest titles and metadata wrap instead of clipping; cancelled and ended quests are hidden from map and list by default
- [x] Quest list receives the available panel height; ticker stays clear of the desktop panel and shifts above the phone sheet while expanded
- [x] `npm run build` passes after these updates

## Release-candidate review (requested 2026-12-23)

### 1. Quest cards
- [x] Quest cards use `flex-shrink: 0` and auto height; long titles and minimum details wrap
- [x] Existing loading, empty, error, quest, profile, create, play, result, admin and legal screens reviewed from source; visual checks remain blocked by browser permission

### 2. Backend and security
- [x] Replaced the starter schema with safe approximate `challenge_feed`, private exact-location RPC, private clue hashes, RLS lockdown and named SECURITY DEFINER operations
- [x] Added server paths for email-link profile completion, create, approve, atomic capacity-checked join, distance-checked check-in, rate-limited clue submission, protected upload registration, host-only creative winner selection, reports, blocks, rating and admin moderation
- [x] Added private Storage bucket policies, file size/MIME restrictions, admin-only pending queues and server due-quest transition function
- [x] Added `supabase/tests/release_security.sql` with 21 pgTAP assertions for the specified attacks and related age/admin/winner/upload checks
- [ ] Hosted Supabase integration and attack tests not run: this checkout has no `VITE_SUPABASE_URL`, anon key, database URL, psql/pgTAP toolchain or fixture accounts. Do not treat the SQL as production-verified.
- [ ] Schedule `finish_due_challenges()` in Supabase Cron before live quests

### 3. Rewards
- [x] Joining remains free; money rewards require a project flag and country allowlist, both off by default
- [x] Server records promised, winner declared, host marked paid, winner confirmed and disputed states; disputes create a report and host payment flag
- [x] Badge and voucher rewards are supported; no fees, wallet, chance prize or payment flow added
- [ ] Money reward UI/operations remain disabled pending hosted configuration and local legal review

### 4. Retention
- [x] Server XP ledger awards once per verified player/quest; profile shows XP and levels; repeated completions can earn city passport badges
- [x] Added weekly city leaderboard, host follow, explicit opt-in private nearby alerts, play-again suggestions, and completion share card
- [x] Added privacy-thresholded aggregate join/completion/returning-player counts
- [x] Documented anti-farming rules and measurement in `RETENTION.md`
- [ ] Anti-farming has not been tested against real multi-account abuse; browser GPS may be spoofed and needs stronger controls before high-value rewards

### 5–7. Public appeal, safety pages and repository hygiene
- [x] Kept Stitch colours, pixel/Inter hierarchy, original Pip, bottom sheet, no-streak copy, loading/error/empty states and added wider desktop quest panel
- [x] Added owner-review draft pages at `/privacy.html`, `/terms.html`, `/safety.html`, `/report.html` and `/contact.html`
- [x] Added `.gitignore` entries for `node_modules`, `dist`, `.env*` (except `.env.example`) and zip files; checked `.env.example` is blank and the existing review archive contains no `.env` path
- [x] Rewrote README with demo, Supabase, admin, cron, test and launch setup steps
- [x] Added `BUILD-SPEC-ADDENDUM.md`; original PDF build spec remains in place
- [ ] Replace placeholder contact addresses and complete legal/privacy review before public sign-up

### 8. Verification and readiness
- [x] Latest `npm run build` passes; MapLibre chunk remains about 1.06 MB minified and triggers Vite’s size warning
- [x] Phone screenshot/viewport check at 360, 390 and 430px; historical 768, 1366 and 1920px checks remain unverified
- [ ] Two-account live flows, location checks, uploads, scheduled transitions and all pgTAP security attacks remain unverified against Supabase
- [x] No push or deployment performed

## Winner and deployment readiness pass (requested 2026-12-25)
- [x] Photo/creative quests now require a host-set end time and judging criteria before submission; server validation rejects missing criteria or an end time before the start
- [x] Treasure code attempt insert now matches its table columns; challenge-row locking serializes submissions, and the server writes the first correct checked-in player as the winner with a reason
- [x] Photo/creative winner selection now requires an ended quest, a checked-in participant with a registered submission, a short reason, and a non-host winner; host selection ends after 24 hours
- [x] Added an admin-only overdue winner queue and server-only admin selection after the host deadline; private storage reads permit an admin to view submissions only for overdue cases
- [x] Quest detail shows announced criteria and the selected winner/reason, with an unfair-result report action
- [x] Added `DEPLOY.md` covering hosting, environment variables, auth redirects, private storage, cron and rollback; README links the checklist
- [x] Expanded pgTAP suite to 23 assertions, including nonparticipant exact-location denial and non-admin overdue selection denial
- [x] Final `npm run build` passes; Vite still warns about the 1.06 MB MapLibre chunk
- [ ] No Supabase URL/key/database URL or four-account fixture set exists here. The updated SQL has not been applied or executed; no auth, approval, join/capacity, lifecycle, near/far/denied check-in, wrong/right or concurrent code, upload, winner, XP, rating, report, block or attack test is marked passed.
- [ ] Browser access is unavailable in this turn, so the new criteria, result, admin-overdue and report UI has not been rechecked in a browser. Earlier phone screenshots do not verify this winner-flow update.
- [ ] Deployment is blocked pending the database setup/action below, a real four-account staging run including a true simultaneous-code race, scheduled-job verification, and owner/legal review of the public safety pages.
- [x] No deployment performed

### Repository state
- [ ] This workspace has no `.git` metadata, so Git status and tracked-file secret auditing could not be performed. `.gitignore` is present for when the project is initialized or copied into its repository.

## Phone layout and final flow pass (requested 2026-12-25)
- [x] Removed the old `max-width` phone overrides and rebuilt one phone layout: compact header, full-width search, one horizontally scrollable filter row, full remaining map area and quest sheet collapsed on first load
- [x] Moved the radius selector and Map Key into Map Options on phones; hid ticker and radar below 900px. Desktop retains its existing map controls and ticker layout.
- [x] Added a phone-only `+ HOST` button so quest creation remains available while nearby quests exist
- [x] Captured and reviewed phone screenshots at 360, 390 and 430px wide (800px high); measured `documentElement.scrollWidth === innerWidth` at each width, with no horizontal page overflow
- [x] Verified phone sheet transitions from collapsed to peek/open, options menu opens, and ticker/radar are hidden at phone widths
- [x] Local demo sign-in and all three quest wizard steps were exercised. Fixed step two advancing into the preview by submitting in the same click; final preview now stays open until the separate submit action. Rejected and removed the temporary demo test quest and signed out afterward.
- [x] Added a fallback MapLibre sprite for missing style images. A fresh page load has no console errors or warnings; HMR source updates can still report React's repeated-root warning until a fresh reload.
- [x] `npm run build` passes after the final changes (MapLibre bundle size warning remains)
- [ ] Live Supabase sign-in, create/approve, second-user join, real geolocation check-in, clue/upload and winner selection were not end-to-end tested; this checkout has no configured project credentials/test accounts. No geolocation permission was granted.
- [ ] Desktop viewport screenshot comparison was not part of this 360/390/430 phone pass; desktop rules were left in place and the new host button is hidden above 900px.
- [x] No push or deployment performed

## Updated staging schema and client alignment (requested 2026-12-25)
- [x] Replaced `supabase/schema.sql` byte-for-byte with the owner-provided Downloads attachment (SHA-256 matched); did not run SQL against staging.
- [x] Client validates voucher descriptions at 3–60 characters and sends canonical `No reward` / `Scout badge` labels for those reward kinds.
- [x] Money rewards remain unavailable in the create form. Client only exposes dispute controls for an unpaid money reward (`winner_declared` or `host_marked_paid`).
- [x] Supabase server errors are presented through friendly messages, including unauthorized email and email rate-limit explanations.
- [x] Email OTP redirect is `window.location.origin`; Vite is configured for port 5173 with `strictPort: true`.
- [x] README and DEPLOY describe schema-managed pg_cron scheduling, required custom SMTP, exact Supabase Auth Site/Redirect URLs and the intentional `security_definer_view` warning on `challenge_feed`.
- [ ] Build and logged-out staging browser verification at phone and desktop widths are pending for this pass.
- [x] No SQL was executed, and no push or deployment was performed.
- [x] `npm run build` passes after this pass (Vite reports the existing ~1.06 MB MapLibre chunk size warning).
- [ ] Logged-out map/feed, browser console, and phone/desktop layout check against staging were not observed: the browser origin permission policy blocked `http://localhost:5173/`. No alternate route was used.

## Quest Perks implementation pass (requested 2026-12-27)
- [x] Left the user-provided `supabase/schema.sql` unchanged; no SQL was run.
- [x] Added the signed-in Partner with us request form and Scout HQ flows for reviewing requests, creating businesses, managing member emails, pausing/reactivating shops, and monthly redemption/visit reports.
- [x] Added My Shop redemption/report screen, My Coupons, and My Quests with pending-only perk setup/retry through the listed RPCs.
- [x] Added check-in and winner perk setup to the host quest form; when a perk RPC fails after quest creation, the UI tells the host to retry from My Quests.
- [x] Loaded public perk data through `get_quest_perks`, showed partner badge/shop/perk availability on map quest rows and detail, and made Sponsored filter depend on attached perks.
- [x] Added walk-in joins/check-ins for perk quests while the end time remains open, suppressing clue entry after a winner; coupon notices only show after `my_coupons()` confirms an issued coupon.
- [x] Added quest sharing and a printable poster view with a browser QR generator; QR generation uses a client-side library loaded from cdnjs. The npm registry certificate check failed for a local package install, so TLS verification was not weakened.
- [x] Updated README to describe current code and mark remaining roadmap work.
- [x] `npm run build` passes after this pass; Vite reports the existing 1.06 MB MapLibre chunk size warning.
- [ ] Admin/shop/partner workflows and coupon issuance/redemption are not yet end-to-end tested against staging. Live staging API responses were not inspected in this pass.
- [ ] Phone and desktop layout and browser console review were not observed: the saved browser origin policy blocks `http://localhost:5173/`; no workaround was attempted. The dev server did start on port 5173.
- [x] `git diff --check` passes; perk/coupon/business data paths use RPCs and no direct queries to the protected perk/business tables were found.
- [x] No SQL, deployment, or repo visibility changes were performed.

## Prototype appearance and real-data pass (requested 2026-12-28)
- [x] Read `DropQuest-final-spec.pdf`; kept the live Supabase feed, OpenFreeMap Liberty streets, Photon search, and server-backed quest/coupon calls. No sample or localStorage quest data was added.
- [x] Reworked the app shell toward the local prototype's dark glass panels, amber actions, spacious cards, rounded borders, Inter details, and pixel headings/buttons. Kept the quest sheet collapsed on phones and open on desktop; made its list independently scrollable.
- [x] Matched quest card/detail content to partner shop, address, task, winner coupon, check-in coupon, times/countdown, capacity, minimum and winner count. Required both coupon titles in the partner create form and kept the create flow on the My Shop New quest tab.
- [x] Kept photo/creative judging open while the host chooses each winner up to the configured winner limit; the UI reports progress and closes only when the final winner is chosen.
- [x] Restored the signed-in nearby alert toggle in navigation and its panel; partner Results now also includes server-reported visit and coupon counts.
- [x] Captured the local prototype's map, quest detail, coupons, and business views at 390×844 and 1440×900, plus the app's logged-out map, sign-in, and partner-request views. Added side-by-side map and business comparisons under `docs/ui-comparison/`.
- [x] Playwright verified a 390px phone viewport and 1440px desktop viewport: document and body widths match the viewport; no horizontal overflow, console errors, page errors, or warnings. The logged-out staging feed returned no open/live quests.
- [x] Added the app favicon after the browser check found a missing `/favicon.ico` request; the follow-up browser check had no HTTP failures.
- [x] Final `npm run build` passes after React and style changes; Vite still warns that the MapLibre chunk is about 1.06 MB minified.
- [ ] Playwright saw OpenFreeMap style and vector tile HTTP responses succeed, but MapLibre did not finish loading/render vector features in the headless browser; its captured map canvas stayed blank. Verify the actual map in a normal interactive browser before release.
- [ ] App quest detail, signed-in coupons, partner tabs/create, admin screens and full quest flow were not captured or tested: the staging account was logged out and the live feed has no active quest to open.
- [ ] No SQL was run and no deployment was performed. The updated `supabase/schema.sql` is in the worktree for this requested commit and was not applied from this workspace.

## Flexible quest, winner, and coupon pass (requested 2026-12-28)
- [x] Replaced `supabase/schema.sql` with the supplied schema version already applied to staging. Did not execute SQL or edit the schema logic.
- [x] Added free-text quest type labels and the `treasure` / `photo` / `custom` chooser; creation passes `p_type_label` last, stores `No reward`/`none`, caps winners to 1–100, defaults the player limit to 500, supports 2–500 players, validates task/rule/coupon text, and attaches winner plus optional check-in coupon perks.
- [x] Used `get_quest_checkins` and `select_winner` for custom host decisions; added custom player lists to My Quests. Photo quests keep upload judging after quest end; overdue decisions remain routed through Scout HQ.
- [x] Reworked My Coupons to keep permanent codes private, show joined quest offers as locked, reveal short-lived counter codes with a countdown, and request a new code after expiry. Shop redemption now checks and previews the temporary code before confirmation.
- [x] Removed the duplicate empty-state message, moved panel content to the top, gave Scout HQ a clear admin button, retained the last searched place, added a location retry/help button, and made mobile sign-in/profile reachable. Fixed hidden mobile overlay errors so Pip's too-far feedback is visible.
- [x] Playwright with Supabase requests mocked in the test script exercised all three create kinds and their RPC payloads, a custom host winner, player code/coupon flow, counter redemption including an expired code response, a partner request, and Scout HQ business/staff/approval RPCs. `TESTING.md` records passed and incomplete cases.
- [ ] Quest-full and locked-offer assertions timed out; photo upload/judging, admin overdue custom judging, actual profile controls, and real staging flows were not completed. No real OTP, geolocation permission prompt, RLS, storage, cron, or reward issuance was verified.
- [ ] Headless checks did not save screenshots or establish that live map tiles render correctly. Manual visual verification in a normal browser remains necessary.
- [x] `npm run build` and `git diff --check` pass. Vite retains its large MapLibre chunk warning. No SQL or deployment was performed.

## Email and password authentication pass (requested 2026-12-28)
- [x] Replaced the old email-link-first screen with Create account and Log in tabs backed by Supabase `signUp` and `signInWithPassword`, with an 8-character password minimum.
- [x] Added the post-signup profile step for name and birth date, writes profile metadata, and calls `complete_profile`. If Auth requires email confirmation, the UI tells the user to verify first and the profile step appears on the returned session.
- [x] Kept a small existing-account email-link option with `shouldCreateUser: false`; signup and link redirects use `window.location.origin` at runtime.
- [x] Added friendly auth errors for invalid credentials, unconfirmed email, duplicate account, password length, signup disabled, and the existing authorization/rate-limit messages.
- [x] Playwright with mocked Supabase Auth verified signup-to-profile, profile completion, invalid and valid password login, and the existing-account magic-link request at phone/desktop dimensions. No real email was sent.
- [ ] Real Supabase password-provider settings, SMTP confirmation, redirect allowlist, and production-domain sign-in remain unverified.
- [x] `npm run build` passes. No SQL or deployment was performed.

## Simplified partner and player flow (requested 2026-12-29)
- [x] Kept the supplied schema in `supabase/schema.sql` and did not run SQL.
- [x] Removed quest approval actions and copy from the app. Quest creation now saves the required check-in and winner coupons sequentially; the success state says “Your quest is on the map” and offers a link to view it. A failed coupon save says the quest is not published and keeps a Retry coupons action in My quests.
- [x] Changed My Shop tabs to New quest, My quests, and Redeem. My quests uses compact cards with date/time, status, offer titles, joined count, and winner selection when available.
- [x] Added the five requested winner-choice options. Each prefills an editable rule; Write your own starts blank and its upload checkbox selects photo or custom behavior.
- [x] Reduced the Nearby panel's empty vertical gap and made shop quest cards compact with wrapping text.
- [x] `npm run build` passes. No SQL was run and no deployment was performed. A live staging create/retry flow was not exercised in this pass.
