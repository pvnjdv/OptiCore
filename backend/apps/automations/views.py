from django.utils import timezone
from django.shortcuts import get_object_or_404
from rest_framework import serializers
from rest_framework.decorators import api_view, permission_classes
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.permissions import BasePermission, IsAuthenticated
from rest_framework.response import Response

from .approvals import resolve, valid_proposal
from .engine import enqueue, execute_run, next_weekly_run, preview, process_runs
from .models import Approval, AutomationRun, Workflow



class CanManageAutomations(BasePermission):
    def has_permission(self, request, view):
        return request.user.role in ('ADMIN_HR', 'MANAGER') and request.user.is_active


def is_admin(user):
    return user.role == 'ADMIN_HR'


def require_admin(user):
    if not is_admin(user):
        raise PermissionDenied('HR admin access required.')


class WorkflowSettings(serializers.Serializer):
    enabled = serializers.BooleanField(required=False)
    weekday = serializers.IntegerField(min_value=0, max_value=6, required=False)
    run_time = serializers.TimeField(required=False)
    department_checklists = serializers.DictField(
        child=serializers.ListField(child=serializers.CharField(max_length=160), max_length=20),
        required=False,
    )

    def validate_department_checklists(self, value):
        if len(value) > 100 or any(not key.isascii() or not key.isdecimal() or len(key) > 18 for key in value):
            raise ValidationError('Checklists must reference department IDs.')
        return value


class ProposalInput(serializers.Serializer):
    kind = serializers.ChoiceField(choices=[Approval.Kind.TASK, Approval.Kind.SCHEDULE, Approval.Kind.ANNOUNCEMENT])
    title = serializers.CharField(max_length=160)
    task_id = serializers.IntegerField(required=False, min_value=1, max_value=2**63 - 1)
    employee_id = serializers.IntegerField(required=False, min_value=1, max_value=2**63 - 1)
    workflow_id = serializers.IntegerField(required=False, min_value=1, max_value=2**63 - 1)
    weekday = serializers.IntegerField(required=False, min_value=0, max_value=6)
    time = serializers.TimeField(required=False)
    message = serializers.CharField(required=False, max_length=2000)

    def validate(self, fields):
        kind = fields['kind']
        required = {
            Approval.Kind.TASK: ('task_id', 'employee_id'),
            Approval.Kind.SCHEDULE: ('workflow_id', 'weekday', 'time'),
            Approval.Kind.ANNOUNCEMENT: ('message',),
        }[kind]
        if not all(key in fields for key in required):
            raise ValidationError('Complete the fields for the proposed action.')
        payload = {key: fields[key] for key in required}
        target = valid_proposal(self.context['user'], kind, payload)
        if kind == Approval.Kind.TASK:
            payload['previous_employee_id'] = target[0].assigned_to_id
        if kind == Approval.Kind.SCHEDULE:
            payload['time'] = payload['time'].isoformat(timespec='minutes')
        return {'kind': kind, 'title': fields['title'], 'payload': payload}


def workflow_for(user, kind):
    if kind not in Workflow.Kind.values:
        raise ValidationError('Choose an available workflow.')
    if kind != Workflow.Kind.BRIEF:
        require_admin(user)
        existing = Workflow.objects.filter(kind=kind).first()
        if existing:
            return existing
    else:
        existing = Workflow.objects.filter(kind=kind, owner=user).first()
        if existing:
            return existing
    return Workflow(kind=kind, owner=user)


def workflow_data(item):
    return {'id': item.pk, 'kind': item.kind, 'name': item.get_kind_display(), 'enabled': item.enabled,
            'weekday': item.weekday, 'run_time': item.run_time.isoformat(timespec='minutes'),
            'next_run_at': item.next_run_at,
            'department_checklists': item.department_checklists}


def run_data(item):
    return {'id': item.pk, 'kind': item.kind, 'status': item.status, 'result': item.result,
            'attempts': item.attempts, 'available_at': item.available_at,
            'started_at': item.started_at, 'finished_at': item.finished_at}


def approval_data(item):
    return {'id': item.pk, 'kind': item.kind, 'title': item.title, 'payload': item.payload,
            'requester': item.requester.get_full_name() or item.requester.email,
            'status': item.status, 'created_at': item.created_at, 'resolved_at': item.resolved_at}


