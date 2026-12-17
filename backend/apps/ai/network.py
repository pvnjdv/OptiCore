"""Directory and read-only cooperation between employee agents."""
from contextlib import contextmanager

from django.apps import apps
from django.contrib.auth import get_user_model
from django.db.models import Q
from django.utils import timezone

from .models import AgentActivity
from .workspace import Workspace

SHARED_TOPICS = {
    'tasks': ('projects.Task', 'tasks', 'assigned_to__user', ('title', 'status', 'due_date')),
    'attendance': ('attendance.AttendanceRecord', 'employee', 'employee__user', ('date', 'status', 'total_hours')),
    'leave': ('leaves.LeaveRequest', 'employee', 'employee__user', ('start_date', 'end_date', 'status')),
    'goals': ('performance.Goal', 'goals', 'owner', ('title', 'status', 'due_date')),
}


def directory():
    return get_user_model().objects.filter(is_active=True).filter(
        Q(role='ADMIN_HR') | Q(is_approved=True, approval_status='APPROVED')
    ).select_related('employee__department', 'agent_settings')


def person_card(user):
    from .ai_service import identity

    agent = identity(user)
    employee = getattr(user, 'employee', None)
    return {
        'id': user.pk,
        'name': user.get_full_name() or (employee.employee_id if employee else user.get_role_display()),
        'role': user.get_role_display(),
        'agent_name': agent['name'],
        'employee_id': agent['employee_id'],
        'position': employee.position if employee else '',
        'department': employee.department.name if employee and employee.department else '',
    }


@contextmanager
def track_activity(agent, operation):
    activity = AgentActivity.objects.create(agent=agent, operation=operation)
    try:
        yield
    except Exception:
        activity.status = 'failed'
        raise
    else:
        activity.status = 'completed'
    finally:
        activity.finished_at = timezone.now()
        activity.save(update_fields=['status', 'finished_at'])


class AgentNetwork:
    def __init__(self, requester):
        self.requester = requester

    def find_agents(self, search: str) -> dict:
        """Find coworkers' agents by employee name, ID, position or agent name."""
        candidates = search_directory(directory(), search)
        return {'agents': [person_card(user) for user in candidates[:12]]}

    def ask_coworker_agent(self, agent_id: int, topic: str) -> dict:
        """Ask a coworker's agent for profile, tasks, attendance, leave, or goals."""
        target = directory().filter(pk=agent_id).first()
        if not target:
            return {'error': 'Agent is unavailable.'}
        return self.share(target, topic)

    def share(self, target, topic):
        if topic != 'profile' and topic not in SHARED_TOPICS:
            return {'error': 'Choose profile, tasks, attendance, leave, or goals.'}
        with track_activity(target, 'Workspace lookup'):
            result = {'agent': person_card(target)}
            if topic in SHARED_TOPICS:
                model, scope, relation, fields = SHARED_TOPICS[topic]
                visible = Workspace(self.requester).scope(apps.get_model(model).objects.all(), scope)
                rows = visible.filter(**{relation: target})
                result['visible_record_count'] = rows.count()
                result[topic] = [
                    {key: value if isinstance(value, (str, int, float)) or value is None else str(value)
                     for key, value in row.items()}
                    for row in rows.order_by('-pk').values(*fields)[:20]
                ]
            return result


def search_directory(queryset, search):
    for word in search[:120].split()[:6]:
        match = (
            Q(first_name__icontains=word) | Q(last_name__icontains=word)
            | Q(employee__employee_id__icontains=word) | Q(employee__position__icontains=word)
            | Q(agent_settings__name__icontains=word)
        )
        default_name = Q(agent_settings__isnull=True) | Q(agent_settings__name='')
        if word.casefold() in 'opticore assist':
            match |= default_name & Q(role='ADMIN_HR')
        if word.casefold() in 'agent':
            match |= default_name & ~Q(role='ADMIN_HR')
        queryset = queryset.filter(match)
    return queryset.order_by('first_name', 'last_name', 'pk')
