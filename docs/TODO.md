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

### Migration 047 written but not applied
- `db/migrations/047_migration_templates_drop_ignored_columns.sql` removes `categories.description`
  and `vendor_documents.notes` from the template rows (the importer has nowhere to store them).
  `template-specs.ts` already reflects it. Run `npm run db:migrate` to apply to production.

### Opening balances template cannot import
- `opening_balances` rows validate but the writer deliberately throws
  `OPENING_BALANCES_REQUIRE_EXPLICIT_POLICY` and process.ts counts them as skipped, so the template
  is staging-only until an explicit commit policy exists. Decide whether to build that or hide the
  template.

### Per-branch return cap in vendor balances may under-deduct returns
- `reporting.vendor_balances` (migration 042) caps returns per (vendor, product, supermarket) pair
  against settled sales. Palace returns are all filed against SPINTEX (the warehouse), but sales
  can sit on other Palace branches, so the cap can hide part of a return. Possible link to the 6
  vendors with a small negative balance; not investigated. Noted 2026-12-04.

### Import still does one INSERT (and some lookups) per row
- Import chunks now pre-fetch the idempotency ledger and mark staging rows in one statement, and
  validation writes in batches of 250, but writers still insert row by row (sales also re-reads the
  product price per row; provenance rows are inserted one at a time). Worth batching if a very large
  sales import is slow against Neon — cache pricing per chunk and multi-row insert provenance.

---

## Done

### Sales import: last month, duplicate month block, history columns (2026-12-24)
- Import Sales shows the last imported month for the chosen supermarket (and the next month to
  import). Re-uploading a chain/outlet month that already has sales is blocked in the UI and in
  `POST /api/sales/bulk-insert`. Sales Import History lists supermarket, report month (or month
  range), row count and total sales, and is linked from the import page.

### Returns migration: blank branch, reversal rows, exclude row (2026-12-04)
- An admin's returns sheet (PALACE, no branch column) failed on every row after the Nov 26
  validation tightening. Now: a blank branch resolves to the chain's only outlet, or for Palace to
  SPINTEX (the warehouse; `CENTRAL_BRANCH_BY_CHAIN` in `lib/supermarket-match.ts`); any other
  multi-branch chain with a blank branch is still an error that lists the branch names. Chain and
  branch matching ignore case, spacing and punctuation.
- Negative-quantity rows that reverse an earlier return (same product, reason and quantity, earlier
  date - `lib/migration/return-reversals.ts`) are skipped together with the return they cancel;
  an unpaired negative row is still an error. Skipped rows use `intended_action = 'skip'`, which
  reconcile and the import job count now exclude.
- Reasons are matched case-insensitively ("Expired"); anything unrecognised is filed as `other` and
  the original wording is kept in `reason_notes`. Possible duplicates of an existing return are warned.
- Writer no longer falls back to an arbitrary supermarket. Wizard: "Exclude row" / "Include row
  again" button and an "Excluded" filter on the validation stage (actions `exclude_row` /
  `include_row`, which re-validate straight away). Tests: `src/test/lib/migration-returns.test.ts`.
- Dry run of the real validator against the admin's project (rolled-back transaction): 0 errors,
  8 rows skipped, 2 duplicate warnings, 30 importing - the admin only needs to click Re-validate.

### Migration template example moved off the Data sheet (2026-11-26)
- Downloaded templates used to pre-fill row 2 of the Data sheet with an example built from the first
  real vendor/product/supermarket; the parser imports every non-empty row, so leaving it in imported
  a believable fake record. The Data sheet is now header-only and the example is listed on the
  Instructions sheet ("Example record - for reference only"). The combined "all templates" workbook
  has no example (it has no Instructions sheet per entity) - add one there if admins ask.
### Migration templates vs importer agreement (2026-11-26)
- Validation now rejects what the database would reject and previously rolled back a whole
  250-row chunk: unknown vendor/payout `status`, `years_paid` outside 1-20 or non-integer,
  unparseable service-charge / FDA dates, and a second open (pending/processing) payout for a
  vendor (unique index `payouts_one_open_per_vendor`).
- Returns: a named supermarket that matches nothing is now an error (it used to be silently filed
  against the first supermarket); a blank supermarket is a warning.
- Writers now honour template columns that were silently ignored: vendor `status` (at creation),
  product `markup_amount` (when no shop price is given). Service-charge / FDA writers convert
  DD/MM/YYYY via `toSqlDate` instead of passing raw text to Postgres.
- Validation performance: per-row staging UPDATEs batched (250 per statement), product lookup by id
  map, delivery destination lookups cached per distinct destination.
- Import performance: idempotency ledger pre-fetched per chunk; staging rows marked imported in one
  statement.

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
