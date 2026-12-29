# XCoAE 1.3 Astra

Private alumni portal for Centre of Academic Excellence, Saidapet. This is a source update for the existing GitHub → Netlify → Neon project. It contains both the administration portal at /admin/ and the alumni portal at /. Use the **whole repository**, not just the public folder or Netlify Drop.

## Start here

Keep existing accounts and passwords. On a 1.2 database, test migrations/1.3.sql on the isolated preview first. It adds album photos, a birthday reminder marker and storage for an optional server-generated notification key pair. Read migrations/README.md before any approved database operation. Do not run schema.sql, admin:create or admin:reset on an installed site during this upgrade.

### 1. Make an update branch

The last verified Netlify publish used main at ef8990c in nareshiitm26b/xcoae. This update builds on the released 1.2 Pro code. Check for changes since that commit before replacing files. Open your existing repository in VS Code. Run these commands in its terminal.

```sh
git status --short
git remote -v
git fetch origin
git switch main
git pull --ff-only origin main
git log -1 --oneline
git diff --name-status ef8990c..HEAD
git switch -c update-1.3-astra
```

Start with a clean working tree. If you have unsaved work or newer commits, preserve those changes and compare the affected files in VS Code before copying. If update-1.3-astra already exists, switch to it and inspect its existing changes. Never delete main.

Extract the ZIP to a temporary folder. Copy its contents into the repository root, beside the existing package.json. Allow replacement of the matching project files after review. Keep .git and local environment files in place.

```sh
npm ci
npm run build
npm test
npx playwright-core install chromium
npm run test:browser
node tests/notifications.mjs
git status --short
git diff --stat
```

Use Node 24. For an existing Chrome or Chromium executable, set CHROME_PATH to its absolute path instead of installing Chromium. Unit and browser tests use disposable local PostgreSQL with synthetic records. No live database is required. For a local timing experiment run node tests/benchmark.mjs. See PERFORMANCE.md for what it measures.

### 2. Prepare an isolated preview

1. In Neon, use a separate schema-only preview branch with synthetic accounts, or create an empty test branch and install schema.sql there once. Keep production data and access credentials out of previews. For a new test database, apply migrations/1.2.sql followed by migrations/1.3.sql. For an existing 1.2 test database, apply only migrations/1.3.sql to **the preview branch only**. For an empty test branch you may create a test admin using the private procedure below.
2. In Netlify, open xcoae → Project configuration → Environment variables. Set **Functions** values separately for Deploy Previews and Production. Before opening a PR, ensure preview builds cannot inherit the live database. Keep the production settings unchanged.
3. Use the following variables. Neither the ZIP nor GitHub should contain the actual values.

| Name | Deploy Previews | Production |
| --- | --- | --- |
| DATABASE_URL | TLS connection string for isolated preview only | Keep the existing Neon connection |
| PORTAL_ORIGIN | Exact HTTPS preview address, without a path | https://xcoae.netlify.app |
| VAPID_PUBLIC_KEY | Optional test public key | Separate production public key |
| VAPID_PRIVATE_KEY | Optional test private key | Separate secret production key |
| VAPID_SUBJECT | Contact URI such as mailto:owner@example.test | Site owner's mailto contact URI |

No new environment variable is required. Keep any existing complete VAPID configuration. Otherwise the server creates a dedicated Web Push signing identity in the private push_identity table on first setup over HTTPS. Never publish that table or its backups. Browser code receives only the public key. Use a separate database for previews. On Android, respond to the notification invitation, then grant the browser and OS permission. Each endpoint belongs to a single signed-in session. Delivery depends on browser support, system permissions, connectivity and an active session. Signing out disables alerts for that session. Opening an alert leads to the matching portal.

### 3. Open the pull request

Stage only reviewed paths. These commands assume you made no unrelated changes. Inspect the staged file names for secrets or real data before committing.

```sh
git add .gitignore README.md CHANGELOG.md PERFORMANCE.md app.js build.mjs neon.mjs pack.mjs package.json package-lock.json netlify.toml lib netlify public tests migrations licenses schema.sql
git diff --cached --name-status
git diff --cached --check
git commit -m "Update XCoAE to 1.3 Astra"
git push -u origin update-1.3-astra
```

