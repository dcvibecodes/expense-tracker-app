# Spend Less v5.3.0

Personal expense tracking PWA with SQLite database. Part of a unified suite with Invest More.

## What's New in v5.3.0

- **Keyboard shortcuts** — press `?` to open a **Keyboard shortcuts** modal styled with Spend Less's existing modal, input and button tokens in both themes and phone width. `Cmd/Ctrl+K` switches to Reports and focuses the visible search box (desktop or mobile); `N` switches to Tracker and focuses Details (opening the mobile bottom sheet on phones); `Esc` closes one top layer per press — confirm dialog, shortcuts modal, mobile add sheet, mobile filter sheet, edit modal or note modal; `Cmd/Ctrl+Enter` saves the open edit/note modal, or submits the add-expense form when it is open/focused.
- **One shortcut definition** — added `public/shortcuts.js` as the single source of truth for matching and the sheet. Single-letter keys ignore inputs, textareas, selects and contenteditable fields, respect IME composition, and add no visible phone UI.
- **Cache busting** — `styles.css?v=530`, `shortcuts.js?v=530`, `app.js?v=530`; service worker cache bumped to `spend-less-v14`; `/shortcuts.js` added to the unauthenticated static asset list; version 5.3.0.
- **Tests** — `npm test` (auth, smoke, and UI suites).

## What's New in v5.2.1

- **Session persistence hardening** — `connect.sid` now includes an explicit `Max-Age` alongside `Expires`, so it is unambiguously a persistent cookie for iOS Home Screen/Safari (same behavior as Scrawl and Relay, which did not report random sign-outs).
- **No anonymous sessions on public traffic** — CSRF tokens are initialized only for already-authenticated sessions. `/`, `/api/session`, `/api/csrf-token`, `/manifest.json`, `/sw.js` and static assets no longer create anonymous session rows or emit `Set-Cookie` headers, removing hundreds of junk sessions and avoiding `Set-Cookie` noise on manifest/asset fetches.
- **Tests** — Added checks for `Max-Age`, absence of anonymous session cookies/rows on public paths, and updated the cookie Secure/auto coverage.

## What's New in v5.2.0

- **Update prompt hardening** — Reload now performs a cache-busted `location.replace()` with a `_spendless_reload` URL param (cleaned from the URL on boot), registers `/sw.js?v=<version>` with `SKIP_WAITING` and controller handling, and shows **Reloading…** on both the dialog button and the floating **Update ready — Reload** pill. A 5s watchdog restores the dialog, pill and buttons (and the URL param) if navigation stalls, without losing update readiness. Service worker cache bumped to `spend-less-v13`.
- **API token lifecycle + Settings cleanup** — Revoked tokens can now be permanently deleted with `DELETE /api/tokens/:id` (signed-in owner session + CSRF only; active tokens return `409 Revoke the token first`; missing tokens `404`; `idempotency_keys` rows for the token are removed). Revoke returns the server `revoked_at`. Settings → API Tokens now shows compact rows (active first, muted revoked group below), two-step inline Revoke / Delete permanently (4s confirm reset), optimistic row updates with inline errors, a separate create block with the one-time secret, and a loading state with Retry that never blocks Settings. Expense CRUD permissions are unchanged: `read` stays read-only and the opt-in `write` profile keeps create/edit/delete for single expenses. Tests: 26 passing.

## What's New in v5.1.1

- **Version bump for update-prompt verification** — advances the version so open v5.1.0 pages can detect the newer server version and show the in-app update prompt.

## What's New in v5.1.0

- **In-app update prompt with a real full reload** — App pages expose `<meta name="app-version">` and the public `GET /api/version` endpoint returns the running version with `Cache-Control: no-store`. When the server version differs, an in-app **Spend Less updated** dialog offers **Reload now** and **Later** (Escape dismisses) and warns that reloading clears unsent text; it never auto-reloads. Later keeps a persistent **Update ready — Reload** pill. Reload now registers `/sw.js?v=<new version>`, sends `SKIP_WAITING` to a waiting worker, waits briefly for `controllerchange`, then performs a full `location.reload()`.
- **Detection and service worker** — Version checks run at load, on visibility/focus/pageshow/online, and every 60 seconds. The service worker cache is bumped to `spend-less-v12`; `/api/*` stays network-only and HTML is served with `no-store` so a reload always gets the new page.

## What's New in v5.0.0

### Account Sign-In Replaces the PIN Lock

- **Workspace-style username + password account** — Spend Less now uses the same single-account auth as Invest More and Workspace: username (trimmed, max 50 characters, case-insensitive sign-in) and password (at least 8 characters, at most 72 UTF-8 bytes), hashed with `bcryptjs` at cost 12. Fresh installs require account setup — the app is no longer fail-open. Code: `auth.js`, `server.js`.
- **Sign-in / setup / migration screens** — a server-rendered, mobile-friendly page (dark-mode aware) with proper form semantics and password-manager attributes (`autocomplete="username"`, `current-password`, `new-password`, show/hide toggle). "Sign in", "Create account", "Migrate account", and "Forgot password?" flows use one `aria-live` error region, generic errors, loading/disabled submit buttons, and never prefill the username from the server.
- **Recovery code kept** — generated at setup and migration (16 uppercase hex characters, 64 bits) and stored only as a bcrypt hash in `users.recovery_hash`; shown once with a copy button and warning. "Forgot password?" asks for username + recovery code + a new password, rotates the recovery code, signs out every other session, and signs this browser in. Settings → Account → **Generate new recovery code** rotates it after confirming the current password.
- **Settings → Account (last card, matching Invest More)** — shows the signed-in username, change username (current password required), change password (current + new + confirm; signs out other sessions), generate new recovery code, and Sign out. The App Lock card, PIN UI, and **Disable Lock** are gone; account auth cannot be disabled.
- **Endpoints** — `GET /api/session` (`needsSetup`, `needsMigration`, `authenticated`, `username` only when signed in, `usernameRequired`, CSRF token only when signed in, version); `POST /api/setup`; `POST /api/login`; `POST /api/logout`; `POST /api/password`; `POST /api/account/username`; `POST /api/account/recovery-code`; `POST /api/auth/migrate`; `POST /api/auth/recovery`. All `/api/lock/*` endpoints were removed. Setup/migrate refuse to overwrite an existing account (409), and setup refuses while a legacy PIN exists (409) so an unauthenticated caller cannot take over a locked app.
- **Rate limiting** — credential endpoints use the existing in-memory limiter at 10 attempts/minute/IP per action (setup, login, migrate, recovery, password, username, recovery-code). In-memory limits reset on server restart (same limitation as before).
- **Hygiene** — login always runs a bcrypt comparison (dummy hash when no account exists) and returns the same "Incorrect username or password" error for wrong username and wrong password; username comparison is timing-safe; migration/recovery credential checks use generic errors; passwords over 72 UTF-8 bytes are rejected instead of silently truncated by bcrypt.
- **Personal access tokens unchanged** — scopes and idempotency are untouched; existing tokens keep working through migration without reissue. Token management now requires a configured account and a signed-in session (403 when no account exists, 401 when signed out).
- **Service worker** — cache bumped to `spend-less-v11`; all `/api/*` traffic (including `/api/session` and the new auth/account routes) is network-only, and the sign-in page is never cached.

### Migration from the PIN Lock — Read Before Upgrading

