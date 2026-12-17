"""Small workspace counts backed by the assistant's record permissions."""
from django.apps import apps
from django.utils import timezone
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from .workspace import Workspace


def workspace_metrics(user, section):
    today = timezone.localdate()
    sections = {
        'employees': [
            ('employees', 'Active employees', {'status': 'ACTIVE'}),
            ('employees', 'Hired this month', {'hire_date__year': today.year, 'hire_date__month': today.month}),
            ('onboarding', 'Open onboarding items', {'completed': False}),
        ],
        'tasks': [
            ('projects', 'Projects in progress', {'status': 'IN_PROGRESS'}),
            ('tasks', 'Completed tasks', {'status': 'COMPLETED'}),
            ('tasks', 'Overdue tasks', {'due_date__lt': today, 'status__in': ['TODO', 'IN_PROGRESS', 'REVIEW']}),
        ],
        'leaves': [
            ('leave_requests', 'Pending requests', {'status': 'PENDING'}),
            ('leave_requests', 'Approved leave this month', {'status': 'APPROVED', 'start_date__lte': today,
                                                               'end_date__gte': today.replace(day=1)}),
            ('leave_types', 'Active leave types', {'is_active': True}),
        ],
        'attendance-history': [
            ('attendance', 'Attendance records this month', {'date__year': today.year, 'date__month': today.month}),
            ('attendance', 'Late records this month', {'date__year': today.year, 'date__month': today.month, 'status': 'LATE'}),
            ('attendance_corrections', 'Pending corrections', {'status': 'PENDING'}),
        ],
        'calendar': [
            ('holidays', 'Upcoming recorded holidays', {'date__gte': today}),
            ('leave_requests', 'Upcoming approved leave', {'status': 'APPROVED', 'start_date__gte': today}),
        ],
        'departments': [
            ('departments', 'Active departments', {'is_active': True}),
            ('employees', 'Active employees without a department', {'status': 'ACTIVE', 'department__isnull': True}),
        ],
        'performance': [
            ('goals', 'Achieved goals', {'status': 'ACHIEVED'}),
            ('goals', 'Overdue goals', {'status__in': ['OPEN', 'IN_PROGRESS'], 'due_date__lt': today}),
            ('reviews', 'Submitted or approved reviews', {'status__in': ['SUBMITTED', 'APPROVED']}),
        ],
        'documents': [
            ('documents', 'Documents on file', {}),
            ('documents', 'Expired documents', {'expiry_date__lt': today}),
            ('documents', 'Expiring within 30 days', {'expiry_date__range': (today, today + timezone.timedelta(days=30))}),
        ],
        'payslip': [
            ('payslips', 'Payslips on file', {}),
            ('payslips', 'Payslips this year', {'payroll_run__year': today.year}),
        ],
        'settings': [
            ('form_options', 'Active positions', {'category': 'position', 'is_active': True}),
            ('form_options', 'Active cities', {'category': 'city', 'is_active': True}),
        ],
    }
    workspace = Workspace(user)
    metrics = []
    for name, label, filters in sections.get(section, []):
        entry = workspace.datasets.get(name)
        if entry:
            records = workspace.scope(apps.get_model(entry.model).objects.all(), entry.scope)
            metrics.append({'label': label, 'value': records.filter(**filters).count()})
    return metrics


@api_view(['GET'])
@permission_classes([IsAuthenticated])
def page_metrics(request):
    return Response(workspace_metrics(request.user, request.query_params.get('section')))
