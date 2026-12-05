# CSCC43 Investment App

Fall 2026 CSCC43 database project.

## Requirements

- Node.js 20+ and npm
- PostgreSQL 18+ (tested with 18.1); a database/user with schema creation privileges
- Optional: Python virtual environment for downloading recent prices

## First-time setup

Create an empty PostgreSQL database, then run from the repository directory:

```powershell
npm ci
Copy-Item .env.example .env
# Set DATABASE_URL in .env to your project database.
npm run db:smoke
npm run db:init
npm run db:populate
npm run db:verify-history
npm start
```

The bundled historical CSV is loaded directly; no generated symbol file or network access is needed. Verification expects 619,040 observations, 505 symbols, and dates from 2013-02-08 through 2018-02-07. Repeating population with identical observations is safe.

## Existing databases

Back up the database and stop the app before migrating. Confirm DATABASE_URL points to the intended database. Run `npm run db:migrate` to apply the unique display-name constraint, restore restrictive foreign keys and allow nonnegative trade prices. The migration refuses duplicate display names and clears only derived statistics caches; it preserves user and financial records. Resolve any existing conflicting historical/new price observations before population.

`npm run db:init` initializes tables but does not migrate existing constraints. **Do not run `npm run db:reset` on data you want to keep.** Reset deletes project data and rebuilds the schema.

## Optional recent prices

```powershell
python -m venv .venv
.\.venv\Scripts\python -m pip install -r db/data_ingestion/requirements.txt
.\.venv\Scripts\python db/data_ingestion/getNewData.py
npm run db:populate -- --recent db/static_data/SP500New.csv
npm run db:verify-history
```

The download starts 2018-02-08 and uses an explicit unadjusted-price option (`auto_adjust=False`); verify that provider prices and split/adjustment conventions match the bundled history before importing. Missing symbols are reported and cause failure unless you deliberately pass `--allow-partial`. This option does not guarantee full coverage. The existing output file is not replaced after an incomplete download by default. The provider is external and availability can change. The historical dataset alone is sufficient to run the app.

You may pass `--history path/to/history.csv` to select an alternative copy of the same course dataset. Conflicting or overlapping observations cause a rollback rather than overwriting existing prices. Statistics are invalidated when prices change.

## Checks

```powershell
npm run check
# Set TEST_DATABASE_URL to a disposable PostgreSQL database.
npm run test:repair
# Course integration tests also require CREATE DATABASE permission on the disposable server.
npm run test:course
# Optional offline Python ingestion tests (after installing requirements):
python -m unittest discover -s db/data_ingestion -p test_getNewData.py
```

The repair tests use a unique temporary schema in the explicitly supplied test database, not DATABASE_URL. They exercise full-history loading, repeat imports, rollback, statistics invalidation, migration and transaction integrity. The app is an educational simulation, not a live trading platform.

## Analytics conventions

Historical and predicted closing-price tables and terminal plots are available from a selected portfolio holding. Coefficient of variation is sample standard deviation of closing prices divided by their mean over the requested interval. Pair covariance/correlation and Beta use aligned price returns; the market proxy is the equal-weight average of available stock returns on each observation date. Undefined statistics are reported rather than replaced with zero. After upgrading, run `npm run db:migrate` once to clear any statistics cached under the old calculation. Predictions are illustrative linear extrapolations, not investment advice.