- **Back up first** — copy `data/expenses.db` somewhere safe before deploying.
- **What happens on first load** — an existing PIN install shows a one-time migration screen: *"Spend Less now uses a username and password instead of a PIN. Enter your current PIN and choose your new sign-in."* You can enter your current PIN or switch to the recovery code form ("Forgot PIN? Use recovery code"). Legacy PBKDF2-SHA256 and old unsalted SHA-256 PIN/recovery hashes are verified only for this migration; no PIN-verification endpoint remains afterwards.
- **Atomic migration** — on success the `users` row (bcrypt cost 12 password + recovery hashes) is inserted and the `app_lock` row is deleted in one transaction, then a **new recovery code is shown once**. A wrong PIN/recovery returns a generic error, changes nothing, and counts toward the rate limit. A DB error rolls back so the old PIN still works. Concurrent or repeat migrates after the account exists return 409.
- **API tokens** — personal access tokens keep working through migration with no reissue (both before and after the account exists). Managing tokens in Settings requires the account to be configured first, so complete the migration screen to use the API Tokens card.
- **Sessions** — the cookie name stays `connect.sid` (so existing browser sessions are not invalidated by the upgrade), and sessions authenticated under the PIN before the upgrade remain valid and are upgraded to account sessions on their next request. The browser performing the migration gets a fresh session id.
- **Rollback** — restore the database backup and run the previous version. **After migration, rolling back the code without restoring the DB will lock you out**: the PIN row is gone and the old version has no `users` table.
- **Backups/exports** — CSV export contains only expense columns and never includes password/recovery/PIN hashes or session data. Spend Less has no JSON restore endpoint; restoring the database file is the backup path (an old DB file restores the legacy `app_lock` row and therefore lands in the migration screen, not an open app).

## What's New in v4.12.0

### Expand Full Notes on Tap or Click

- **Tap or click the note icon to read the whole note inline** — on the Tracker and Reports, the full text opens under the entry (desktop) or inside the compact card (mobile), preserving line breaks and long words. Tap/click again to collapse.
- **Nothing shows while collapsed** — entries look exactly as before; there are no preview lines or ellipsis in the collapsed state.
- **Only real notes open** — the note icon is enabled only on entries that have a note; entries without one keep the faded icon and it no longer reacts to clicks. Add or change a note from Edit expense or the **Edit note** link inside the expanded panel.
- Service worker cache bumped to `spend-less-v9`.

## What's New in v4.11.0

### Pull Down to Refresh on Phones

- **Phones and phone PWAs pull instead of tapping** — on touch devices in the mobile layout the header refresh icon is gone; pull down at the top of the page to run the same refresh for the active tab (tracker, reports, or forecast). A small pill shows "Pull to refresh" / "Release to refresh" / "Refreshing…" as you drag.
- **Desktop and web keep the refresh button** — including a narrow desktop window; nothing changes there.
- Service worker cache bumped to `spend-less-v7`.

## What's New in v4.10.3

### Settings Order Matches Invest More

- **API Tokens is now second-to-last, App Lock last** — the Settings cards were in a different order than Invest More; the section order now matches. No functional change.

## What's New in v4.10.2

### API Tokens UI Now Matches Invest More

- **Same section, same look** — the API Tokens card in Settings now mirrors Invest More: identical heading, intro, name + profile row, show-once copyable token field with Copy button, and a Name/Profile/Created/Last used table with per-token Revoke. "Read only" / "Read + write" labels instead of raw `read`/`write`.
- **Same server messages** — Bearer parsing is now case-insensitive, and the invalid-token, token-name, profile, and numeric-field error strings match Invest More exactly.
- **No behavior change** — `write` still covers create/edit/delete of single expenses per this app's API; scopes, idempotency, and rate limits are unchanged.

## What's New in v4.10.1

### Fix — API Tokens UI Is Desktop-Only

- **Mobile shows a note instead of cramped controls** — the API tokens section in Settings now displays "API token setup is available on the desktop web version" on screens ≤768px; the name input, profile selector, token list, and Revoke buttons only render on larger screens.
- **No server change.**

## What's New in v4.10.0

### Personal Access Token API — External Agent Access

- **Bearer tokens with two profiles** — create tokens in Settings → API tokens. `read` (default) can run budget queries; `write` can also create, edit and delete single expenses. No custom ACLs.
- **Atomic idempotent creates** — token `POST /api/expenses` requires an `Idempotency-Key` header. Replays return `200 { id, deduplicated: true }`; a replay after delete returns `deleted: true` without recreating. Key reuse with a different payload returns `409`.
- **Fail-safe auth** — bad/unknown/revoked tokens get `401` on every route (including `/api/csrf-token`, `/api/session`, and auth routes), never fall through to session auth. Tokens never serve HTML and never reach batch, category-write, settings-write, import, forecast, auth/account, or token-management routes.
- **Hygiene** — token responses and `/api/tokens*` send `Cache-Control: no-store`; the service worker never caches token traffic; hashes only at rest; raw token shown once. Serve over HTTPS in production (tokens are bearer secrets).

### API

- Auth: `Authorization: Bearer $TEST_TOKEN`.
- `read` allows: `GET /api/expenses`, `GET /api/expenses/:id` (digits only), `GET /api/reports`, `GET /api/reports/cumulative`, `GET /api/categories`, `GET /api/suggestions`, `GET /api/details`, `GET /api/settings`, `GET /api/currency-rates`, `GET /api/charts`, `GET /api/charts/average`, `GET /api/export/csv`; `POST /api/expenses/check-duplicate`.
- `write` adds: `POST /api/expenses` (requires `Idempotency-Key`), `PUT /api/expenses/:id`, `DELETE /api/expenses/:id`.
- Always denied for tokens (403): `/api/csrf-token`, `/api/session`, all `/api/setup`, `/api/login`, `/api/logout`, `/api/password`, `/api/account/*`, `/api/auth/*`, all `/api/tokens*`, `PATCH /api/expenses/batch*`, category writes, `PUT /api/settings`, currency-rate writes, `POST /api/import/csv`, all `/api/extrapolate/*`.
- Idempotency: send `Idempotency-Key: <1-200 chars>` (header, or `idempotency_key` body fallback). Payload fingerprint is canonical JSON with numeric normalization for `amount`, `original_amount`, `exchange_rate` only. Same key + same payload → `200 deduplicated:true` (one row total, safe for concurrent retries). Same key + different payload → `409`. Deleted-resource replay → `200 { id, deduplicated:true, deleted:true }`, no new row. Failures between claim and insert leave no claim and no expense, so the key can be retried.
- Token management (signed-in browser session only, account must be configured): `GET /api/tokens`, `POST /api/tokens { name?, profile? }` → `201 { id, name, profile, token, created_at }` (raw shown once), `POST /api/tokens/:id/revoke` → `{ success: true, ok: true, revoked_at }`, `DELETE /api/tokens/:id` (revoked tokens only → `{ ok: true, id }`; active → `409 Revoke the token first`; missing → `404`).
- Rate limits: valid tokens `300/hour` per token → `429 { error: "Token rate limit reached. Slow down and try again later." }`; invalid-token attempts `60/hour` per IP.
- HTTPS note: tokens are bearer secrets — only use over HTTPS in production.
- Agent rule: a token profile is technical capability, not permission — only create, edit, or delete entries the owner has explicitly instructed, and never invent operations on your own.

## What's New in v4.9.6

### Fix — Self-Hosted Fonts Load on the Lock Screen

- **`/fonts/` bypasses the app-lock gate** — the lock middleware blocked same-origin font requests with the lock page HTML, so the lock screen fell back to system fonts. The lock screen now renders the same self-hosted Outfit/Fraunces pair as the app.
- **No database change.**

## What's New in v4.9.5

### Self-Hosted Fonts — Same Typography on Web, Mobile, and Offline

- **Outfit + Fraunces are now served locally** from `public/fonts/` with `@font-face` in `styles.css`; Google Fonts and its preconnects are gone. The app no longer depends on an external font CDN and renders the same display typography on desktop, mobile, and offline/PWA.
- **Lock screen matches the app** — the generated PIN lock page now uses the same self-hosted Outfit/Fraunces pair instead of Google-hosted Inter.
- **Offline-safe** — both WOFF2 files are precached in `spend-less-v5`; only ~100 KB total including license files.
- **No server or database change.** Static assets are network-first.

## What's New in v4.9.4

### Fix — Day-Strip Arrows Are Desktop-Only

- **Arrows hidden on mobile (`≤768px`)** — they crowded the narrow strip, sat off-center from the date pills (26px vs 24px + asymmetric strip margins), and were redundant next to touch swipe. Desktop keeps the arrows (32px, aligned with the pills); mobile gets the full-width swipeable strip back. Code: `public/styles.css` (one media-query rule; no JS change).
- **No server or database change.** Static assets are network-first, so no service-worker cache bump is needed.

