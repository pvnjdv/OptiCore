from django.db import transaction
from django.utils import timezone
from rest_framework.exceptions import PermissionDenied, ValidationError

from apps.employees.models import Employee
from apps.notifications.models import Notification
from apps.projects.models import ProjectMember, TaskActivity
from .engine import next_weekly_run, visible_tasks
from .models import Approval, Workflow


def valid_proposal(user, kind, payload):
    if not user.is_active or user.role not in ('ADMIN_HR', 'MANAGER'):
        raise PermissionDenied('Automation approval requires HR or manager access.')
    admin = user.role == 'ADMIN_HR'
    if kind == Approval.Kind.TASK:
        task = visible_tasks(user).filter(pk=payload['task_id']).first()
        employees = Employee.objects.filter(status='ACTIVE', user__is_active=True)
        if not admin:
            employees = employees.filter(manager__user=user)
        person = employees.filter(pk=payload['employee_id']).first()
        if not task or not person:
            raise ValidationError('The task or assignee is outside your workspace access.')
        if not ProjectMember.objects.filter(project=task.project, employee=person).exists():
            raise ValidationError('The new assignee must belong to the task project.')
        return task, person
    if kind == Approval.Kind.SCHEDULE:
        workflows = Workflow.objects.filter(kind=Workflow.Kind.BRIEF)
        if not admin:
            workflows = workflows.filter(owner=user)
        workflow = workflows.filter(pk=payload['workflow_id']).first()
        if not workflow:
            raise ValidationError('The weekly workflow is unavailable.')
        return workflow
    if kind == Approval.Kind.ANNOUNCEMENT:
        return


@transaction.atomic
def resolve(approval, reviewer, decision):
    if not Approval.objects.filter(pk=approval.pk, status='pending').update(
        reviewer=reviewer, status=decision, resolved_at=timezone.now(),
    ):
        raise ValidationError('This request has already been reviewed.')
    if decision == 'rejected':
        return

    payload = approval.payload
    kind = approval.kind
    # Validate again because roles, team assignments and schedules can change while waiting.
    valid_proposal(approval.requester, kind, payload)
    target = valid_proposal(reviewer, kind, payload)
    if kind == Approval.Kind.TASK:
        task, person = target
        if task.assigned_to_id != payload['previous_employee_id']:
            raise ValidationError('The assignee changed. Create a fresh proposal.')
        task.assigned_to = person
        task.save(update_fields=['assigned_to', 'updated_at'])
        TaskActivity.objects.create(task=task, author=reviewer, kind='COMMENT',
                                    message=f'Approved reassignment to {person.employee_id}.')
        Notification.objects.create(recipient=person.user, sender=reviewer, title='Task reassigned',
                                    message=task.title, notification_type='TASK_ASSIGNED')
    elif kind == Approval.Kind.SCHEDULE:
        target.weekday = payload['weekday']
        target.run_time = timezone.datetime.fromisoformat(f"2000-01-01T{payload['time']}").time()
        target.next_run_at = next_weekly_run(target.weekday, target.run_time) if target.enabled else None
        target.save(update_fields=['weekday', 'run_time', 'next_run_at'])
    elif kind == Approval.Kind.ANNOUNCEMENT:
        from apps.authentication.models import User
        recipients = User.objects.filter(is_active=True)
        if approval.requester.role == 'MANAGER':
            recipients = recipients.filter(employee__manager__user=approval.requester)
        Notification.objects.bulk_create([
            Notification(recipient=user, sender=reviewer, title=approval.title, message=payload['message'],
                         notification_type='ANNOUNCEMENT')
            for user in recipients.iterator()
        ])
