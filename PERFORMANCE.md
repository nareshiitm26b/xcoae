# XCoAE 1.2 Pro performance notes

The handoff reported a successful text-only write with 2.32 seconds waiting for the server. The separate images show requests waiting about 173 and 199 ms. Those screenshots do not identify the action or split platform startup, network, SQL and database wake time.

## Trace

The browser sends JSON to the same-origin Netlify function at /.netlify/functions/api. The previous authenticated Home reload called me, then info, then list. That was one session query, two queries for session plus metadata and two for session plus page. Each list used the timeline index order, 30 rows, author details and per-row aggregate subqueries. Photos were already loaded separately. Posting awaited session lookup, quota update and INSERT then reloaded list, even for a single line of text. Thread replies also fetched the original again.

The new start action scopes metadata and the first timeline page to a valid session in a single SQL request. Temporary users do not receive feeds. Standard pages keep descending ID pagination and the 30-item bound. Avatar revisions and a photo flag travel with text. Image content is lazy-loaded and profile pictures are batched separately. The Neon HTTP query client is reused across warm calls. The optional Neon Functions adapter keeps its existing pg pool.

A text write checks the session and executes one statement for its quota, ownership context, parent/quote validation and insert. A photo write keeps its additional rate limit. The function returns the saved row without echoing the photo. The browser updates only after confirmation, reuses the compressed upload, and retries the same draft with the same request ID. A different draft is a new send. Deduplication is scoped to a single member and persists while the row exists. Optional push dispatch uses the function background lifetime when available.

Atti checks for new messages, edits, removals and short-lived typing state about every 2.8 seconds while open. Home checks for changes near the top every 10.5 seconds and periodically reconciles reactions. Only recent visible IDs and changed data are involved in normal polls. Hidden tabs pause polling. This is polling, not a persistent socket. Higher activity will consume function and database usage.

## Local comparison

Chromium with disposable PGlite, 390 × 810 viewport, synthetic accounts, 20 initial text posts and four navigations per version. Each was followed by two immediate writes. Both builds had a simulated 60 ms wait **per database query**. The timer includes browser interaction and DOM detection. TTFB comes from browser resource timing. No actual Neon, Netlify or Web Push service was measured. The figures are medians rounded to milliseconds.

| Metric | 1.1 | 1.2 Pro |
| --- | ---: | ---: |
| Navigation to expected first post | 852 ms | 839 ms |
| Home API calls / DB calls | 3 / 5 | 1 / 1 |
| Final feed request TTFB | 157 ms | 106 ms |
| Initial feed API bytes, first run including setup data | 5,275 | 6,540 |
| First click to visible saved post | 601 ms | 338 ms |
| Second click to visible saved post | 703 ms | 315 ms |
| First write TTFB | 213 ms | 164 ms |
| Second write TTFB | 219 ms | 165 ms |
| Write plus refresh API calls / DB calls | 2 / 5 | 1 / 2 |
| First send response bytes, first run including follow-up reads | 5,311 | 281 |

The startup payload grew with added fields and the desktop/browser rendering cost varies. The measured difference in total Home time is small. The largest clear gain is removing the full re-read after a successful post. The baseline used the supplied 1.1 archive, not an independently checked-out GitHub build. These are development measurements, not production targets.

Run node tests/benchmark.mjs after building and installing Chromium. The output lists run, operation, elapsed milliseconds, query count, action names, then TTFB and response bytes for each action. For 1.1 use the same script with the original local fixture, which has no migration. Use CHROME_PATH to select a local executable if necessary.

## Preview checks

Repeat the comparison on an isolated preview using a test account. Compare first visits after inactivity with repeat visits, using the same device, connection and data size. Filter Fetch/XHR by api and inspect the action. Record start, list and write separately. Check the browser Timing tab for Server-Timing values db1, db2 and handler. These measure elapsed query calls and handler work including external waits, not pure database execution time. Check elapsed time before the handler separately using hosting metrics. Avoid sharing headers, cookies, real message text or private network captures. Compare function and database regions and check wake activity before changing hosting settings. There is no reliable production latency or cold-start measurement in this release.

## Hosted preview follow-up

The local comparison above describes the first 1.2 build. The first Netlify preview showed a single text write spending 1,224 ms in the function, split between two database calls. Repeated calls varied considerably. The revised preview validates the session, applies the per-member posting quota and inserts a normal text message in one SQL statement. A duplicate send may still need a lookup. Image uploads retain a separate quota. Active group and Home polls now include session validation in their single read. Password login combines the existing rate checks and member lookup, and creates the session and security event together. Password hashing settings remain unchanged. Server-Timing excludes network travel to the browser and should not be interpreted as total page latency.

## Navigating between tabs

The open tab reuses up to 16 recent first pages for two minutes while refreshing them in the background. Sign-out clears the cache. A full reload starts with a fresh authenticated read. Expired posts are filtered before rendering. The preview fetches the personal feed after Home appears. The thread view can display the tapped post immediately and requests the current original and replies together. Feed, directory and batched photo reads now include session validation in the same SQL statement. The Members detail request is separate and never goes into the page cache. The browser test holds back server responses while switching tabs and opening a post.

## 1.3 Astra

The 1.2 photo path checked the session, updated the upload limit and then wrote the post in three sequential database calls. The 1.3 path combines those operations with ordered album storage in one statement. This is verified by the Server-Timing assertion in tests/astra.test.mjs. A retry may need a second query. Push delivery runs separately using Netlify waitUntil. Text-only posts already took one foreground database call in 1.2.

The browser resizes two files at a time, keeps bytes outside feed responses, starts visible image loads during rendering and fetches up to four tiles per call. Only four album tiles render in the feed. Previously viewed tabs can reuse a recent page for 3.5 seconds without a new request. The Home update interval is six seconds and Atti uses 2.2 seconds when visible. These intervals increase active polling traffic relative to 1.2. Measure actual response time on the target network before drawing conclusions about latency.
