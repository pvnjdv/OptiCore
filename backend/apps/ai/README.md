# Assistant

The assistant and playground execute predefined read-only database operations. All data scopes are selected on the server from the authenticated user: admin organization records, manager direct reports and managed project tasks, or employee personal records. Display names are personal; identity answers always include the account name and employee ID when an employee profile exists.

With `USE_STUB=True`, answers are local and deterministic. No external service is called. The same operations work without a provider key in normal mode.

Optional external question classification uses `AI_ENABLED=True`, `GEMINI_API_KEY` and `AI_MODEL` in the backend environment. Configure an available provider model ID. Only the question and the list of supported operations are sent; users should avoid putting sensitive personal information in questions. Database summaries are formatted locally, with source links. Provider failure falls back to local keyword routing. This is an initial read-only assistant; it does not autonomously modify records, make employment decisions, or run the old predictive models.

Users can rename or reset their agent from Settings. Admin and manager Playground shows available operations, a result and the execution steps. Apply migrations before use: `python manage.py migrate`.
