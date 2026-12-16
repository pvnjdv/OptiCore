# Local demo data

Demo mode uses its own SQLite database at `backend/stub/demo.sqlite3` and never seeds the normal `backend/db.sqlite3` database.

1. Set `USE_STUB=True` and `STUB_DATA_LINK=stub/data.json` in `backend/.env`. Keep your normal `ADMIN_EMAIL` and `ADMIN_PASSWORD` configured.
2. From `backend/`, run `python stub/load.py`, then start the backend normally. The loader runs migrations for the demo database and can be run again without resetting existing accounts.
3. Sign in as your configured admin, or use `manager@demo.local` / `employee@demo.local` with the demo password `DemoPass123!`. Demo manager and employee accounts must change this password on first login.
4. Set `USE_STUB=False` and restart the backend to return to the normal database. The data source must be a local JSON file inside this folder; generated demo databases are ignored by Git.

The demo database and this folder can be removed after disabling demo mode. Demo data is synthetic and payroll amounts are examples, not production calculations.
