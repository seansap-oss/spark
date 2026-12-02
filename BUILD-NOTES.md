# Vibely build notes

## v0.27.0 — Photo preparation reliability

- Rejects empty or unreadable images with clear guidance, checks browser WebP support, releases decoded images, and prevents attempts while offline. Applies to profile photos and photo attachments.
- Automated tests cover image validation, offline handling, upload retry, existing chat/auth and cache behavior. Real two-account and photo-upload checks remain pending; no database changes.


## v0.26.0 — Photo upload retry

- Preserve the selected photo when image preparation or upload fails; display the error and re-enable the upload button so the member can retry. Successful uploads refresh the gallery and cover as before.
- Updated versioned assets and offline cache. No database changes.
- Verified simulated failure and success paths, syntax checks, Wingman and existing chat/auth/cache regression tests. Real photo upload and browser testing remain pending. Not yet installed on D: or deployed.


## v0.25.0 — Wingman preview and chat recovery

- Adds a free, local template-based Wingman preview inside matched chats. Three starters use shared/profile interests or general fallback questions. No external AI provider or automatic sending.
- Selecting a starter appends it to the existing draft, preserves the 1,000-character limit and rejects stale or blocked conversation actions. Suggestions are escaped before display.
- Includes the D: working copy chat navigation loading/retry improvement.
- Updates app assets and service-worker cache to v0.25.0. No SQL changes or new premium entitlements.
- Verified JavaScript syntax and automated Wingman integration, draft safety, 450-message pagination, auth refresh, failed-save, attachment, stale-response and service-worker regressions.
- Browser layout and real two-account testing of this release remain pending. Billing, premium gallery authorization, optional name/age visibility and full launch review remain unfinished.
- Built in the Documents workspace with user approval after D: writes failed. This package has not been installed into D: or deployed.


## v0.24.0 — Conversation and editing reliability

- Unsent text stays with its conversation while navigating in the same tab. Drafts are held in memory only: refreshing, closing the tab or signing out clears them. Attachments are not drafts.
- Load earlier messages in pages of 200 with a timestamp/ID cursor; loaded history remains while new messages refresh. Date separators and empty-conversation guidance are included.
- Profile photos and gallery thumbnails update in place instead of redrawing the screen and interrupting a form.
- Validation and request errors preserve current form fields. Profile editing has a Cancel control and duplicate-save protection. Failed sign-in/save requests restore the submit button.
- Offline sends are stopped before upload, with clear feedback. Delayed chat updates show a retry notice. Late inbox responses after logout are ignored.
- Keyboard focus indicators and reduced-motion support improved. Assets/cache identify v0.24.0.
- No SQL migration, project switch, remote deployment or live-user data changes.
- Verified with JavaScript syntax checks; simulated 450-message pagination (including equal timestamps), conversation races, drafts, offline sends, failed login/profile saves, session refresh and service-worker regression tests. Browser QA with simulated data confirmed 220-message history, switching-chat draft retention, and failed-profile-save recovery.
- Live two-account tests, email delivery, uploads, moderation and account deletion still need verification on the actual Supabase project. This is a testable beta update, not an audited public-launch release.


## v0.23.0 — Core beta fixes

- Chat displays the latest 200 messages, in chronological order. A late response from an earlier conversation cannot overwrite the selected conversation.
- The chat poll avoids overlapping with itself and preserves scroll position when reading older messages. It waits for voice playback to finish before replacing the message list.
- A failed refresh after sending no longer removes a saved attachment. Recording and attachment preparation stay tied to the original conversation.
- Concurrent requests share one session refresh. Temporary startup failures offer a retry while keeping the stored session. An invalid saved session still prompts sign-in.
- The release launches directly into the live app. The service worker caches the versioned app assets and clears only old Vibely caches.
- Verification used JavaScript syntax checks and simulated auth, chat, and service-worker requests. Browser and live Supabase checks are pending. This release needs no database migration.

## v0.22.0

This build uses the Spark Supabase project `qhnynlpnqsmytpodzmbx`. The app offers email and password sign-up, confirmation links, password recovery, profile setup for adults, photo galleries, discovery preferences, social profile links with per-link visibility, intro requests, accepted matches, chat, reporting, blocking, moderator review, and self-service account deletion.

## Email confirmation

After sign-up without a session, members see a confirmation screen with their email and a resend action. An unconfirmed sign-in opens the same screen. Resend uses Supabase `/auth/v1/resend` with `type: signup` and a return URL to this app; the UI waits at least a minute between requests. Real email delivery and redirect configuration still require testing with a mailbox.

## Message reporting