## What's New in v4.9.3

### Fix — Day-Strip Arrows Show Immediately

- **Arrows no longer need a first date-click** — the day pills render at page load while the Reports tab is hidden (zero width), so the arrow-visibility check read "nothing to scroll" and hid them until a re-render. Opening Reports now re-renders the pills and refreshes arrow state on the next frame; refresh-while-on-Reports does the same; a zero-width read retries once instead of hiding. Code: `public/app.js` (`switchToTab`, `refreshActiveTab`, `updateReportDaysNav`).
- **No server or database change.** Static assets are network-first, so no service-worker cache bump is needed.

## What's New in v4.9.2

### Fix — Reports Day Strip Gets Arrow Buttons

- **Clickable `<` / `>` arrows** — the day-of-month pill row was scroll-only with a hidden scrollbar (touch/trackpad only), so a desktop + normal mouse couldn't reach later days. Arrow buttons now flank the strip and scroll it by ~240px. Code: `public/index.html` (`.report-day-scroller`), `public/app.js` (`updateReportDaysNav`), `public/styles.css`.
- **Smart visibility** — arrows hide when all days fit or the list is empty (search / Year=All); left disables at start, right at end. Touch swipe on mobile still works.
- **No server or database change.** Static assets are network-first, so no service-worker cache bump is needed.

## What's New in v4.9.1

### Fix — Android Status Bar Now Follows the Dark Theme

- **Status-bar tint matches the active theme** — on Android the top strip stayed cream (`#f5efe6`) in dark mode because `<meta name="theme-color">` was a fixed color. It's now set to `#000000` in dark and `#f5efe6` in light. Code: `public/index.html` (zero-flash inline head script), `public/app.js` (`updateThemeColor()` called from `applyTheme()`).
- **Works with the manual toggle** — the meta is updated in JS (not via a `media` query) so the in-app Auto/Light/Dark override is covered, and it's set before first paint to avoid a flash.
- **iOS unchanged** — iOS ignores `theme-color`; its status bar is driven by the static `apple-mobile-web-app-status-bar-style` and already renders dark via the page background.
- **No server or database change.** Static assets are network-first, so no service-worker cache bump is needed.

## What's New in v4.9.0

### Refresh — See Out-of-Band Edits Without a Reload

- **Header refresh button** — a refresh icon in the app header re-pulls the current tab on demand (spins while loading, shows an "Updated" toast). Code: `public/index.html` (`#refresh-btn`), `public/app.js` (`manualRefresh`).
- **Auto-refresh on return** — coming back to the app/PWA (`visibilitychange` / `focus`) re-pulls data, so edits made elsewhere (e.g. an AI agent hitting the API) show up automatically without closing and reopening. Throttled to once per 30s. Code: `public/app.js` (`autoRefresh`).
- **Returning to the Tracker tab refreshes it** — tapping the Tracker tab now reloads the list and summary; previously only Reports and Forecast reloaded on tab switch. Code: `public/app.js` (`switchToTab`).
- **Only the active tab reloads** — one `refreshActiveTab()` dispatches to `refreshAll` / `loadReports` / `loadExtrapolateData`, and auto-refresh is skipped while a modal or sheet is open so in-progress edits aren't disturbed. Code: `public/app.js`.
- **Cache-safe fetches** — tracker and chart GETs now send `cache: "no-store"` (API routes set no cache headers). Service worker cache bumped to `spend-less-v4`. Code: `public/app.js`, `public/sw.js`.
- **No server or database change.**

## What's New in v4.8.0

### Abroad Mode — Per-Entry Home/Abroad Override

- **Log a base-currency expense without leaving abroad mode** — while abroad mode is on, the Add Expense form now shows a `This entry in: Home | Abroad` pill (defaults to Abroad). Pick Home and that single expense is saved in your base currency with no conversion — no more toggling the global mode off and back on for domestic bills like home utility payments. Code: `public/index.html` (`#entry-currency-row` / `#entry-currency-toggle`), `public/app.js` (`entryIsAbroad()` helper gates the amount conversion, rate check, and duplicate-check amount).
- **Follows the global mode** — the pill only appears when abroad mode is on, and resets to Abroad after each save, on Clear, and when the foreign currency changes. The amount label and info line update live (`Amount (₹)` vs `Amount (¥)`). Code: `public/app.js` (`updateAbroadModeInfo`).
- **No server or database change** — a Home entry is stored exactly like a normal domestic expense (no `original_*` snapshot).
- **Service worker** — cache bumped to `spend-less-v3` so a deploy purges the old shell. Code: `public/sw.js`.

## What's New in v4.7.4

### Polish — Races, Offline, PWA Reload, Escape & Locale Numbers

- **Stale-report race fixed** — rapid filter/search changes could let a slower earlier `/api/reports` response overwrite newer results. `loadReports` now ignores out-of-order responses (same guard added to the item autocomplete). Code: `public/app.js`.
- **Unhandled promise rejections** — batch edit, category reorder, forecast row delete/reorder, and inline forecast edits now catch network failures and show a toast instead of failing silently. Code: `public/app.js`.
- **Service worker** — cache bumped to `spend-less-v2` so a deploy purges the old cache; offline API requests now return a cached response when available, otherwise a clean `503` JSON (no more `respondWith(undefined)`); and the app no longer reloads itself on first install (only on real updates). Code: `public/sw.js`, `public/app.js`.
- **"All Years" cumulative chart** — the year chip now highlights the year actually plotted (the current year) instead of showing "All" over a single-year graph; removed a redundant duplicate fetch. Code: `public/app.js`.
- **Escape dismisses confirm dialogs** — the custom confirm modal can now be cancelled with the Escape key. Code: `public/app.js`.
- **Comma decimals accepted** — amount, rate, and forecast inputs now parse `10,50` (`10.5`), `1.234,56` (`1234.56`), and `1,234.56` (`1234.56`) via a shared `parseAmount` helper. Code: `public/app.js`.
- **Forecast robustness** — the grid no longer crashes on an empty `start_month` (falls back to the current month), and the redundant double-load when opening the Forecast tab is gone. Code: `public/app.js`.

## What's New in v4.7.3

### Fixes — Data Safety, Import, XSS & Fresh Install

- **Abroad mode without a rate no longer mis-saves** — adding a foreign expense when no exchange rate existed for the active currency silently stored the foreign number as base currency (and the duplicate check compared the wrong value). It now blocks with a clear message, matching the edit flow. Code: `public/app.js` (add handler).
- **CSV import button no longer sticks** — a rejected import (bad rows, >15 categories, too many rows, >1 MB) returned early and left the button disabled on "Importing…" until reload; re-enabling now runs in a `finally`. Code: `public/app.js`.
- **Category names are escaped on output** — the Reports totals bar and the chart tooltip wrote category names to `innerHTML` unescaped. Import now also rejects category names over 30 chars, matching the API. Code: `public/app.js` (`renderReportTotals`, chart tooltip), `server.js` (`/api/import/csv`).
- **Forecast rename works for zero-amount months** — `PUT /api/extrapolate/income|oneoff/:id` accepted every amount except `0`, so renaming a row whose month had 0 failed silently. Code: `server.js`.
- **Category color picker no longer stacks handlers** — clicking the swatch added duplicate `input`/`change` listeners, so one color change could fire several PUTs. Listeners are now bound once when the list renders. Code: `public/app.js` (`renderCategoriesList`).
- **Currency-rate rename can't lose data** — renaming a rate deleted the old code before creating the new one, so a failed save lost the rate. It now creates first and deletes the old code only on success. Code: `public/app.js`.
- **Fresh installs no longer crash on startup** — the `expenses` table was created inside a callback while its `ALTER TABLE` migration statements ran separately, so a brand-new database crashed with `no such table: expenses`. Schema create/migrate/alter is now one ordered chain. Code: `server.js`.

## What's New in v4.7.2

### Security — App Lock Setup Hardened

