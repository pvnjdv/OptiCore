"""Queue, preview, and execute the built-in workspace workflows."""
from datetime import datetime, timedelta
import logging

from django.db import transaction
from django.utils import timezone

from apps.ai.models import MessageThread, ThreadMessage
from apps.ai.network import directory, track_activity
from apps.ai.workspace import Workspace
from apps.employees.models import Employee, OnboardingItem
from apps.leaves.models import LeaveRequest
from apps.notifications.models import Notification
from apps.projects.models import Task, TaskActivity
from .models import AutomationRun, Workflow

logger = logging.getLogger(__name__)
Kind = Workflow.Kind
State = AutomationRun.State
ONBOARDING_TITLES = {
    'Confirm employee details', 'Collect required documents', 'Confirm access and first login', 'Arrange manager onboarding',
}


def next_weekly_run(weekday, run_time, now=None):
    now = timezone.localtime(now or timezone.now())
    date = now.date() + timedelta(days=(weekday - now.weekday()) % 7)
    candidate = timezone.make_aware(datetime.combine(date, run_time))
    return candidate if candidate > now else candidate + timedelta(days=7)


def enqueue(workflow, key, payload=None):
    return AutomationRun.objects.get_or_create(key=key, defaults={
        'workflow': workflow, 'owner': workflow.owner, 'kind': workflow.kind,
        'payload': payload or {}, 'available_at': timezone.now(),
    })[0]


def enqueue_event(kind, event, pk):
    workflow = Workflow.objects.filter(kind=kind, enabled=True, owner__is_active=True,
                                       owner__role='ADMIN_HR').first()
    if workflow:
        enqueue(workflow, f'{event}:{pk}', {'event': event, 'pk': pk})


def visible_tasks(user):
    return Workspace(user).scope(Task.objects.all(), 'tasks')


def prefix(user):
    return '/hr' if user.role == 'ADMIN_HR' else '/manager'


def brief(workflow, *, deliver=False):
    owner = workflow.owner
    reports = directory().filter(employee__manager__user=owner)
    if owner.role == 'ADMIN_HR':
        reports = directory().filter(employee__isnull=False).exclude(pk=owner.pk)
        reports = reports.filter(role__in=['EMPLOYEE', 'MANAGER'])
    cutoff = timezone.now() - timedelta(days=7)
    tasks = visible_tasks(owner)
    today = timezone.localdate()
    sections = ['## Weekly team brief']
    exchanges = []
    for person in reports:
        assigned = tasks.filter(assigned_to__user=person)
        done = assigned.filter(status='COMPLETED', updated_at__gte=cutoff)
        overdue = assigned.filter(due_date__lt=today).exclude(status__in=['COMPLETED', 'CANCELLED'])
        blockers = TaskActivity.objects.filter(
            task__in=assigned.exclude(status__in=['COMPLETED', 'CANCELLED']),
            kind='COMMENT', message__istartswith='Blocker:', created_at__gte=cutoff,
        )
        completed_count, overdue_count, blocker_count = done.count(), overdue.count(), blockers.count()
        summary = [f'{completed_count} completed tasks updated this week · {overdue_count} overdue · {blocker_count} recorded blockers']
        for item in done.order_by('-updated_at')[:3]:
            summary.append(f'- Completed: [Task #{item.pk}]({prefix(owner)}/tasks?task={item.pk}) · {item.title}')
        for item in overdue.order_by('due_date')[:3]:
            summary.append(f'- Overdue: [Task #{item.pk}]({prefix(owner)}/tasks?task={item.pk}) · {item.title} ({item.due_date})')
        for item in blockers.order_by('-created_at')[:3]:
            summary.append(f'- [Task #{item.task_id}]({prefix(owner)}/tasks?task={item.task_id}) · {item.message[:220]}')
        exchanges.append((person, '\n\n'.join(summary)))
        sections.append(f'### {person.get_full_name() or person.employee.employee_id}\n' + '\n\n'.join(summary))
    if deliver:
        for person, summary in exchanges:
            with track_activity(person, 'Agent consultation', requester=owner, topic='weekly brief'):
                put_exchange(owner, person, 'Share completed work, overdue tasks, and recorded blockers for the weekly brief.', summary)
    if not exchanges:
        sections.append('No direct reports are available for this brief.')
    sections.append(f'[Open tasks]({prefix(owner)}/tasks)')
    return '\n\n'.join(sections)