Members can report an incoming message or a profile with a selected category and explanation. A database trigger verifies the reported message belongs to the other participant in an accepted match and copies the message text for moderator review, so the browser cannot invent the evidence. Existing reports default to Other. Migration: `supabase/20261123_message_reports.sql`.

## Profile personality

Members may select up to five of twelve interests and answer one optional conversation prompt. The profile editor, own profile and discovery card show the saved data. The database limits allowed tags and answer length. Older profiles receive empty defaults. Migration: `supabase/20261123_profile_personality.sql`.

## Chat inbox

Matched conversations are ordered by their latest visible message. The inbox shows a preview, time, and unread count; a conversation without messages shows its intro. Previews are escaped before rendering. The inbox refreshes while open without replacing the message composer. The latest-message query uses a recent 500-message window; older quiet chats fall back to their match date.

## Chat receipts

The `spark_messages.read_at` column records when the recipient opens a matched conversation. A trigger stamps database time; only the recipient has a permitted update path, and the authenticated role can update only `read_at`, not message text. Both participants may read the timestamp on their accepted, active match. Unread messages appear in the desktop and mobile Chats badges. The active chat polls every five seconds; other views check unread counts every fifteen seconds. The migration is `supabase/20261123_message_receipts.sql`.

## Sending limits

The database limits each account to 25 intros in a rolling 24 hours and 30 chat messages per rolling minute. A transaction lock serializes concurrent sends from one member; server time sets creation timestamps and new messages start unread. The interface also prevents repeated clicks while a send is pending. Migration: `supabase/20261123_spam_limits.sql`. The live two-account conversation has produced messages from both senders; rate-limit edge cases still need a live check.

## Rich chat

Messages identify the sender and use separate left and right layouts. The composer accepts emojis and safe HTTPS links, takes or chooses a photo, and records a voice note on supported browsers. Tap the microphone once to start, again to stop and preview, then Send. The browser compresses photos to WebP; each uploaded image or audio note is capped at 5 MiB. A private Storage bucket checks active match membership before upload or download, and a message trigger verifies the uploaded file belongs to the sender and conversation. Migration: `supabase/20261123_chat_media.sql`. The account deletion function removes both participants' chat media before cascading their match. One media message reached the live database; camera and voice playback across devices still require testing.

## Private Activity add-on

The premium and profile screens show an optional, separately entitled Private Activity setting. It is locked unless trusted billing code grants a nonexpired entitlement; the browser cannot grant or extend one. When enabled, opening an incoming message writes a private view marker for the recipient's unread badge but does not stamp a public `read_at` receipt. The database read trigger also rejects direct attempts to stamp a receipt while the mode is active. Switching the setting off does not reveal reads that happened in private mode; earlier public Seen receipts remain visible. There is no online status, last seen, typing indicator, checkout, or price in this beta. Migration: `supabase/20261123_private_activity.sql`. Billing webhook provisioning and a live paid-account test remain pending.

## Conversation tools and reporting

Members can pin or mute a match privately, search by name or recent message, and react to a message with one of six emojis. Pinned chats sort first; muted chats keep their own unread count but do not contribute to the global Chats badge. Database policies restrict reaction reads and writes to active matched participants and conversation controls to their owner. Migration: `supabase/20261123_conversation_tools.sql`.

The report insert privilege was missing the `category` and `message_id` columns; those grants are repaired. A message report captures its attachment path and type from the verified message on the server. A moderator can review the reported photo or voice note even if the match is later blocked. Ordinary members cannot forge media evidence or access another match's media. Migration: `supabase/20261123_report_media_fix.sql`. A real moderator account is still needed for end-to-end review.

## Owner console and member outreach

The footer © opens an owner PIN prompt after a five-second hold without press feedback. The PIN hash is stored privately in Supabase, never in browser code or this repository. The owner must also be a signed-in member assigned to `spark_owners`; the 30-minute server unlock is required for all pricing and campaign writes. Five failures lock attempts for fifteen minutes. The confirmed avit test account has been assigned as owner; verify the browser sign-in and PIN flow on the live site. Migration: `supabase/20261123_owner_console.sql`. The actual PIN hash was provisioned directly into the private schema without recording the password in a migration file.

The console edits per-currency INR/USD/AUD monthly or yearly plan prices, benefits and descriptions, and scheduled percentage campaign drafts. The member premium screen reads the active prices and campaigns. Checkout and redemption-limit enforcement are not connected. The console lists aggregate member intros, matches, messages and last saved activity, which does not prove app presence. Members opt in to at most two official in-app product notices per week; these appear on their profile and never impersonate a match. No notices were sent by this build.