- **Lock setup can no longer overwrite an existing lock** — `POST /api/lock/setup` is reachable before unlock (by design) but used `INSERT OR REPLACE` with no guard, so while the app was locked anyone could POST a new 6-digit PIN, replace the real one, and have the request marked authenticated — a full lockout/takeover. The route now returns `409 App lock is already configured.` when a lock exists; `Disable`/`Recovery` still delete the lock so setup becomes available again. Code: `server.js` (`/api/lock/setup`).

## What's New in v4.7.1

### Fixes — Duplicate Warning + Abroad Edit

- **Mobile duplicate warning no longer hidden** — the confirm dialog (`#confirm-modal`) sat at `z-index:1000` while the mobile add bottom-sheet sits at `1050`, so the "Possible Duplicate" prompt rendered *behind* the open sheet and the button stayed stuck on "Adding...". `#confirm-modal` is now `z-index:1600`. Code: `public/styles.css`.
- **Editing an abroad expense keeps its currency** — the edit modal now shows the expense's saved foreign amount and label (e.g. `Amount (€)`), and on save converts back to base at the saved rate while preserving `original_amount/original_currency/exchange_rate`. Previously it showed the base amount and the PUT wiped the foreign snapshot. Domestic expenses stay in base currency. Code: `public/app.js` (`openEditModal`, edit submit), `public/index.html` (`#edit-amount-label-text`). No server change.

## What's New in v4.7.0

### Reports — Search Defaults to All Data

- **Typing searches everything** — entering a term in the Reports search now automatically searches the entire history (the "All" toggle lights up on its own); no more opening Filters to tap All first — this fixes mobile especially. Code: `public/app.js` (search input handler auto-enables `reportSearchAll` on the empty → non-empty transition; no backend change).
- **Picking a filter re-scopes** — selecting a year/month/category while searching turns All off and searches within that range; category still narrows a global search.
- **Manual override sticks** — tapping All off mid-typing keeps the search scoped while text remains; clearing + retyping re-arms auto-All. CSV export follows the same flag, so it exports what you see.

## What's New in v4.6.0

### Tracker — Hero Total Trend Arrows

- **Big total now shows vs 1mo · 3mo · 6mo** — the large amount under the month name gets the same `▲/▼ %` comparison line the category cards already have (1mo = last month, 3mo/6mo = avg of last 3/6 months, same-day cutoff, empty months excluded). Code: `public/app.js` (`renderSummary` sums the pies via existing `pieTotal()` + `comparisonLine()` — no backend change).
- **Legend moved to the values row** — the `vs 1mo · 3mo · 6mo` hint now sits on the same line as the live arrows beneath the amount (was cramped in the amount row). Code: `public/index.html` `.summary-hero-sub`, `public/styles.css`.

## What's New in v4.5.0

### Reports — Side-by-Side Charts with Adaptive Labels

- **Cumulative Spend + Spending Trends side-by-side** — Reports tab now shows the two charts in a `1fr 1fr` grid on desktop (`>768px`), stacked single-column on mobile; cards are equal-height (flex `100%`, `240px` chart height desktop / `220px` mobile, `gap:12px` matching the app grid). Code: `public/index.html` `#cumulative-card` + `#charts-panel` wrapped in `.reports-charts-row`, `public/styles.css`.
- **Adaptive month labels — no overlap** — Spending Trends x-axis now checks `this.chart.width` at desktop half-width: `<520px` skips every 2nd month, `<380px` every 3rd (in addition to existing mobile `≤768→2`, `≤480→3`). Cumulative mountain does the same for `monthIdx %2/%3` when narrow, keeping labels horizontal (`maxRotation:0`). Code: `public/app.js` (`comparisonChart` + `cumulativeChart` ticks callbacks).

## What's New in v4.4.0

### Stacked Mountain Fix — True Adjacent Fill

- **Grid lines now show through all layers** — each stacked area now `fill:"origin"` for bottom + `fill:"-1"` for others (was `fill:true` to zero for all, causing 4× `0.8` overlap → darkening, hiding grid). Now bricks, not glasses.
- **Opacity matched to bars** — mountain layers now `borderWidth:0` + `backgroundColor/borderColor` both `hexToRgba(...,0.8)` (was solid border 1.5px), so perceived hue matches `Category Breakdown` bars exactly.

## What's New in v4.3.0

### Stacked Cumulative Mountain

- **Stacked by category** — mountain is now layered per category (needs/wants/other/travel) with `stack:"cum"`, each area `hexToRgba(color,0.8)` + `tension:0.35`, sorted largest-at-bottom so spikes show composition. Legend hidden (tooltip on hover/touch shows all categories + total, reclaiming space).
- **Backend** — `GET /api/reports/cumulative` now also returns `categories` + `perCategoryCumulative` (cumulative per category) built from `GROUP BY date, category`; totals verified sum to total (e.g. 2026 needs 2,53,481 + wants 1,18,889 + other 75,902 + travel 42,245 = 4,90,517 at Aug 30).

## What's New in v4.2.0

### Cumulative Spend Caption & Padding

- **Caption now `Showing Jan 1 → Aug 30 (future-dated ₹1,71,582 not yet plotted)`** when current year has future-dated entries; clean `Showing Jan 1 → Aug 30` when none, hidden for past years. No `table total is...` suffix. Backend now returns `fullYearTotal/futureTotal` for the gap.
- **Even padding** — Cumulative Spend card `padding-bottom:12px` + caption `margin-top:10px, line-height:1.3` so chart→caption and caption→border gaps look even (was 8 vs 20).

## What's New in v4.1.0

### Cumulative Spend Mountain

- **New separate card above Spending Trends** — **Cumulative Spend** mountain graph on Reports tab, day-by-day (Jan 1 → today for current year, Jan 1 → Dec 31 for past years) with soft gradient fill (`rgba(16,185,129,0.35→0.02)`, `tension:0.35`). Stops at today so future never flat-lines; steep slope = spike.
- **Year chips with arrows** — header shows `Cumulative Spend` + `‹ ›` scrollable year chips (3 visible at a time, active year centered via `scrollIntoView`, arrow fade + inset shadow indicates more). Chips cloned from main `Report Year` picker (All + 2020→currentYear+2) and **synced both ways** with the Filters dropdown — tapping a chip updates the main filter and mountain + table together.
- **Backend** — new `GET /api/reports/cumulative?year=2026` (one `GROUP BY date` query, builds 242 points for 2026 now, 365/366 for past years, `All` maps to current year). Ignores category/search (like Spending Trends).
- **Bar transparency** — Category Breakdown stacked bars now `hexToRgba(color, 0.8)` (20% transparent, airy) via helper `hexToRgba()`.

## What's New in v4.0.0

### Rebrand — "Spend Less"
- **New name** — the app is now called **Spend Less** (was "Expenses+") everywhere: browser tab title, header, PWA install name, iOS home-screen title, lock screen, and server startup log
- **New icons** — all icons (favicon, PWA icons, apple-touch-icon) redesigned as a **Fraunces wordmark** — the same serif as the header title — with "Spend" and "Less" stacked on two rows in sepia on a dark rounded square, baked as vector paths so they render identically on every platform
- **Same app, new look** — no data or functionality changed; only branding and icons

### Tracker & Reports Search
- **Tracker search removed** — the search bar is gone from the Tracker tab; the tracker now always shows the current month (full search with the "All" toggle lives on the Reports tab)
- **Reports placeholders** — both Reports search bars now read "Search expenses..."
- **Mobile filters popover** — the search bar + "All" button now fill the full width of the filters bottom sheet on mobile

## What's New in v3.25.0

### Hero Summary Card
- **Month + big total** — the summary card now leads with the month/year label (e.g. "AUGUST 2026") and a large serif total amount on the left, with the "vs 1mo · 3mo · 6mo" hint on the right
- **Category cards auto-fit** — the category cards now use a responsive grid that fits **3 per row** on desktop; fewer cards stretch to fill (1 = full width, 2 = 50/50, 3 = 33.33%), and any remainder wraps to the next row and fills it

