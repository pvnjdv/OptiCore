# Automations

Open **Automations** as an HR admin or manager. The **Workflows**, **Approvals**, and **Run history** pages use OptiCore records. Workflows start paused. Preview a workflow to inspect its output without creating messages or jobs.

## Demo routes

Open **Automations → Demos** for sample flows covering the weekly team brief, onboarding, leave coverage, and task reassignment. Each flow and each node has a shareable URL under `/hr/automations/demo/` or `/manager/automations/demo/`. Click a node to inspect its outcome, or press **Play demo** to advance until a decision or the end. Sample approvals and rejections only affect the walkthrough.

## Running workflows

- **Weekly team brief** records role-scoped agent exchanges in Messages and Playground and delivers the brief to the owner’s agent thread. A manual and scheduled run share the same weekly slot. Prefix task comments with `Blocker:` to include them in a brief.
- **Onboarding** adds optional department checklist items to the default checklist and reminds the employee and manager about open work.
- **Leave coverage** summarizes overlapping leave and tasks due during the request. Approved leave appears on the existing OptiCore calendar with an in-app notice.
- **Approvals** handles task reassignments, schedule adjustments, and in-app announcements.

Apply migrations with `python manage.py migrate`. Use **Run now** for a weekly brief, or **Run history → Process pending** as an HR admin. For unattended local processing, run `python manage.py run_automations` periodically in an environment that can access the same database as the backend.

Automations uses the app database and existing role permissions. Demo playback runs in the browser. Neither needs integration tokens or third-party services.
