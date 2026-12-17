# Assistant

Each user has private conversations that can be created, renamed, and deleted. Existing chat messages are moved to a previous conversation by the migration. Admin and manager Playground continues to run read-only operations locally.

Set `GEMINI_API_KEY` on the backend and optionally set `GEMINI_MODEL` (default `gemini-2.5-flash`) to a model available to your Google account. Apply migrations with `python manage.py migrate`. The key must never be placed in the frontend. A missing key or provider failure is shown as an error; it does not silently generate a local reply.

Chat requests send the question, the assistant's owner identity and the last 10 exchanges to Google Gemini. For questions about workspace data, a read-only summary scoped to the authenticated user's role is also sent. This includes stub mode. Do not enter sensitive information unless your organization has approved this external processing. The assistant cannot modify records and should not be used to make employment decisions. Its answers can be inaccurate.