### Three-Layer Color System
- **Layered surfaces** — introduced a third, brighter "elevated" layer (closer to white) for category cards and text-input fields, distinct from the page background and the main card surface
- **Subtle shadows** — main/expense cards and the elevated items each get a very light shadow for depth
- **Tuned tones** — the surface color was pulled slightly toward the background, and the elevated color is a soft off-white

### Search Bars
- **Search icons** — binocular search icons added to the Tracker, Reports, and mobile Reports search bars
- **Consistent heights** — search bars and the "All" button now match the height of the input fields (date, details, category, amount)
- **Full-width filters** — on web, the Reports filters row (search + All + Year + Month + Category) fills the card width, with the search bar expanding to fill the remaining space

### Reports Tab
- **Two main cards** — the filters/actions/summary now live in one padded card, and the table in a separate card below
- **Day chips** — day-of-month chips use the elevated color with visible borders, and scroll within the card on mobile

### Spending Trends Chart
- **Legends removed** — the chart legend is gone for a cleaner look
- **Custom hover tooltip** — hovering a bar shows the month (e.g. "MAR '26"), each category with its amount, and the total
- **Short month labels** — 3-letter month abbreviations (e.g. "SEP '26") so all 12 fit horizontally on web; mobile skips alternate months to avoid overlap

### Tracker & Forecast Polish
- **Group headers** — removed the dot before "Today / Last Week / Earlier This Month" and made the labels unbold
- **Add Expense actions** — "Add expense" + "Clear" now fill the card width (Clear stays small); the mobile FAB reads "Add expense"
- **Forecast** — "Starting/Ending balance" labels lowercased, and the in-between data (row labels, amounts, section headers) unbolded while the balance rows stay bold

### Layout
- **Narrower desktop** — the overall container width was reduced by 15% on web (mobile unchanged)

## What's New in v3.24.0

### Warm Sepia Light Theme
- **Warm off-white background** — light theme now uses a warm, sepia-tinted off-white (`#f5efe6` page / `#fdfbf7` cards) instead of cool gray (`#f4f4f4`) / pure white (`#ffffff`); easier on the eyes for long sessions
- **Complementary palette retinted warm** — text (`#2c241b`), secondary/faint text (`#6b5c4c` / `#9a8a7a`), borders (`#e8ddd0` / `#ede5d8`), and focus glows (`rgba(44,36,27,0.06/0.11)`) all shifted warm so cards, inputs, dividers, and active states feel cohesive on the sepia background
- **PWA + lock screen updated** — `meta theme-color`, `manifest.json` `background_color`/`theme_color`, and the server-rendered lock page (`server.js`) all now use the sepia tokens so the standalone/PWA chrome and pre-auth screen match the app

### Dark Theme Contrast Lift
- **More hierarchy in dark** — dark `--surface` lifted from `#0a0a0a` → `#141414` and borders from `#1f1f1f` → `#2a2a2a` (`--border-subtle` `#161616` → `#1e1e1e`) so cards lift off the pitch-black `#000000` page; lock-screen dark borders updated to `#232323` to match
- **Applies to both `data-theme="dark"` and `prefers-color-scheme` fallback** — no change to accent or semantic colors

## What's New in v3.23.0

### Tracker: Grouped Expense Cards
- **Expenses grouped by time** — the tracker now groups this month's expenses into **Today**, **Yesterday**, **Last Week**, and **Earlier This Month** (only groups with data are shown)
- **Card layout** — each expense renders as its own card (Date / Details / Category / Amount / Actions) instead of a table, on both web and mobile
- **Group subtotals** — each group header shows the item count and a subtotal for that group
- **Cleaner tracker** — removed the "Expenses" heading so the search bar sits right below Add Expense; the summary container is transparent so the category cards pop out against the background

### Reports: Unified Card Styling
- **Web** — the whole report table is now one white card with a shaded header row
- **Mobile** — report expense cards match the tracker card style (borders, rounded corners, divider above actions), and the search bar + cards are full width, aligned with the chart

### Forecast: Card Styling
- The forecast table is now one white card with a shaded header row, so rounded corners are clearly visible

### Settings
- Each section is carved out as its own white card; mobile card widths now align with the tracker and reports tabs

### Mobile: Long-Press to Select (Reports)
- **Fixed long-press selection** on the mobile reports tab — long-pressing an expense card now reliably selects it for bulk actions
- Made the long-press robust against tiny finger movement, suppressed the native context menu, and prevented the selection from being instantly toggled off

## What's New in v3.22.0

### Richer Summary Comparisons (1mo / 3mo / 6mo)
- **Three comparisons per card** — each summary card (Total + every category) now shows three dot-separated percentages comparing this month's spending against:
  - **1mo** — last month
  - **3mo** — the average of the last 3 months
  - **6mo** — the average of the last 6 months
- **Compact display** — the labels were removed from each card to save space; the three values read as e.g. `▲ 25% · ▼ 5% · ▲ 3%`
- **Header hint** — a small gray hint (`▲/▼ vs 1mo · 3mo · 6mo`) sits next to the "August 2026 Summary" heading to explain what the three percentages compare against
- **Same-day cutoff for all windows** — each of the 1/3/6-month baselines counts spending up to the same day-of-month as today (clamped to month length), so the partial current month is compared fairly
- **Color-coded values only** — only the arrow + percentage are colored (red = spending more, green = spending less); the dot separators are subtle gray

### CSV Import
- **Import expenses from CSV** — new "Import Expenses" card in Settings; format matches the ↓ CSV button on the Reports tab (`Date,Details,Category,Amount,Note` with dates as YYYY-MM-DD)
- **Template download** — "↓ Template" button downloads a ready-to-fill CSV with the exact accepted format
- **Smart handling** — new categories are auto-created (up to the 15-category limit), exact duplicates are skipped, and per-row errors are reported
- **CSV injection protection** — strips the `'` prefix that the export adds to formula-like values

## What's New in v3.21.0

### Month-over-Month Comparison
- **Same-day comparison** — each summary card (Total + every category) now shows how this month's spending compares to last month's spending up to the same day (e.g. Aug 1–7 vs. Jul 1–7)
- **Clamped to month length** — if today is the 31st but last month had only 28 days, the comparison uses last month's full 28 days
- **Color-coded arrows** — ↑ in red (spending more), ↓ in green (spending less), "New" in gray (no spending last month), "—" for no change

### CSV Import
- **Import expenses from CSV** — new "Import Expenses" card in Settings; format matches the ↓ CSV button on the Reports tab (`Date,Details,Category,Amount,Note` with dates as YYYY-MM-DD)
- **Template download** — "↓ Template" button downloads a ready-to-fill CSV with the exact accepted format
- **Smart handling** — new categories are auto-created (up to the 15-category limit), exact duplicates are skipped, and per-row errors are reported
- **CSV injection protection** — strips the `'` prefix that the export adds to formula-like values

## What's New in v3.20.0

### Removed Recurring Expense Notifications & Copy-to-Future-Months

This release removes the recurring expense notification system and the "copy expense to future months" feature entirely.

**Why these were removed:**

- The recurring expense notifications were unreliable — reminders were generated server-side only when the server happened to be running on the exact day 3 days before an occurrence, and there was no catch-up logic. If the server was down that day, the reminder was permanently missed. The badge also never showed for "Recurring Expense Created" notifications until the series was nearly over, making the feature feel broken in normal use.
- **Copy-to-future-months created inaccurate data.** It pre-populated the tracker with expenses that hadn't actually happened yet, which polluted monthly totals, charts, and reports with money you didn't actually spend. This conflicts with the tracker's core purpose of recording actual spending.
- The habit this app encourages is simple: **add an expense when you actually spend the money.** The forecast tab already handles projecting future cash flow, so there's no gap in functionality.

**What was removed:**
- The notification bell icon and notification panel in the header
- The `/api/notifications` endpoints, the `notifications` database table, and all server-side notification generation/cleanup jobs
- The copy button on Tracker and Reports rows, the copy modal, and the `/api/expenses/copy` endpoint
- The "Repeat Last Month" endpoints (which had no UI and were dead code)
- The two related FAQ entries ("How do I copy an expense to future months?" and "What are the Notifications for?")

