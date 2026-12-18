# Local sample data

Sample mode uses its own SQLite database at `backend/stub/demo.sqlite3` and never seeds the normal `backend/db.sqlite3` database.

1. Set `USE_STUB=True` and `STUB_DATA_LINK=stub/data.json` in `backend/.env`. Keep your normal `ADMIN_EMAIL` and `ADMIN_PASSWORD` configured.
2. From `backend/`, run `python stub/load.py`, then start the backend normally. The loader runs migrations for the sample database and can be run again without resetting existing accounts.
3. Sign in as your configured admin, or use `manager@opticore.test` / `employee@opticore.test` with the sample password `DemoPass123!`. Sample manager and employee accounts must change this password on first login.
4. Set `USE_STUB=False` and restart the backend to return to the normal database. The data source must be a local JSON file inside this folder; generated sample databases are ignored by Git.

The sample database and this folder can be removed after disabling sample mode. Sample data is synthetic and payroll amounts are examples, not production calculations.

The dataset includes five departments, five managers, 39 employees and ten projects. It includes tasks with different priorities, statuses and due dates; attendance history; pending, approved, rejected and cancelled leave; goals and reviews; notifications; and sample payslips. Additional manager accounts are `manager2@opticore.test` through `manager5@opticore.test`; employee accounts continue from `employee2@opticore.test` through `employee39@opticore.test`.

A fresh sample load shows 39 present and five on approved leave for the day the loader runs. The `on_leave_today` list identifies the five sample profiles on leave. Reloading preserves existing attendance records and leave decisions.

Each of the five managers has direct reports with a department-specific goal and progress, two completed months of review history, a current draft review to follow up, and task activity on active projects. The manager pages also show team leave and attendance corrections. These scenarios use the `manager_scenarios` entries and add records while preserving existing goals and reviews.

Loading is additive: it preserves existing sample records and changed passwords. Dates for new scenarios are relative to the day the loader runs, so loading on a later day can add new historical or leave records. Existing records are not reset to their original state.

The loader applies migrations before adding data. Sample document uploads and task attachments are stored under this folder and ignored by Git. In the normal database, run `python manage.py migrate` after updating the application; new private uploads are stored under `backend/private_uploads/` and should be included in backups.

Older employee documents may still reside in `backend/media/employee_documents/`. The application can read them through its authenticated download endpoint, but a production web server must not expose that legacy directory directly. Move legacy files into the corresponding private storage directory after making a backup, or explicitly deny public access to it. Scheduled reports require an external scheduler to run `python manage.py run_scheduled_reports` regularly.

HR admins can use **Performance → Run performance model** to score all 39 seeded employees and five managers, see their tags, and filter by low scores (below 3 out of 5) or high scores (3.5 and above). Each seeded profile has synthetic inputs in `performance_model_inputs`. The tags and estimates appear for the current page visit and do not update employee records or reviews.
