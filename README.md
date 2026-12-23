# CoAE X alumni network

The working site runs on [Neon](https://br-green-hat-bica3r14-coae.compute.c-5.ap-southeast-1.aws.neon.tech/). Add /admin/ to the address to use the separate admin page. The original logo and app icons are unchanged. The campus illustration is inspired by Chennai.

## Login and connection update

The admin and alumni pages use independent cookies, including when open in different tabs. The first-use admin code field is visible on /admin/. A password change and its new session commit together. The API retries a transient database read once and never automatically replays a failed write. If the network interrupts a password update, try signing in with your new password before requesting a reset. A fresh visit without a session cookie can display the login page without waking Postgres.

## First use

1. Use the administrator email and original password supplied by the owner. Enter the separate one-time setup code and choose a new password. Keep the setup file private.
2. In Manage, select Add alumni and enter the student's name, date of birth, email and optional batch. Copy the invitation once and deliver it privately. No email service is configured. The temporary password expires after seven days. Reset sign-in invalidates old sessions and passkeys.
3. Alumni sign in, change the temporary password, choose a display name and optionally add a passkey. To register more devices, use Profile → Security within ten minutes of signing in. Passkeys belong to the site hostname. Register new passkeys after moving to another hostname.
4. The administrator can moderate content from Home or Group chat. All groups are open to all signed-in members. Chat checks for messages every 8.5 seconds near the top of the newest page. Select Refresh to fetch the latest manually.
5. Install from the page or the browser menu. In Safari on iOS choose Share → Add to Home Screen. Private data requires an internet connection.

## Retention and privacy

New posts and messages expire after 48 hours by default. Manage allows any whole number of hours from 28 to 168. Changes apply to future content. Replies, photos, bookmarks, likes and reposts cannot outlive the parent. Queries exclude expired records immediately. A Neon trigger runs cleanup every ten minutes. A device download or screenshot is outside this policy. Accounts, private details, profiles and public passkey records persist until removed. Administrators can permanently delete an account. Only collect details with permission.

Passwords use salted scrypt. Sessions use random HTTP-only secure cookies and server-side token hashes. Public signup is disabled. The admin URL is unlisted and protected by server-side role checks. Never put a database URL or setup file in public or in source control. The source package contains no actual administrator passwords, original key files, account data or connection strings.

## Build

Use Node 24. Run these commands from the extracted project.

```sh
npm ci
npm run build
npm test
npm run pack:neon
```

The main source is app.js and public/style.css. The build generates the JavaScript bundle and both HTML pages. The Neon pack script generates dist/index.mjs and dist/public. Zip the contents of dist at the archive root for a Node 24 Neon function. Set PORTAL_ORIGIN to the exact HTTPS origin without a trailing slash. Neon provides DATABASE_URL. Set a schedule trigger on /cleanup every ten minutes. The live project already has its schema and trigger.

For an empty database only, run schema.sql once. Set DATABASE_URL, START_EMAIL and START_PASSWORD privately in your shell, run node lib/seed.mjs once and keep the resulting code private. Clear the three variables afterwards. Do not seed the live database again.

## Netlify deployment

The separate Netlify project coae-x-alumni has the production database environment variable. Netlify rejected the complete production deployment due to exhausted account credits. The earlier partial build is protected by team sign-in. When credits are available, use the full project, including netlify.toml and netlify/functions. Do not upload public alone.

```sh
npx netlify-cli login
npx netlify-cli link --id 56ca0391-45d2-4bf9-bdd8-3737ddb2eb6b
npx netlify-cli deploy --build --prod
```

After the complete build succeeds, keep team protection on non-production deployments and let production visitors reach the app login. Check the URL environment variable matches the main site origin. Netlify's scheduled function also runs cleanup, so only one scheduler is necessary. Sign in with your password on the new domain and add a new passkey. Review usage before inviting a large cohort.

## Checks

The automated tests cover password hashing, access control, request origin, routing, app assets, session separation and connection retries. During deployment, tests used disposable accounts, Chromium desktop and phone-sized windows, and a virtual WebAuthn authenticator. Test a physical phone before a large rollout.