@api_view(['GET'])
@permission_classes([IsAuthenticated, CanManageAutomations])
def dashboard(request):
    user = request.user
    kinds = Workflow.Kind.values if is_admin(user) else [Workflow.Kind.BRIEF]
    runs = AutomationRun.objects.all() if is_admin(user) else AutomationRun.objects.filter(owner=user)
    proposals = Approval.objects.select_related('requester')
    if not is_admin(user):
        proposals = proposals.filter(requester=user)
    workflows = [workflow_data(workflow_for(user, kind)) for kind in kinds]
    return Response({
        'workflows': workflows, 'runs': [run_data(item) for item in runs[:50]],
        'approvals': [approval_data(item) for item in proposals[:50]],
        'timezone': timezone.get_current_timezone_name(),
    })


@api_view(['PATCH'])
@permission_classes([IsAuthenticated, CanManageAutomations])
def settings(request, kind):
    workflow = workflow_for(request.user, kind)
    serializer = WorkflowSettings(data=request.data, partial=True)
    serializer.is_valid(raise_exception=True)
    values = serializer.validated_data
    if kind != Workflow.Kind.BRIEF and ({'weekday', 'run_time'} & values.keys()):
        raise ValidationError('This workflow runs from events.')
    if kind != Workflow.Kind.ONBOARDING and 'department_checklists' in values:
        raise ValidationError('Checklists apply only to onboarding.')
    for name, value in values.items():
        setattr(workflow, name, value)
    if kind == Workflow.Kind.BRIEF:
        workflow.next_run_at = next_weekly_run(workflow.weekday, workflow.run_time) if workflow.enabled else None
    else:
        workflow.owner = request.user
    workflow.save()
    return Response(workflow_data(workflow))


@api_view(['POST'])
@permission_classes([IsAuthenticated, CanManageAutomations])
def preview_workflow(request, kind):
    return Response({'result': preview(workflow_for(request.user, kind))})


@api_view(['POST'])
@permission_classes([IsAuthenticated, CanManageAutomations])
def run_now(request, kind):
    workflow = workflow_for(request.user, kind)
    if kind != Workflow.Kind.BRIEF:
        raise ValidationError('Use Preview for event workflows, or process the queued events.')
    if not workflow.enabled:
        raise ValidationError('Enable the workflow before running it.')
    stamp = next_weekly_run(workflow.weekday, workflow.run_time) - timezone.timedelta(days=7)
    run = enqueue(workflow, f'weekly:{workflow.pk}:{stamp.isoformat()}')
    return Response(run_data(execute_run(run.pk)))


@api_view(['POST'])
@permission_classes([IsAuthenticated, CanManageAutomations])
def drain(request):
    require_admin(request.user)
    return Response({'queued': process_runs(limit=3)})


@api_view(['POST'])
@permission_classes([IsAuthenticated, CanManageAutomations])
def retry(request, pk):
    user = request.user
    runs = AutomationRun.objects.all() if is_admin(user) else AutomationRun.objects.filter(owner=user)
    item = get_object_or_404(runs, pk=pk)
    if item.status != AutomationRun.State.FAILED:
        raise ValidationError('Only failed runs can be retried.')
    runs.filter(pk=pk, status=AutomationRun.State.FAILED).update(
        status=AutomationRun.State.QUEUED, available_at=timezone.now(),
    )
    return Response(run_data(execute_run(pk)))


@api_view(['POST'])
@permission_classes([IsAuthenticated, CanManageAutomations])
def propose(request):
    serializer = ProposalInput(data=request.data, context={'user': request.user})
    serializer.is_valid(raise_exception=True)
    item = Approval.objects.create(requester=request.user, **serializer.validated_data)
    return Response(approval_data(item), status=201)


@api_view(['POST'])
@permission_classes([IsAuthenticated, CanManageAutomations])
def decision(request, pk):
    user = request.user
    rows = Approval.objects.select_related('requester')
    if not is_admin(user):
        rows = rows.filter(requester=user)
    approval = get_object_or_404(rows, pk=pk)
    choice = request.data.get('decision')
    if choice not in ('approved', 'rejected'):
        raise ValidationError('Choose approve or reject.')
    resolve(approval, user, choice)
    approval.refresh_from_db()
    return Response(approval_data(approval))