`supabase/20261123_discovery_tiers.sql` adds payment-provisioned member tier entitlements and a server-filtered discovery weight. Three paid candidates may appear before one rotating Basic candidate, subject to each member's filters and visibility. No paid membership was provisioned. No verification claim or guaranteed likes are generated.

## Profile history

My profile now includes dated Timeline, Sent, Received, Passed, Chats, Blocked, and Gifts tabs, plus real intro, match, chat and pass counts. Intro and block timestamps were already stored; future accepted/declined matches get server timestamps and future Pass actions are saved per member. Historical accepted matches have no known acceptance timestamp and are not assigned an invented date. The first chat date and message count come from a caller-scoped aggregate. Gifts remain an honest empty state until checkout and recipient consent exist. Migration: `supabase/20261124_activity_history.sql`. The owner account is now assigned to the confirmed `avit` profile and the private PIN hash is configured; no live owner browser session was used in this build.

## Run locally

In a VS Code terminal opened in the project folder, run `python -m http.server 5173 --bind 127.0.0.1`, then open `http://localhost:5173/`. The app needs internet for Supabase. Refresh after updating to replace old service-worker assets.

## Before public launch

In Supabase Authentication → URL Configuration, verify Site URL `https://spark-plum-beta.vercel.app/` and Redirect URLs `https://spark-plum-beta.vercel.app/` and `http://localhost:5173/`. Test email confirmation, password recovery, gallery upload, two-account matching and chat receipts, blocking, moderation, and account deletion with real accounts on the final domain. No moderator has been assigned by this build. Profiles still use self-declared age; identity verification, billing, calls, and push notifications are pending.

All public Spark tables use Row Level Security. The browser includes only the public project URL and publishable key in `config.js`. Never put a service-role or other secret key in the browser or repository.


## v0.31.0 — Free launch and early-member messaging
Replaced the public premium price preview with a free-launch page for everyone. Added local/global friendship copy, free feature list, and a clearly planned early-member loyalty offer with no guaranteed discount or date. Existing owner pricing records are untouched; checkout remains inactive. Private Activity entitlement checks remain intact. No loyalty rewards engine or payment system is claimed.


## v0.32.0 — Owner packages and ticker
Owner dashboard now has Members search, package assignment and revocation, Wingman request placeholder, ticker editor and audit history. Supabase package assignments require a PIN-unlocked owner session and are recorded in an audit table. Plus/Gold/Signature and Private Activity map to existing enforced entitlements. Wingman Assist, Spotlight and Gifts are recorded packages awaiting member-facing fulfilment; they do not send introductions or gift cards. The ticker is off by default and can be edited by the owner. Migration: `supabase/20261201_admin_packages_ticker.sql`, applied to project `qhnynlpnqsmytpodzmbx`. The members list still has a 500-profile cap.


## v0.33.0 — Owner entry
The footer now shows Vibely © 2026. Holding the copyright button for five seconds while signed in opens the owner PIN dialog on desktop or touch. The dialog supports keyboard hold, Escape to close and a lock icon to reveal the entered PIN. Unlock still requires owner account membership and the server-side hashed PIN. No PIN is stored in code.


## v0.34.0 — Friendship onboarding
Added an expandable four-step guide to Discover, including profile setup, age/gender/city/goal filters, sent/received requests, and accepted chat. Clarified one-account loyalty guidance and the planned review-based verification process. Online presence, verification badges and loyalty rewards are not implemented and are labelled accordingly. Owner PIN change still awaits the user. This release is not a completed public launch.

## v0.36.0 — Combined member discovery
Discover now includes For you today, Browse everyone, New to Vibely and One at a time. Daily recommendations rank shared interests within the existing daily rotation and show up to six eligible profiles. New to Vibely uses actual profile creation timestamps within 14 days. Cards open the full profile, with photo galleries, prompts, introductions, blocking and reporting. Introduction dialogs include the member's prompt answer as context.
Existing age, gender, same-city and goal preferences remain saved through Supabase. Extra city-text, interest, first-name and view preferences are saved per account in browser storage and do not sync across devices. Recommendations are included during launch. Results use the existing 200-profile loading limit. Groups and live presence remain future features.
Validated with discovery, Wingman, feature, regression and photo checks. A production two-account walkthrough is still required before public launch.

## v0.36.2 — World-map hero for signed-in members
Discover now reuses the approved world-map photo hero for signed-in members in grid and single-profile views. The member call to action scrolls to discovery controls. Carousel initialization now runs when the shared hero is rendered on both signed-out and signed-in pages. Existing discovery filters and member actions remain available below the hero.
