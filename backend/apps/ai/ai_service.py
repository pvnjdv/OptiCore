"""Read-only assistant operations. Authorization is applied before data is summarized."""
import os
import re
from django.conf import settings
from django.utils import timezone
from apps.employees.models import Employee
from apps.projects.models import Task
from apps.leaves.models import LeaveRequest
from apps.attendance.models import AttendanceRecord
from apps.performance.models import Goal, Review

TOOLS = {
    'overview': 'Summarize employees, tasks, leave and goals',
    'draft_report': 'Draft a workspace summary for review',
    'tasks': 'Summarize visible tasks and overdue work',
    'leaves': 'Summarize visible leave requests',
    'attendance': 'Summarize recorded attendance today',
    'performance': 'Summarize visible goals and reviews',
}


def identity(user):
    employee = getattr(user, 'employee', None)
    employee_id = employee.employee_id if employee else None
    default = 'OptiCore Assist' if user.role == 'ADMIN_HR' else f'{employee_id or "My"} Agent'
    personal = getattr(user, 'agent_settings', None)
    return {'name': personal.name if personal and personal.name else default,
            'default_name': default, 'employee_id': employee_id,
            'employee_name': user.get_full_name() or user.email}


class AIService:
    def __init__(self):
        self.last_result = None

    def answer(self, query, user, tool=None):
        base = '/hr' if user.role == 'ADMIN_HR' else '/manager' if user.role == 'MANAGER' else '/employee'
        owner = identity(user)
        if re.search(r'whose|who.*agent|who.*you|your.*owner|your.*name', query, re.I):
            result = {'response': f"I am {owner['name']}, the agent for {owner['employee_name']}" + (f" ({owner['employee_id']})." if owner['employee_id'] else ' (HR administrator).'), 'sources': [], 'tool': 'identity', 'mode': 'local'}
            self.last_result = result
            return result
        if tool is None:
            text = query.lower()
            tool = next((key for words, key in [(['draft', 'report commentary'], 'draft_report'), (['task', 'project', 'overdue', 'workload'], 'tasks'), (['leave', 'absence'], 'leaves'), (['attendance', 'present', 'clock'], 'attendance'), (['goal', 'review', 'performance'], 'performance')] if any(word in text for word in words)), 'overview')
            # Optional external model classifies intent only; database records stay local.
            if os.environ.get('AI_ENABLED', 'false').lower() == 'true' and not settings.USE_STUB and os.environ.get('GEMINI_API_KEY') and os.environ.get('AI_MODEL'):
                try:
                    from google import genai
                    response = genai.Client(api_key=os.environ['GEMINI_API_KEY']).models.generate_content(
                        model=os.environ['AI_MODEL'],
                        contents=f"Classify this HR question into one word: {', '.join(TOOLS)}. Return only that word. Question: {query}")
                    candidate = response.text.strip().lower()
                    if candidate in TOOLS:
                        tool = candidate
                except Exception:
                    pass
        if tool not in TOOLS:
            raise ValueError('Unknown assistant operation.')
        employees = Employee.objects.select_related('user')
        if user.role == 'MANAGER':
            employees = employees.filter(manager__user=user)
        elif user.role != 'ADMIN_HR':
            employees = employees.filter(user=user)
        tasks = Task.objects.filter(assigned_to__in=employees)
        if user.role == 'MANAGER':
            tasks = tasks.filter(project__manager__user=user)
        leaves = LeaveRequest.objects.filter(employee__in=employees)
        attendance = AttendanceRecord.objects.filter(employee__in=employees, date=timezone.localdate())
        goals = Goal.objects.filter(owner__employee__in=employees)
        reviews = Review.objects.filter(employee__employee__in=employees)
        parts, sources = [], []
        if tool in ('overview', 'draft_report'):
            parts.append(f"Employees in your scope: {employees.filter(status='ACTIVE', user__is_active=True).count()} active.")
        if tool in ('overview', 'draft_report', 'tasks'):
            overdue = tasks.filter(due_date__lt=timezone.localdate()).exclude(status__in=['COMPLETED', 'CANCELLED'])
            parts.append(f"Tasks: {tasks.count()} total, {tasks.filter(status='COMPLETED').count()} completed, {overdue.count()} overdue.")
            if tool == 'tasks':
                parts.extend(f"• {task.title} — {task.status.replace('_', ' ').lower()}, due {task.due_date or 'not set'}." for task in tasks.order_by('due_date')[:10])
            sources.append({'label': 'Tasks', 'url': base + '/tasks'})
        if tool in ('overview', 'draft_report', 'leaves'):
            parts.append(f"Leave requests: {leaves.filter(status='PENDING').count()} pending, {leaves.filter(status='APPROVED').count()} approved.")
            sources.append({'label': 'Leave requests', 'url': base + '/leaves'})
        if tool in ('overview', 'draft_report', 'attendance'):
            parts.append(f"Attendance today: {attendance.filter(status__in=['PRESENT', 'LATE', 'OVERTIME']).count()} present, {attendance.filter(status='ABSENT').count()} recorded absent. Missing records are not counted as absences.")
            sources.append({'label': 'Attendance records', 'url': base + '/attendance-history'})
        if tool in ('overview', 'draft_report', 'performance'):
            parts.append(f"Goals: {goals.count()} total, {goals.filter(status='ACHIEVED').count()} achieved. Reviews: {reviews.count()} total, {reviews.filter(status='SUBMITTED').count()} submitted.")
            sources.append({'label': 'Performance', 'url': base + '/performance'})
        if tool == 'draft_report':
            parts.insert(0, f'Draft workspace summary — {timezone.localdate()}')
            parts.append('Review this draft and its source records before sharing.')
        result = {'response': '\n\n'.join(parts), 'sources': sources, 'tool': tool, 'mode': 'local',
                  'trace': ['Identify authenticated user', 'Apply role and employee scope', f'Run read-only {tool} operation', 'Return summary and source links']}
        self.last_result = result
        return result

    def process_query(self, query, user):
        return self.answer(query, user)['response']