def put_exchange(owner, partner, prompt, reply):
    thread, _ = MessageThread.objects.get_or_create(kind=MessageThread.Kind.AGENTS, owner=owner, partner=partner)
    ThreadMessage.objects.bulk_create([
        ThreadMessage(thread=thread, sender=owner, text=prompt, is_agent=owner.pk != partner.pk),
        ThreadMessage(thread=thread, sender=partner, text=reply, is_agent=True),
    ])
    thread.save(update_fields=['updated_at'])
    return thread


def onboarding(workflow, payload, *, deliver=False):
    people = Employee.objects.filter(status='ACTIVE', user__is_active=True)
    employee = (people.filter(pk=payload['pk']).first() if 'pk' in payload
                else people.filter(onboarding_items__completed=False).distinct().order_by('-pk').first())
    if not employee:
        return 'No active employee with onboarding records.'
    when_created = payload.get('event') == 'employee-created'
    checklist = ONBOARDING_TITLES | set(workflow.department_checklists.get(str(employee.department_id), []))
    if when_created and deliver:
        for title in sorted(checklist):
            OnboardingItem.objects.get_or_create(employee=employee, title=title)
    open_count = employee.onboarding_items.filter(completed=False).count()
    if when_created and not deliver:
        open_count = max(open_count, len(checklist))
    name = employee.user.get_full_name() or employee.employee_id
    if deliver and open_count:
        suffix = f'{open_count} onboarding items are open. Open employee details to review the checklist.'
        Notification.objects.create(recipient=employee.user, title='Your onboarding checklist', message=suffix)
        manager = employee.manager.user if employee.manager_id else workflow.owner
        if manager.is_active and (manager.pk != employee.user_id):
            Notification.objects.create(recipient=manager, title=f'Onboarding for {name}', message=suffix,
                                        action_url=f'{prefix(manager)}/employees/{employee.pk}')
    return f'{name} has {open_count} open onboarding items.'


def leave_coverage(workflow, payload, *, deliver=False):
    leave = (LeaveRequest.objects.filter(pk=payload['pk']).first() if 'pk' in payload
             else LeaveRequest.objects.filter(status='PENDING').order_by('-pk').first())
    if not leave:
        return 'No pending leave requests are available to preview.'
    if payload.get('event') == 'leave-approved':
        if leave.status != 'APPROVED':
            return 'The request is no longer approved.'
        result = f'Approved leave from {leave.start_date} to {leave.end_date} is visible in the OptiCore team calendar.'
        if deliver:
            manager = leave.employee.manager
            recipient = manager.user if manager and manager.user.is_active and manager.user.role == 'MANAGER' else workflow.owner
            Notification.objects.create(
                recipient=recipient, title='Team calendar updated', message=result,
                action_url=f'{prefix(recipient)}/calendar',
            )
        return result
    if leave.status != 'PENDING':
        return 'The request is no longer pending.'
    manager = leave.employee.manager
    overlap = LeaveRequest.objects.filter(
        status='APPROVED', start_date__lte=leave.end_date, end_date__gte=leave.start_date,
    ).exclude(employee=leave.employee)
    if manager:
        overlap = overlap.filter(employee__manager=manager)
    else:
        overlap = overlap.filter(employee__department=leave.employee.department)
    due = Task.objects.filter(assigned_to=leave.employee, due_date__range=(leave.start_date, leave.end_date))
    if manager:
        due = due.filter(project__manager=manager)
    due = due.exclude(status__in=['COMPLETED', 'CANCELLED'])
    result = f'{overlap.count()} overlapping approved requests · {due.count()} open tasks due during leave.'
    if deliver:
        recipient = manager.user if manager and manager.user.is_active and manager.user.role == 'MANAGER' else workflow.owner
        Notification.objects.create(recipient=recipient, title='Leave coverage checklist', message=result,
                                    notification_type='LEAVE_REQUEST')
    return result


