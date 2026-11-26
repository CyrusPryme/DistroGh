# TODO / Deferred Improvements

Backlog of identified improvements that are intentionally deferred, not forgotten.
Add an entry whenever work is deferred; move to "Done" (or delete) once shipped.

---

## Open

### System Health shows the oldest migration as "Latest"
- `app/api/developer/system-health/route.ts` returns `_migrations` newest-first
  (`ORDER BY applied_at DESC`), but `app/dashboard/platform/system-health/page.tsx` reads
  `migrations.at(-1)`, so the card says `Latest: 001_init.sql`. Fix: read `migrations[0]` (or
  reverse the query). Found 2026-11-26 during a regression sweep; not caused by that day's work.

---

## Done

### Sales import history crash and batch counts
- **Shipped:** 2026-11-26
- `getImportHistory` returned `imported_at` as a `Date` (pg timestamptz) while the page expected a
  string, so both import-history pages crashed with "Objects are not valid as a React child".
  It now returns an ISO string.
- The list grouped by `(import_batch_id, imported_at)`, so one batch showed as several rows with
  partial counts, while Delete removes the whole batch. It now groups by `import_batch_id` so the
  count shown is the count that would be deleted.

### FDA / facility certificate expiry alerts
- **Shipped:** 2026-11-26
- Vendors list shows an FDA cert badge (Expired / Expiring / OK / No date), with the column
  sortable so expired and expiring active vendors sort first. A banner lists active vendors
  whose certificate is already expired.
- Data Integrity scan reports an error for active vendors with `facility_expiry_date` in the
  past, and a warning for those expiring within 30 days.

---

## Accepted risk (not a to-do — documented so it isn't re-flagged without context)

### `exceljs` → `uuid@8.3.2` audit warning (GHSA-w5hq-g745-h8pq, moderate)
- **Identified:** 2026-09-30, during `npm audit` triage.
- **Decision:** Leave as-is. Do not downgrade `exceljs` to 3.4.0 (the only "fix" npm offers) —
  that's a major-version regression to a heavily-used runtime dependency (migration engine,
  sales import parsing, template generation, report exports).
- **Why it's safe to leave:** The vulnerability requires a caller to pass a pre-allocated `buf`
  argument to uuid's `v3`/`v5`/`v6` functions. Checked `node_modules/exceljs/lib` directly —
  the only `uuid` usage in the entire package is
  `const { v4: uuidv4 } = require('uuid')` in `cf-rule-ext-xform.js` (conditional-formatting
  extension rules), calling plain `uuid.v4()` with no buffer argument. The vulnerable code path
  is never reached by exceljs. `npm audit` flags this because it can't see how the dependency is
  actually *used*, only that a vulnerable version exists in the tree.
- **Revisit if:** exceljs ships a release that bumps its own `uuid` dependency past `^8.x`
  (check `npm view exceljs@latest dependencies` periodically), or if exceljs's uuid usage ever
  changes to pass a buffer argument (re-check `node_modules/exceljs/lib/**/*.js` for `uuid`
  imports if upgrading exceljs for any other reason).
