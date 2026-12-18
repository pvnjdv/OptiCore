from datetime import time

from django.conf import settings
from django.db import models
from django.db.models import Q


class Workflow(models.Model):
    class Kind(models.TextChoices):
        BRIEF = 'weekly_brief', 'Weekly team brief'
        ONBOARDING = 'onboarding', 'Employee onboarding'
        LEAVE = 'leave_coverage', 'Leave and team coverage'

    owner = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='+')
    kind = models.CharField(max_length=24, choices=Kind.choices)
    enabled = models.BooleanField(default=False)
    weekday = models.PositiveSmallIntegerField(default=0)
    run_time = models.TimeField(default=time(9))
    next_run_at = models.DateTimeField(null=True, blank=True)
    department_checklists = models.JSONField(default=dict, blank=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=['owner', 'kind'], name='unique_workflow_owner_kind'),
            models.UniqueConstraint(fields=['kind'], condition=~Q(kind='weekly_brief'), name='unique_org_workflow_kind'),
        ]


class AutomationRun(models.Model):
    class State(models.TextChoices):
        QUEUED = 'queued', 'Queued'
        RUNNING = 'running', 'Running'
        DONE = 'completed', 'Completed'
        FAILED = 'failed', 'Failed'
        SKIPPED = 'skipped', 'Skipped'

    workflow = models.ForeignKey(Workflow, null=True, on_delete=models.SET_NULL)
    owner = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='+')
    kind = models.CharField(max_length=32)
    key = models.CharField(max_length=160, unique=True)
    payload = models.JSONField(default=dict, blank=True)
    status = models.CharField(max_length=12, choices=State.choices, default=State.QUEUED)
    attempts = models.PositiveSmallIntegerField(default=0)
    available_at = models.DateTimeField(db_index=True)
    started_at = models.DateTimeField(null=True)
    finished_at = models.DateTimeField(null=True)
    result = models.TextField(blank=True)

    class Meta:
        ordering = ['-pk']


class Approval(models.Model):
    class Kind(models.TextChoices):
        TASK = 'task_reassignment', 'Task reassignment'
        SCHEDULE = 'schedule_change', 'Schedule change'
        ANNOUNCEMENT = 'announcement', 'Announcement'

    requester = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='+')
    reviewer = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, related_name='+')
    kind = models.CharField(max_length=24, choices=Kind.choices)
    title = models.CharField(max_length=160)
    payload = models.JSONField(default=dict)
    status = models.CharField(max_length=12, default='pending')
    created_at = models.DateTimeField(auto_now_add=True)
    resolved_at = models.DateTimeField(null=True)

    class Meta:
        ordering = ['-pk']
