# XCoAE 1.1

Private alumni network for Centre of Academic Excellence, Saidapet. This ZIP contains the full source, built web assets, Netlify Functions, the Neon Functions adapter, the original database schema and local tests. It contains no production passwords, database credentials or member records.

## Upgrade an existing installation

1. Keep the current Neon database. Version 1.1 works with the original schema. **Skip schema.sql and admin creation** on an existing installation.
2. Extract this package and deploy the whole project using the Netlify instructions below. Check that the production function has the right database URL and site origin.
3. Open `/admin/` on the published site. Use the existing admin email and current password. If the account has never completed setup, enter its unexpired temporary password. The separate setup code has been removed. If the password was lost, expired or previously shared, use the private recovery procedure below.
4. Choose a new password of 12–160 characters if prompted. Select **Create passkey** and confirm your device screen lock, or **Maybe later**. The password continues to work.
5. Alumni use `/`. In **Manage → Add alumni**, create and privately share each invitation. The temporary password appears once and expires in seven days. No automatic email is sent.

A legacy setup hash is ignored and cleared after the temporary password changes. Existing completed accounts keep their passwords and passkeys. Do not restore an older deployment that requires a separate setup code after provisioning new admins.

## Netlify with Neon Postgres

Use Node.js 24 and npm. Run the commands from the extracted folder containing package.json. The web UI requires the backend functions, so a static upload of public/ alone cannot sign anyone in.

In Netlify, configure these variables for **Functions** in production before deploying. Redeploy after changing them.

| Variable | Value |
| --- | --- |
| DATABASE_URL | Your private Neon Postgres connection string with TLS. |
| PORTAL_ORIGIN | The exact main HTTPS address, such as https://coae-x-alumni.netlify.app, with no path. If omitted on Netlify, the app uses the platform's URL variable. |

Use the same hostname for the portal, admin page and passkeys. For an independent staging site, use a separate database and its own origin. Keep credentials out of the public folder, source control and build logs.

For a Git deployment, connect the project root. The included netlify.toml runs `npm run build`, publishes `public` and bundles the functions in `netlify/functions`. Alternatively, deploy from your terminal to the existing site.

```sh
npm ci
npm run build
npm test
npx netlify-cli login
npx netlify-cli link
npx netlify-cli status
```

Check that the selected project is correct before publishing.

```sh
npx netlify-cli deploy --build --prod
```

Open the main published address. Verify both portals and one test post. Netlify's scheduled function runs cleanup every ten minutes. Keep only one cleanup schedule per database.

## Private admin recovery or first installation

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

**New, empty database only** — First run schema.sql once in the Neon SQL editor. Set the private variables above. The creation command refuses to insert another admin if one already exists.

```sh
npm run admin:create
```

Store the generated temporary password privately and clear the variables.

```sh
unset DATABASE_URL START_EMAIL START_PASSWORD
```

Sign in at `/admin/` within seven days. A temporary session lasts at most 15 minutes and allows only the password change. An administrator can reset an alumnus from **Manage → select member → Reset sign-in**. That reset also revokes the member’s passkeys and sessions.

## Passkeys and sign-in help

- For either role, open **Profile → Security → Add passkey**. On mobile, **Menu → Account security** is also available. After ten minutes, confirm your password when prompted and tap Add passkey again.
- Use a supported browser with a device screen lock. If a slow connection delays the device prompt, follow the on-screen prompt to tap again. If multiple accounts are saved, select the matching admin or alumni account.
- If the hostname changed, sign in with the password on the new site and register a new passkey there. Use **Security** to remove an old registration. Removing a registration from the portal does not delete the device's local copy.
- If the portal shows a different address, verify PORTAL_ORIGIN and open that exact site. A generic service error can indicate an incomplete functions deployment or hosting access restrictions. For database errors, verify DATABASE_URL and the original schema in the correct branch.
- The normal signed-in session lasts seven days. Admin and alumni use separate cookies. Passkey registration and login require device verification.

## Photos and content

JPEG, PNG and WebP inputs up to 16 MB are resized locally to a maximum edge of 1280 pixels, with WebP encoding and a JPEG fallback. Downloads contain the compressed version. The feed groups up to four nearby photos per request and reuses up to 18 photos in memory. A failed photo can be tapped to retry. The app clears its photo cache on sign-out and evicts expired items.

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
```

If you already have a Chromium executable, set CHROME_PATH to its absolute path instead of installing another browser. For a final device check, test each role on the production hostname in your phone browser, including one password login, one passkey login and a photo post.

## Project files

- app.js, lib/passkeys.js and lib/photos.js contain the browser logic. Edit public/style.css for styling.
- build.mjs regenerates public/app.js and both HTML entry points.
- netlify/functions/api.mjs handles authenticated requests. lib/security.mjs handles password hashing. lib/seed.mjs is for private administration.
- schema.sql is for a blank database. netlify/functions/expire.mjs invokes its cleanup routine.
- tests/ contains the automated tests. The package lock pins the dependency versions.