In GitHub select Pull requests → New pull request. Choose base main and compare update-1.3-astra. Create the PR. Keep it unmerged. Open the Netlify Deploy Preview link from the PR. Set the preview PORTAL_ORIGIN to its exact address, for example https://deploy-preview-2--xcoae.netlify.app if the PR number is 2. Rebuild the preview after updating the variable. Credentials and passkeys for the live hostname should not be used on a preview.

### 4. Check the preview before release

- Sign in with a synthetic admin and invited alumni account. Check temporary password setup, password login and a new device passkey on the preview hostname. Test both roles separately.
- Try an empty feed, then create text and photo posts. Reload and check counts, order, pagination, bookmarks, failed sends, edit, delete and replies. Try mentioning someone by typing @ and choosing a member from the list.
- Tap a row in Members to open a details-only profile. In Edit profile, independently enable sharing of a phone number or full date of birth with signed-in members. Both switches start off. Test with a second account. Change your display name, photo, bio and contact details. A new sign-in email requires the current password. This changes the login address immediately and does not send a verification email.
- Open Atti in two sessions. Check sending, typing, quotes, incoming messages, editing, deletion, the group list and admin logo controls. Chats remain visible to all signed-in members, as in 1.1.
- Install on a phone. Choose notification categories, save, then open Profile → Settings → Notifications → Allow device notifications. Test the OS prompt, a background notification and sign-out. A device subscription belongs to a signed-in session. Re-enable it after signing in again. A browser subscription has one active account at a time. Invitations do not send emails.
- Birthdays use India time. The production Netlify job checks every ten minutes from 9 to 10 AM IST, starting at 9 AM. A subscribed device gets at most one birthday digest per day. Preview schedules stay off. A member must enable **Announce my birthday**. Other members need Birthday reminders turned on. The reminder never includes the birth year. Contact sharing is independent of birthday reminders. Administrators retain their existing access to the member registry.
- Try light and dark mode, portrait and landscape, the keyboard in Atti and app restart. Reload shortcuts and pull-to-refresh are suppressed where supported. Browser menus, operating system controls and accessibility settings can override web zoom or reload restrictions. Opening a photo remains available.
- Review PERFORMANCE.md and repeat the timing checks with representative preview data. Check the Netlify build log and functions. Test the preview with real devices before approving release.

### 5. Approved production rollout and rollback

After the owner accepts the preview and migration, verify a recovery point, follow migrations/README.md and apply only migrations/1.3.sql to the existing production database. Confirm the 1.2 application still works. Merge the PR into main. Netlify builds from the root using npm run build, publishes public and bundles netlify/functions. Check the deployed commit and run the sign-in, Home, photo, Atti, notification and moderation checks again. The scheduled cleanup function runs every ten minutes. Do not configure duplicate schedules.

If the application fails, restore the last working Netlify deploy and revert the PR in GitHub before the next main build. Leave the added columns and tables in place. For database recovery follow the separate plan in migrations/README.md. A code revert alone cannot reverse database changes.

## Appendix for a blank test installation or a separate recovery request

Run from a trusted terminal after `npm ci`. These commands write to the configured database. Keep the terminal output private. Never run these commands as part of a public build.

In Bash, set the database connection and the exact admin email without typing a secret into command history.

```bash
read -rs -p 'Neon connection string: ' DATABASE_URL
echo
read -r -p 'Admin email: ' START_EMAIL
export DATABASE_URL START_EMAIL
unset START_PASSWORD
```

**Existing admin who needs a replacement temporary password** — This resets only the matching active administrator, revokes their passkeys and invalidates their sessions. The script prints a new random temporary password once.

```sh
npm run admin:reset
```

**New, empty database only** — First run schema.sql, migrations/1.2.sql and migrations/1.3.sql in order in the Neon SQL editor on that blank branch. Set the private variables above. The creation command refuses to insert another admin if one already exists.