**What's unchanged:** Your expense data, categories, and settings are all untouched. The empty `notifications` table in existing databases is left in place (harmless) and is no longer created for new installs.

## What's New in v3.19.2

### Dark Mode Fix
- **Pitch black background** — dark mode `--bg` changed from `#0a0a0a` to `#000000` for a true pitch-black background, matching Scrawl's dark theme

## What's New in v3.19.1

### Remaining Emoji Cleanup
- **Lock badge** — replaced 🔒 emoji with inline SVG padlock icon in the App Lock section
- **Delete loading state** — replaced ⏳ hourglass emoji with inline SVG spinner icon during delete operations (Tracker and Reports tabs)
- **Forecast drag handle** — replaced ⠿ braille character with inline SVG 6-dot grip icon for row reordering
- **Recovery warning** — replaced ⚠ emoji with inline SVG warning triangle icon in the PIN setup recovery message

## What's New in v3.19.0

### Offline Add Expense — Honest Error Handling
- **No false success messages** — "Expense added successfully" now appears only after the server confirms the entry was saved; previously it could appear even when the request failed silently
- **Offline blocked upfront** — if the device is offline, the Add button immediately shows "You're offline. Connect to the internet to add expenses." instead of attempting the request
- **Network error feedback** — if the request fails mid-flight (server down, timeout, etc.), the form shows "Could not add expense. Check your internet connection." and keeps all entered data intact
- **Mobile FAB drawer stays open on failure** — on mobile, the bottom sheet no longer auto-closes after tapping Add; it only closes after a confirmed successful save, so users never lose their input
- **Removed false sync promise** — the service worker no longer says "Changes will sync when back online" (there was never any sync logic); offline write attempts now return "You're offline. Connect to the internet to make changes."
- **Duplicate check skipped when offline** — duplicate detection gracefully skips if offline rather than failing and blocking the form

## What's New in v3.18.0

### Theme Flash Fix
- **Zero-flash dark mode** — inline `<script>` in `<head>` sets the correct theme before the first paint; no more white flash on dark-mode devices
- **CSS media query fallback** — `@media (prefers-color-scheme: dark)` applies dark variables even before JS runs, covering edge cases
- **Applies to all theme states** — Auto (device), Light, and Dark all render correctly on first frame

### Performance
- **Gzip compression** — added `compression` middleware; ~70% reduction in transfer size for HTML/JS/CSS
- **Deferred scripts** — `chart.min.js` and `app.js` now load with `defer`, unblocking HTML parsing and first paint
- **Combined effect** — page structure (with skeleton placeholders) appears significantly faster on slow connections

## What's New in v3.17.0

### Skeleton Loading
- **Shimmer placeholders on page load** — summary cards, expense table rows, and report table show animated skeleton placeholders while data loads from the server
- **Instant perceived speed** — the page structure appears immediately instead of blank containers, reducing perceived load time on slow connections
- **Zero impact after load** — skeletons are pure HTML that gets overwritten when real data arrives; no residual code or styling
- **Works on mobile and desktop** — responsive skeleton shapes adapt to container width

## What's New in v3.16.0

### Emoji Purge — SVG Icons Everywhere
- **All action buttons now use SVG icons** — edit (pencil), delete (trash), copy (clipboard), notes (file), save (checkmark), cancel (×) are all inline SVGs that inherit `currentColor`
- **Consistent cross-platform rendering** — no more emoji differences between Windows, Mac, iOS, and Android
- **CSV buttons** — now show `↓ CSV` (Unicode down arrow) matching the Invest More style
- **Forecast tab** — row delete ✕ replaced with proper SVG × icon
- **Note toggle link** — cleaned up from "📝 Add note" to plain "Add note"

### UI Fixes
- **Delete button always red** — Settings tab category/rate delete buttons are now red by default (previously only on hover), consistent with all other delete buttons
- **Tracker tab mobile** — tapping an expense card no longer shows a background highlight (removed sticky hover state); Reports tab retains the highlight for selection mode

## What's New in v3.15.0

