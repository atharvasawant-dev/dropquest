# DropQuest retention features

Retention should help players find another good quest without using streak loss, countdown pressure, paid boosts, or repeated nagging. Joining remains free. A player can ignore every optional feature and keep using the map.

## Features

| Feature | Current behavior | Measurement |
| --- | --- | --- |
| XP and levels | The server writes one XP ledger row per verified quest and player. Treasure winners receive 50 XP; checked-in creative participants receive 20 XP and the selected winner receives 50. The profile shows total XP and `floor(XP / 100) + 1`. | Weekly number of unique players with a verified XP event; median verified quests per returning player. Never count raw joins as XP. |
| City passport | After three server-recorded completions in a place key, the server grants a `city_scout` passport badge. | Unique players earning a badge and number of distinct completed place keys per player. |
| Weekly city leaderboard | Top 10 players by server-awarded XP during the current database week; city filtering uses quest place labels. | Board views and the share of viewers who later complete a verified quest. Do not optimize for daily visits. |
| Follow a host | A player can follow a host from a quest card. Only approved quests from followed hosts create a host alert. | Follow conversion after a quest view and later verified participation in a followed host’s quest. |
| Nearby in-app alerts | Off until the player explicitly enables them. The server stores an exact private alert centre and radius, then alerts for newly approved quests within that area. The player can turn alerts off and delete that preference. | Alert-to-quest open and alert-to-join rates, plus opt-out rate. Cap to new approvals; no urgency language or push subscription in this version. |
| Play again | The result screen offers another open/live quest of the same type, if available. It does not imply a streak or loss for leaving. | Share of completed players who open another quest within 30 days. |
| Share card | A completion card can be shared using the device share sheet or copied as text with a quest link. | Share actions and referral quest opens. Do not include precise check-in location or private submission media. |
| Privacy-friendly city counts | The leaderboard can show joins, verified completions and returning players. Counts are suppressed until at least 10 distinct participants exist in the city grouping. | Track only aggregate counts and compare monthly; do not export per-user activity for this dashboard. |

## Anti-farming rules

- XP is created only in server winner/completion operations, never when a user clicks Join.
- Each player can earn one completion event per quest because the ledger has a unique `(user_id, challenge_id, event)` constraint.
- Hosts cannot join their own quest. Quests remain pending until an admin approves them.
- Treasure XP requires the server to accept a clue after a server-validated check-in. Creative XP requires a checked-in submission and host winner selection.
- Capacity, age, blocked status and start time are checked by server RPCs.
- Do not add XP for self-reported attendance, ratings, follows, shares, or unapproved quests.

GPS values originate in a web browser and can be spoofed. Server distance checks prevent direct arbitrary database inserts, but GPS alone is not strong proof against a determined multi-account farm. Keep money rewards off until a threat review, manual moderation process, and additional anti-abuse controls are tested.

## Privacy and measurement rules

- No streaks, streak freezes, loss framing, paid boosts, or push notification pressure.
- Nearby alert location is opt-in, private, and removable. It is not part of public quest data.
- Leaderboards show scout names and aggregate scores only; never expose precise locations, birth dates, clue codes, or submission URLs.
- Suppress city activity groups below 10 distinct participants. Recheck this threshold before adding filters that could isolate one person.
- Review retention, deletion and analytics practices with the operator and legal reviewer before launch.

## Setup and validation

Apply `supabase/schema.sql`, add reviewed admin IDs, and schedule `finish_due_challenges()`. Configure Supabase email auth and private storage. Run the pgTAP attack suite with fixtures. Hosted Supabase credentials and fixtures are not present in this workspace, so server behavior and these measurements are currently unverified against a real project.
