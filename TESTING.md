# DropQuest browser testing

## Playwright checks run

All Supabase requests in these browser sessions were intercepted and answered by the test script. No request was sent to the staging database or storage. These results check the UI and the RPC names/arguments, not the database implementation.

| Check | Result | Notes |
| --- | --- | --- |
| Phone sign-in form | Passed with mocks | The form submitted an OTP request and showed the check-email message. The email itself was not sent. |
| Create treasure, photo, and custom quests | Passed with mocks | At 390×844, each submitted the selected `p_kind`, free-text `p_type_label` as the final parameter, `reward_kind: none`, and default 500 player limit. Winner perk RPCs were called. |
| Player joins, checks in, enters wrong then correct treasure code | Passed with mocks | The code panel stayed open on a mocked non-winner response and moved to coupons on a mocked winner response. A far-location response was shown as a visible “too far” Pip message after the mobile toast fix. |
| My Coupons and counter code | Passed with mocks | A temporary redeem code appeared with a countdown; the permanent coupon codes in the mocked response did not appear in the UI. |
| Shop redeem | Passed with mocks | An expired-code response showed a friendly message; valid code preview showed player and offer; Confirm called `redeem_coupon`. |
| Custom winner selection | Passed with mocks | The host screen called `get_quest_checkins`, showed a checked-in player, and called `select_winner` after a reason was entered. |
| Partner request | Passed with mocks | The mobile form called `submit_partner_request` and showed the sent state. |
| Scout HQ shop and approval actions | Passed with mocks | At 1440×800, Scout HQ created a business, added staff, and approved a pending quest through the expected RPCs. |
| Browser page errors in exercised flows | None observed | These checks did not perform a complete console/network audit of every screen. |
| Quest-full response | Not tested | A test script timed out before its assertion completed. |
| Locked offers after join | Not tested | The separate check timed out before the locked state assertion. |
| Photo upload and post-end judging | Not tested | Storage upload and signed media URLs were not exercised. |
| Admin overdue custom decision | Not tested | The admin queue and admin winner RPC were not exercised end to end. |
| Profile controls | Not tested | A phone Profile entry was added, but its screen was not independently asserted. |
| Real email, location permission, staging RPCs, and database rules | Not tested | Mocked requests cannot verify email delivery, permission prompts, RLS, function logic, scheduled jobs, or coupon issuance against staging. |

The app was opened in phone and desktop viewport contexts during these checks, but this pass did not save screenshot artifacts. Map tiles and live staging data were not used as test fixtures.

## Manual checklist for two real accounts

Use one approved partner account and one player account. Have an admin account available if the shop or quest still needs approval.

1. Sign in to the partner account and confirm its profile name. If needed, ask an admin to accept its partner request, create the shop, and add the partner email as staff.
2. In **My Shop → New quest**, create one treasure quest with a secret code, winner coupon, optional check-in coupon, future start/end times, and the shop location. Submit it and have Scout HQ approve it.
3. Sign in to the player account, open the approved quest, join, and check **My Coupons**. Both configured offers should show as locked before check-in/win.
4. At the shop, allow location and press **I’m here**. Confirm the check-in offer appears. For the treasure quest, submit a wrong code, then the correct code; confirm the winner coupon appears.
5. Open the issued coupon and press **Use at counter**. Confirm the temporary code, player name, and countdown are visible. In the partner account, open **My Shop → Redeem**, check the code, verify the player and offer, then confirm redemption.
6. Create and approve a photo quest separately if you need to verify upload, judging criteria, winner selection, and the post-win coupon path. Real uploads and real staging winner selection remain unverified by this test pass.

Run `npm run build` from the project root before applying this checklist. Do not apply SQL from this repository to staging; the schema file reflects the already-applied staging version.

## Authentication update

| Check | Result | Notes |
| --- | --- | --- |
| Create account with a mocked immediate session | Passed | At 390×844, account creation opened the profile step; saving name and date called `complete_profile` and closed the panel. |
| Password login with invalid credentials | Passed | At 1440×800, the user saw a clear email/password error. |
| Password login with valid mocked credentials | Passed | Supabase password-token request completed and the login panel closed. |
| Email-link fallback | Passed | The request set `create_user: false` and used the current `window.location.origin` as the redirect. |
| Production Auth configuration and real email confirmation | Not tested | No real account or email was used. With email confirmation enabled, signup shows the confirmation message; the profile step appears after the user opens the confirmation link. |