def preview(workflow):
    if workflow.kind == Kind.BRIEF:
        return brief(workflow)
    if workflow.kind == Kind.ONBOARDING:
        return onboarding(workflow, {})
    if workflow.kind == Kind.LEAVE:
        return leave_coverage(workflow, {})
    return 'No local workflow preview is available.'


def run_effect(run):
    workflow = run.workflow
    payload = run.payload
    if not workflow or not workflow.enabled or not run.owner.is_active:
        return None
    if workflow.kind == Kind.BRIEF:
        if run.owner.role not in ('ADMIN_HR', 'MANAGER'):
            return None
        result = brief(workflow, deliver=True)
        thread = put_exchange(run.owner, run.owner, 'Weekly team brief', result)
        path = f'{prefix(run.owner)}/messages?mode=agents&thread={thread.pk}'
        Notification.objects.create(recipient=run.owner, title='Weekly team brief ready',
                                    message='Open Messages to review your team brief.', action_url=path)
        return result
    if run.owner.role != 'ADMIN_HR':
        return None
    if workflow.kind == Kind.ONBOARDING:
        return onboarding(workflow, payload, deliver=True)
    if workflow.kind == Kind.LEAVE:
        return leave_coverage(workflow, payload, deliver=True)
    return None


def schedule_due():
    now = timezone.now()
    for workflow in Workflow.objects.filter(kind=Kind.BRIEF, enabled=True, owner__is_active=True, next_run_at__lte=now):
        enqueue(workflow, f'weekly:{workflow.pk}:{timezone.localtime(workflow.next_run_at).isoformat()}')
        Workflow.objects.filter(pk=workflow.pk, next_run_at=workflow.next_run_at, enabled=True).update(
            next_run_at=next_weekly_run(workflow.weekday, workflow.run_time, now),
        )
    workflow = Workflow.objects.filter(kind=Kind.ONBOARDING, enabled=True, owner__is_active=True,
                                       owner__role='ADMIN_HR').first()
    if workflow:
        day = timezone.localdate()
        new_hires = AutomationRun.objects.filter(
            kind=Kind.ONBOARDING, payload__event='employee-created', available_at__date=day,
        ).values_list('payload__pk', flat=True)
        pending = Employee.objects.filter(
            status='ACTIVE', onboarding_items__completed=False,
        ).exclude(pk__in=new_hires).distinct()
        for pk in pending.values_list('pk', flat=True).iterator():
            enqueue(workflow, f'onboarding-reminder:{pk}:{day}', {'pk': pk})


def process_runs(limit=25):
    schedule_due()
    now = timezone.now()
    stale = AutomationRun.objects.filter(status=State.RUNNING, started_at__lt=now - timedelta(minutes=20))
    stale.filter(attempts__lt=3).update(
        status=State.QUEUED, available_at=now,
    )
    stale.filter(attempts__gte=3).update(
        status=State.FAILED, result='Execution stopped before delivery could be confirmed.', finished_at=now,
    )
    pending = AutomationRun.objects.filter(status=State.QUEUED, available_at__lte=now).order_by('pk')
    for pk in list(pending.values_list('pk', flat=True)[:limit]):
        execute_run(pk)
    return AutomationRun.objects.filter(status=State.QUEUED).count()


def execute_run(pk):
    from django.db.models import F

    if not AutomationRun.objects.filter(pk=pk, status=State.QUEUED).update(
        status=State.RUNNING, started_at=timezone.now(), attempts=F('attempts') + 1,
    ):
        return AutomationRun.objects.get(pk=pk)
    run = AutomationRun.objects.select_related('owner', 'workflow').get(pk=pk)
    try:
        with transaction.atomic():
            result = run_effect(run)
            run.status = State.DONE if result is not None else State.SKIPPED
            run.result = result if result is not None else 'Workflow is disabled or its owner lost access.'
            run.finished_at = timezone.now()
            run.save(update_fields=['status', 'result', 'finished_at'])
    except Exception as exc:
        logger.warning('Automation run %s failed (%s)', pk, type(exc).__name__)
        run.status = State.FAILED
        run.result = 'Workflow could not finish.'
        run.finished_at = timezone.now()
        run.save(update_fields=['status', 'result', 'finished_at'])
    return run