```sh
npm run admin:create
```

Store the generated temporary password privately and clear the variables.

```sh
unset DATABASE_URL START_EMAIL START_PASSWORD
```

Sign in at `/admin/` within seven days. A temporary session lasts at most 15 minutes and allows only the password change. An administrator can reset an alumnus from **Manage → select member → Reset sign-in**. That reset also revokes the member’s passkeys and sessions.

## Passkeys and sign-in help

- For either role, open **Profile → Settings → Security & passkeys → Add passkey**. On mobile, **Menu → Security & passkeys** is also available. After ten minutes, confirm your password when prompted and tap Add passkey again.
- Use a supported browser with a device screen lock. If a slow connection delays the device prompt, follow the on-screen prompt to tap again. If multiple accounts are saved, select the matching admin or alumni account.
- If the hostname changed, sign in with the password on the new site and register a new passkey there. Use **Security** to remove an old registration. Removing a registration from the portal does not delete the device's local copy.
- If the portal shows a different address, verify PORTAL_ORIGIN and open that exact site. A generic service error can indicate an incomplete functions deployment or hosting access restrictions. For database errors, verify DATABASE_URL and the original schema in the correct branch.
- The normal signed-in session lasts seven days. Admin and alumni use separate cookies. Passkey registration and login require device verification.

## Photos and content

Select up to eight photos per post, reply or group message. Tap any tile to view the album, swipe or use arrows to browse and save a photo. One member can upload 20 photos per hour. JPEG, PNG and WebP inputs up to 16 MB are resized locally to a maximum edge of 1080 pixels, with WebP encoding and a JPEG fallback. Downloads contain the compressed version. The feed groups up to four nearby photos per request and reuses up to 18 photos in memory. A failed photo can be tapped to retry. The app clears its photo cache on sign-out and evicts expired items.

Posts and messages expire after 48 hours by default. **Manage → expiry** changes the duration for new content from 28 to 168 hours. Replies cannot outlive their parent. Account details and passkeys persist until removed. Screenshots and downloads remain outside the portal's control.

## Optional Neon Functions build

```sh
npm run pack:neon
```

The generated dist folder contains index.mjs and public/. Package those two entries at the archive root for Neon Functions on Node.js 24. Supply DATABASE_URL and PORTAL_ORIGIN. When using this host alone, schedule an authenticated Neon trigger for /cleanup every ten minutes.

## Verification

`npm test` runs unit and database checks against disposable data. The browser suite uses local PostgreSQL via PGlite and two virtual WebAuthn authenticators. It never connects to your Neon project.

```sh
npm run build
npx playwright-core install chromium
npm run test:browser
node tests/notifications.mjs
```

If you already have a Chromium executable, set CHROME_PATH to its absolute path instead of installing another browser. For a final device check, test each role on the production hostname in your phone browser, including one password login, one passkey login and a photo post.

## Project files

- app.js, lib/passkeys.js and lib/photos.js contain the browser logic. Edit public/style.css for styling.
- build.mjs regenerates public/app.js and both HTML entry points.
- netlify/functions/api.mjs handles authenticated requests. lib/security.mjs handles password hashing. lib/seed.mjs is for private administration.
- schema.sql is for a blank database. netlify/functions/expire.mjs invokes its cleanup routine.
- tests/ contains the automated tests. The package lock pins the dependency versions.

## Deployment guard for the update-1.3-astra pull request

For this repository, Netlify builds bind Deploy Previews to the exact DEPLOY_PRIME_URL supplied by Netlify. This takes priority over the manual preview origin setting above. A preview connection must match the approved Neon preview endpoint in lib/preview.mjs. The function forces the dedicated xcoae_12_preview database name for the isolated 1.2 and 1.3 tests. It will reject any production endpoint. Deploy Previews can use an existing preview-scoped DATABASE_URL or the optional preview-only XCOAE_PREVIEW_DATABASE_URL secret. Do not use production credentials here. The scheduled cleanup function is disabled for preview builds. The main site uses the existing production configuration. A preview and the live site have separate passkeys.
