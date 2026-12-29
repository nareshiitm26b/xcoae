# XCoAE 1.3 Astra

- Fixed profile validation in both portals. Password confirmation is enabled only when changing a sign-in email.
- Added centred, expandable member portraits and up to eight photos per post, reply or chat message. The first four photos form a grid with an overflow count.
- A photo post now validates the viewer, enforces both quotas and saves all photos in one atomic database call. Text feeds carry counts only. Nearby photos load in batches. Recent tab switches reuse the first page for 3.5 seconds.
- Added an Android permission invitation, server-managed Web Push setup when host keys are absent and a daily birthday digest for opted-in members. The existing 1.2 database needs migrations/1.3.sql before release.

# XCoAE 1.2 Pro

## Preview update

- Recent feeds and discussions render from tab memory while the server checks for changes. Home preloads the personal feed. Sending shows a pending status until confirmation.
- Opening a row in Members shows profile details only. Phone and date of birth have separate sharing switches under Edit profile.
- The update adds lib/pages.js and tests/pages.test.mjs. It uses the existing 1.2 schema.

## What changed

- Startup now shows the XCoAE logo and progress while retrieving the session. It ends as soon as the page is ready. The synthetic college banner has been removed.
- Members opens a searchable list with one profile per row. Profiles support a photo, name, birth date, bio, phone and sign-in email. Settings brings together account editing, passkeys, notification preferences, appearance and sign-out.
- Members can edit their own text, mention a suggested member, reply to posts and quote a reply. Atti adds chronological bubbles, group information, administrator-controlled logos, quotes, member photos, typing indicators and incremental updates.
- The bell shows activity, security changes and opted-in birthdays. Installed apps offer notification preferences. Web Push on compatible devices needs VAPID configuration. Reload and zoom controls are best effort.
- Signed-in Home startup uses one query. Posting displays the committed result without a second feed download. Retries reuse a per-draft identifier. Session and passkey role checks stay in place. The login screen prepares a passkey challenge earlier and supported password managers can update their account label after profile changes.
- This version requires the separate, additive migration. Existing passwords and passkey registrations are retained. No real account or deployment is included.

## File inventory relative to the 1.1 ZIP

| Files | Purpose |
| --- | --- |
| README.md, CHANGELOG.md, PERFORMANCE.md | Installation, preview, release checks, changes and measurements |
| package.json, package-lock.json | Version 1.2.0 and locked Web Push dependency |
| app.js | Startup, directory, settings, edits, mentions, chat, notifications and refresh handling |
| lib/passkeys.js, lib/photos.js | Challenge preparation, passkey labels and small photo compression |
| lib/activity.mjs, lib/push.mjs, lib/maintenance.mjs | New SQL projections, feed queries, push delivery and cleanup |
| netlify/functions/api.mjs, netlify/functions/expire.mjs | Authenticated routes, timing and scheduled cleanup |
| netlify.toml, neon.mjs | Service worker revalidation, adapter asset list and cleanup |
| migrations/1.2.sql, migrations/README.md | Reviewed separately from the base schema, with preflight and rollback guidance |
| build.mjs, public/index.html, public/admin/index.html, public/app.js | Build script and regenerated entry points |
| public/style.css, public/sw.js, public/manifest.webmanifest | Responsive UI, push handling and installed app branding |
| tests/local.mjs, tests/browser.mjs, tests/pro.test.mjs, tests/benchmark.mjs | Disposable migration, browser flows, privacy, retry and performance checks |
| public/campus.webp | Removed. Delete this retired file from the update branch if tracked. |
| .env.example | Omitted from the delivery per the no-environment-files requirement. No need to remove an existing placeholder-only template in Git. |

The base schema, seeding commands, core password hashing, original unit tests, fonts, app icons, licenses and optional Neon build script remain available.
