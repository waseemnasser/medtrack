# نبض (Nabd)

Arabic RTL medication tracker: React + Vite client (`client/`), Express server (`server/`), PostgreSQL.
App copy is Arabic. Live branch is `redesign-bolt`; `main` is behind it.

## Medicines catalog (`medicines_catalog`)

- Never reload or re-import the table from a file. `medications.catalog_id` points at its ids,
  and `catalog_ingredients` cascades on delete. Ids must stay stable.
- Every catalog change goes through startup code, so it reaches local, teammates' and the hosted DB:
  - `server/catalogClean.js`: generic name cleanup plus `mergeDuplicates` (moves users' medications first).
  - `server/catalogExtras.js`: `EXTRAS` (new rows) and `FIXES` (per-id `[wrong, right]`, written only
    while the value is still the wrong one).
  - After adding rows, bump `INGREDIENTS_VERSION` in `server/ingredients.js` (allergy check mapping).
- Never blank a strength to NULL/"": rows that differ only by strength would then merge as duplicates.
- Never guess a strength. Pending values are listed in `data/audit/_strengths_to_verify.csv`.
- Official source for strengths and missing products: `https://moh.gov.sy/drugs?search=NAME`; rows taken from it live in
  `server/catalogMoh.js`. A new ingredient that belongs to an allergy family must also be added in `server/drugClasses.js`.
- Check: `cd server && npm run check:catalog` (reads the DB; `DATABASE_URL` for the hosted one).
- `data/audit/` holds the reference lists and the pending worksheets; see its README.