### Design Overhaul — Monochrome Design Language
- **Complete visual redesign** — unified design language shared with Invest More and other suite apps (Dictation Tool, DocuChat AI)
- **Inter font** — switched from system fonts to Inter via Google Fonts for a tighter, more editorial feel
- **Monochrome accent** — replaced blue (#3b82f6) with near-black (#111) in light mode, near-white (#f5f5f5) in dark mode; buttons, active states, and focus rings all use this neutral accent
- **No shadows** — cards and surfaces rely on border hierarchy (--border-subtle / --border) instead of box-shadow
- **Compact spacing** — reduced button heights (34px), card padding (16px), font sizes across the board
- **Segmented navigation** — tab bar converted from colored pills to a glassmorphic segmented control with backdrop-blur (desktop) / bottom tab bar (mobile)
- **Dark mode updated** — dark theme now uses #0a0a0a background, #141414 surfaces (matching the suite)
- **Lock screen redesigned** — standalone lock page uses the same monochrome design with dark mode support via prefers-color-scheme

### Theme Toggle
- **Settings → Theme** — new segmented control (Auto / Light / Dark) at the top of the Settings tab
- **Auto** follows device theme (default); Light/Dark force a specific mode
- **Persisted in localStorage** — survives sessions without a server round-trip

### Abroad Mode UX Redesign
- **Segmented control** — replaced the toggle switch + Save button with a "Home / Abroad" segmented control (same style as the theme toggle)
- **Auto-save** — selecting "Home" saves immediately; selecting "Abroad" shows currency dropdown, and selecting a currency auto-saves
- **No manual save button** — one fewer click to activate/deactivate

### FAQ Updates
- Added theme toggle FAQ
- Updated Abroad Mode FAQ to reflect new segmented control UX

## What's New in v3.13.0

### Layout — Form Restored to Main Flow
- **Add Expense form back inline** — on desktop, the form is now a standard card between the Summary and Expenses cards (no longer a sidebar); cleaner single-column flow
- **Mobile unchanged** — FAB + bottom sheet still handles the form on mobile

### Mobile Card Alignment
- **Consistent padding** — tracker tab and reports tab card content now aligned identically (same margins from card border to content)
- **Totals bar aligned** — "X entries | ..." line matches content indent

### Scroll Fix (Chromium)
- **`overflow-x: clip` replaces `overflow-x: hidden`** — fixes an issue where vertical scrolling was blocked on Chrome/Edge when combined with `overscroll-behavior`
- **Pull-to-refresh disabled** — `overscroll-behavior-y: contain` on body prevents browser pull-to-refresh globally; eliminates conflict with swipe-to-dismiss on bottom sheets

## What's New in v3.12.0

### Reports Tab — Mobile Card Layout
- **Card layout on mobile** — report entries now display as stacked cards (matching the Tracker tab) instead of a side-scrolling table; each card shows labeled fields (DATE, DETAILS, CATEGORY, AMOUNT) with actions at the bottom
- **Long-press to select** — on mobile, long-press any expense row to enter selection mode; subsequent taps toggle selection; replaces checkbox column
- **Select All / Deselect All** — button in the batch bar for quick bulk selection on mobile
- **Selected state styling** — selected rows highlighted with blue left border

### Reports Tab — Mobile Filters
- **Inline search + filter chip** — full filter panel replaced by a compact search bar with "Filters" pill on mobile; tapping the pill opens year/month/category/reset/CSV in a bottom sheet
- **Day links after Month** — in the mobile filter sheet, day-of-month links appear right after the Month dropdown (logical grouping); desktop layout unchanged
- **Day links full-width** — horizontally scrollable row stretches to screen edges on mobile

### Naming Consistency
- **"Description" → "Details"** — Reports tab column header and search placeholder now say "Details" to match the Tracker tab and form field naming

### Swipe to Dismiss
- **All bottom sheets** — swipe down from the header or when scrolled to top to dismiss; drag handle (gray bar) shown at the top as affordance
- **Instant dismiss** — no snap-back flash; sheet disappears immediately when threshold is crossed

### Font & Style Consistency (with Invest More)
- **Summary card values** — PT matched to ET at `1.1rem`
- **Chart headings (h3)** — PT matched to ET: `0.75rem`, uppercase, letter-spacing
- **Toast weight** — PT toasts now `font-weight: 600` matching ET
- **`.btn-secondary`** — added to PT with same sizing as ET

### FAB Position Fix
- **PWA safe area** — FAB positioned at `bottom: 110px` to clear the nav bar in both Safari and PWA standalone mode

## What's New in v3.11.0

### Tracker Tab — Sidebar Layout (Desktop)
- **Add Expense in sidebar** — on desktop (≥768px), the Add Expense form now lives in a fixed sidebar on the left, always visible while you browse and search expenses in the main content area on the right
- **Better use of horizontal space** — eliminates the stacked form-then-table layout; form and table are side-by-side
- **Sticky sidebar** — the form stays visible as you scroll through expenses

### Tracker Tab — Mobile FAB + Bottom Sheet
- **Floating action button** — on mobile, a blue "+" FAB in the bottom-right opens the Add Expense form
- **Bottom sheet form** — tapping the FAB slides up the form as a bottom sheet overlay (no duplicate heading)
- **Scroll lock** — background page is locked while the bottom sheet is open; no more accidental scrolling behind the overlay
- **Auto-close on submit** — form sheet closes automatically after adding an expense

### UI Consistency
- **Card-based design restored** — all sections use consistent card styling (border, background, shadow, radius) across all tabs
- **Button styling unified** — Add/Cancel buttons in Settings (Categories, Currency Rates) now use consistent styling throughout
- **Mobile card spacing** — proper margins between cards and screen edges on all screen sizes

### Reports Tab — Mobile Filters
- **Inline search + filter chip** — on mobile, the full filter panel is replaced by a compact search bar with a "Filters" pill; tapping the pill opens year/month/category/reset/CSV in a bottom sheet
- **Table-first view** — report data visible immediately without scrolling past filter dropdowns

### App Lock
- **Auto-focus PIN field** — cursor is now in the PIN input with keyboard open when the lock screen appears

## What's New in v3.10.0

### Reports Search + Filter Combination
- **Search within filters** — search now respects the currently selected year/month instead of overriding them; results are filtered by both text match and date range
- **"All" toggle button** — small button next to the search input; click to search across all data regardless of year/month selection (equivalent to setting "All Years" + "All Months" manually)
- **Month filter with All Years** — selecting "All Years" + a specific month now correctly filters to that month across all years (previously ignored the month)
- **Dropdowns stay interactive** — year/month/category dropdowns are no longer cleared or disabled when searching; change them anytime to narrow or broaden results
- **CSV export matches** — CSV download respects the same combined search + filter state
- **Updated placeholder** — search input now reads "Search by description" to accurately reflect scoped behavior

### App Lock
- **Session extended to 1 week** — authenticated session now lasts 7 days instead of 24 hours; fewer re-entries of the PIN

## What's New in v3.9.0

### Per-Expense Notes
- **Note on any expense** — add an optional note to any expense via the Add form, Edit modal, or the dedicated Notes modal
- **Notes button in Actions column** — each expense row shows 📝 (has note) or 🗒️ (no note) in the actions column; clicking opens a focused note editor modal
- **Works everywhere** — notes available on both Tracker and Reports tabs with the same modal
- **Carried on copy/repeat** — notes are preserved when copying expenses to other months or repeating last month
- **CSV export** — notes included as a "Note" column in exported CSV files
- **Non-destructive migration** — adds a `note` column to the expenses table; existing data is untouched

### Quick Notes (Scratchpad) — removed
- This header scratchpad was removed in a later release along with the rest of the header bar. Its text is left untouched in the `settings` table, and the `/api/scratchpad` endpoints no longer exist.

## What's New in v3.8.0

### Forecast Tab — Cell Notes
- **Notes on any cell** — right-click (desktop) or long-press (mobile) any amount cell to add a note, similar to comments in Excel/Google Sheets
- **Blue triangle indicator** — cells with notes show a small blue triangle in the top-right corner at all times
- **"Show notes" toggle** — flip the toggle above the grid to reveal all notes as floating bubbles above their cells without distorting row heights
- **Hover tooltip** — hovering over a cell with a note shows its content as a native tooltip (even with toggle off)
- **Notes in CSV export** — notes are included as a separate "Notes" section at the bottom of the CSV, keeping numeric data clean for SUM formulas
- **Notes survive edits** — changing or clearing an amount never removes the note; notes are only removed explicitly via the Clear button in the note popover

### Forecast Tab — Bug Fixes
- **Clearing an amount no longer deletes the row** — setting an amount to empty or 0 now keeps the row and note intact; rows can only be removed via the × button or full reset
- **Rows no longer vanish on click** — fixed an issue where clicking a cell and blurring without changes could delete the underlying DB entry

## What's New in v3.7.0

### Forecast Tab Enhancements
- **Starting balance per month** — the top row now shows the computed starting balance for every month (not just the first); each month's starting balance equals the previous month's ending balance, giving immediate visibility into carry-forward amounts
- **CSV download** — new "⬇ CSV" button exports the entire forecast table as a CSV file including starting balance row, all income rows, all expense rows (as negative numbers), and the balance row; columns include a "Type" indicator (Income/Expense); spreadsheet SUM on any month column produces the correct balance figure
- **Drag-and-drop reordering** — replaced ▲/▼ arrow buttons with HTML5 drag-and-drop; grab the ⠿ handle on any row to reorder within its section; visual drop indicator shows placement

### What's New in v3.6.0

### Forecast Tab
- **Cash flow projection** — new "Forecast" tab lets you project your monthly balance forward, replacing the need for a separate spreadsheet
- **Inline editable grid** — spreadsheet-style grid with months as columns; click any cell to edit amounts directly, no separate forms needed
- **Income rows** — add multiple income sources (salary, freelance, etc.) with per-month amounts
- **Expense rows** — add expenses with per-month amounts; different amounts per month supported (e.g. varying CC bills)
- **Running balance** — bottom row shows cumulative balance (each month = previous balance + income − expenses)
- **Add rows inline** — click "+ Add income" or "+ Add expense", type a label, then fill in amounts per month
- **Remove rows** — × button on each row removes it from all months
- **Rename inline** — click a label to rename it across all months
- **Duplicate prevention** — same label can only exist once per month (upsert behavior)
- **Configurable range** — set start month and number of months (1–24)
- **Self-contained** — no dependency on other tabs; uses its own DB tables (`extrap_income`, `extrap_oneoff`, `extrap_settings`)
- **Non-destructive** — existing expense data is never touched; forecast tables are created alongside existing ones

## What's New in v3.5.0

### Reports Tab Cleanup
- **Filters always visible** — removed the toggle button; filters are permanently shown for immediate access
- **CSV button moved** — download button now sits next to Reset, eliminating the separate toolbar row
- **Summary line above table** — entry count and category totals ("12 entries | Needs: ₹ 23,551 | Total: ₹ 24,694") moved above the table in a smaller, subtler style
- **Removed hierarchical report view** — cleaned out unused year/month/day collapsible tree CSS and logic; only the flat table view remains
- **Consistent table borders** — report table header border now matches the Tracker tab's 1px style

### Reliability
- **Chart.js bundled locally** — no longer depends on CDN (`cdn.jsdelivr.net`); charts load regardless of VPN, firewall, or network conditions
- **Error isolation** — chart loading failures no longer overwrite the data table with "Failed to load reports"; table and charts have independent error handling
- **Service worker cache bumped** (v9) — forces stale caches to purge after update
- **No-cache headers** — server sets `Cache-Control: no-cache` on HTML/JS/CSS to prevent stale file issues during development

### Mobile Fixes
- **Foreign currency alignment** — original amount (e.g. ₫ 30,000) now aligns under the base currency amount on mobile card layout
- **Report table actions column** — widened and removed overflow clipping so delete button is fully visible on scroll
- **Reset + CSV buttons side-by-side** — on mobile, both buttons share a row at half-width instead of stacking

### Code Cleanup
- Removed dead CSS: `.filters-toggle-btn`, `.report-toolbar`, `.report-toolbar-btn`, `.rpt-year`, `.rpt-month`, `.rpt-day`, `.rpt-chevron`, `.rpt-children`, `.rpt-preview`, `.rpt-day-text`
- Removed duplicate `.chart-toggle-btn.active` rule
- Removed unused `reportFiltersContent` JS variable

## What's New in v3.4.0

### Multi-Currency & Expenses Abroad
- **Base currency setting** — dropdown to select your home currency from 36 supported currencies (INR, USD, EUR, GBP, VND, THB, etc.); all amounts display with the correct symbol
- **Currency rates table** — define exchange rates for any foreign currency relative to your base currency; rates are editable at any time
- **Expenses Abroad toggle** — flip a switch when traveling; expenses are entered in the foreign currency and auto-converted to base currency using the rate from settings
- **Rate snapshot on save** — each expense stores the exchange rate used at the time of entry; updating rates in settings never retroactively changes past expenses
- **Original amount display** — expenses entered abroad show the base-currency amount with the original foreign amount below in smaller text
- **Abroad mode info line** — when abroad mode is on, the add-expense form shows: "Abroad mode is on. Amounts entered in VND will be converted to INR at the rate of 0.00356 set in your currency settings."
- **Currency symbols everywhere** — amounts throughout the app (summary, table, reports, charts) now show the base currency symbol with proper spacing

### UI Improvements
- **Toggle switch** — abroad mode uses a clean iOS-style toggle instead of a raw checkbox
- **Summary cards rounded** — monthly summary amounts are rounded to whole numbers for a cleaner look on mobile
- **Summary card mobile fit** — reduced font size and padding on mobile to prevent overflow
- **Amount column widened** — table amount column accommodates symbol + number without clipping

### Database Migration (non-destructive)
- New columns on `expenses`: `original_amount`, `original_currency`, `exchange_rate` (nullable, existing rows unaffected)
- New table: `currency_rates` (code, name, rate, updated_at)
- New settings keys: `base_currency`, `abroad_mode`

## What's New in v3.3.0

### Reports Tab Redesign
- **Spending Trends moved to top** — chart is now the first thing you see on the Reports tab
- **Filters integrated into report table** — eliminated the separate filters card; filters now live inside the report table container alongside Expand All / Collapse All / Default View buttons
- **Dynamic filtering** — all filters apply instantly as you change them (no Apply button)
- **Search on Reports** — full-text search across all expense data, returns results as you type; overrides year/month filters when active
- **All Years option** — year dropdown now includes "All Years" for viewing data across all time
- **Visual feedback** — year/month labels dim when search is active to indicate they're overridden
- **Smart search UX** — changing a filter auto-clears search; minimum 2 characters before search fires
- **Better empty states** — "No results found" for search vs "No data for selected period" for filters

### Tracker Tab Simplified
- **Removed full filter panel** — no more Year, Month, Category dropdowns on the Tracker tab
- **Inline search bar** — clean search input directly above the expenses table; shows current month by default, search overrides to all data
- **Batch operations moved to Settings** — Batch Rename and Batch Category are now in Settings under a new "Batch Operations" section

### Date Range Selectors Removed
- **Year + Month replaces From/To** — date range pickers removed from both tabs; Year and Month dropdowns provide the same functionality more simply
- **Server endpoints updated** — `/api/expenses`, `/api/reports`, `/api/export/csv` all use year/month parameters instead of startDate/endDate

### UI Polish
- **Consistent button sizing** — Filters toggle button now matches the size of toolbar buttons across both tabs
- **Mobile layout** — toolbar buttons span full width and align properly on small screens

## What's New in v3.2.0

### Server-side Notifications
- **Persistent notifications** — notification data now stored in SQLite instead of browser localStorage; notifications persist across browsers, devices, and cleared browser data
- **Server-side recurring checks** — the server generates daily "Recurring Expense Appeared" and "Recurring Series Ended" notifications automatically (hourly check), even if the app isn't open
- **Automatic cleanup** — expired notifications (7 days past last date) are pruned server-side every 6 hours
- **New API endpoints** — `GET /api/notifications`, `POST /api/notifications`, `PATCH /api/notifications/:id/dismiss`, `DELETE /api/notifications/:id`
- **Zero impact on existing data** — new `notifications` table is created alongside existing tables with no schema changes to `expenses`, `categories`, `settings`, or `app_lock`

### Note
Recurring series set up before this update will not automatically generate notifications. Only new copies made after deploying v3.2.0 will be tracked by the notification system.

## What's New in v3.1.0

### Mobile Compatibility
- **Fixed bottom tab bar** — navigation pinned to screen bottom on phones (icon + label, native app feel)
- **No zoom on input focus** — viewport locked with `maximum-scale=1.0`, all inputs at 16px font
- **Single-column layouts** — forms, filters, charts, and settings reflow to one column on mobile
- **Card layout for expenses table** — rows become stacked cards with labeled fields on mobile (no side scroll)
- **Report pivot side-scrolls** — reports table scrolls internally with full descriptions visible
- **Summary cards: 2-per-row** — category totals always show in a 2-column grid on mobile
- **Safe area support** — bottom nav respects iPhone home indicator via `env(safe-area-inset-bottom)`
- **Bottom-sheet modals** — modals slide up from bottom on small screens

### Design Unification (with Invest More)
- **Toast system** — replaced single error toast with stacking toast notifications (success/error/info, bottom-right)
- **Custom confirm modal** — all native `confirm()` dialogs replaced with styled modal (consistent cross-platform)
- **Badge radius** — standardized to `border-radius: 12px`
- **Summary gap** — unified to 16px
- **Chart.js** — pinned to v4.4.7, loaded at end of body (was unpinned in head)
- **Autocomplete** — dropdown restyled: 6px border-radius, accent-bg hover, matching z-index
- **Focus-visible** — already present (Invest More added to match)

## Features

- **Add expenses** — date, details (with smart autocomplete + auto-category), category, amount, optional note
- **Per-expense notes** — attach a note to any expense; view/edit via the 📝 button in the actions column
- **Forecast** — project monthly cash flow with income and expense rows in a spreadsheet-style inline-editable grid; running cumulative balance
- **Multi-currency** — set base currency, define exchange rates, toggle abroad mode when traveling; amounts auto-convert and display with correct currency symbol
- **Monthly summary** — color-coded category totals with rounded amounts at a glance
- **Inline search** — search expenses as you type from the Tracker tab; searches across all data
- **Reports** — spending trends chart, yearly/monthly pivot table with expand/collapse, CSV export
- **Report filters** — year, month, category, and full-text search with dynamic instant filtering; typing a search term automatically searches across all data (the "All" toggle lights up on its own), while picking a specific year/month/category scopes the search to that range; category still narrows a global search
- **Batch operations** — rename details across entries, reassign categories in bulk (in Settings)
- **Categories** — up to 15, custom colors, rename propagates everywhere
- **Date format** — configurable (MM/DD/YYYY, DD/MM/YYYY, YYYY-MM-DD)
- **Account auth** — username + password (bcryptjs cost 12), recovery code, sign-out, change username/password, rate limiting; legacy PIN installs migrate in-browser
- **Dark mode** — theme toggle in Settings (Auto / Light / Dark); Auto follows device preference
- **Refresh** — header refresh button, auto-refresh when returning to the app, and a reload when tapping back to the Tracker tab; sees edits made outside the app (e.g. via the API) without a full reload
- **PWA** — installable, service worker for offline shell

## Setup

```bash
npm install
npm start
```

Runs at http://localhost:3000

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Backend | Node.js, Express |
| Database | SQLite3 |
| Frontend | Vanilla JS (no framework, no build step) |
| Charts | Chart.js 4.4.7 (bundled locally) |
| Security | bcryptjs (cost 12) account passwords/recovery, express-session, CSRF, rate limiting |
| PWA | Service worker, Web App Manifest |

## Data

All data stored in `data/expenses.db` (SQLite). Back up this file to preserve your expenses.
