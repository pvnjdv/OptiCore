from datetime import timedelta

from django.test import TestCase
from django.utils import timezone
from rest_framework.test import APIClient

from apps.ai.models import AgentActivity, ThreadMessage
from apps.authentication.models import User
from apps.employees.models import Department, Employee, OnboardingItem
from apps.leaves.models import LeaveType
from apps.notifications.models import Notification
from apps.projects.models import Project, ProjectMember, Task, TaskActivity
from .engine import process_runs, schedule_due
from .models import AutomationRun, Workflow


class AutomationTests(TestCase):
    root = '/api/v1/automations/'

    def setUp(self):
        self.client = APIClient()
        self.admin = self.user('admin', 'ADMIN_HR')
        self.manager = self.person('manager', 'MANAGER')
        self.employee = self.person('employee', manager=self.manager)
        self.peer = self.person('peer', manager=self.manager)
        self.outside = self.person('outside')
        self.project = Project.objects.create(name='Internal', manager=self.manager, start_date=timezone.localdate())
        self.task = Task.objects.create(title='Review documentation', project=self.project, assigned_to=self.employee,
                                        created_by=self.manager, due_date=timezone.localdate() - timedelta(days=2))
        ProjectMember.objects.create(project=self.project, employee=self.peer)

    def user(self, name, role):
        return User.objects.create_user(email=f'{name}@example.test', first_name=name.title(), role=role,
                                        is_approved=True, approval_status='APPROVED')

    def person(self, name, role='EMPLOYEE', manager=None):
        return Employee.objects.create(user=self.user(name, role), employee_id=name.upper(), manager=manager,
                                       position='Engineer', salary=1000, hire_date=timezone.localdate())

    def authenticate(self, user):
        self.client.force_authenticate(user)

    def test_weekly_preview_is_read_only_and_repeated_run_does_not_duplicate_messages(self):
        self.authenticate(self.manager.user)
        TaskActivity.objects.create(task=self.task, kind='COMMENT', message='Blocker: awaiting equipment')
        preview = self.client.post(self.root + 'workflows/weekly_brief/preview/').data
        self.assertIn('Blocker: awaiting equipment', preview['result'])
        self.assertIn(f'?task={self.task.pk}', preview['result'])
        self.assertNotIn('Outside', preview['result'])
        self.assertEqual(ThreadMessage.objects.count(), 0)
        self.assertEqual(AutomationRun.objects.count(), 0)

        self.assertEqual(self.client.patch(self.root + 'workflows/weekly_brief/',
                                           {'enabled': True}, format='json').status_code, 200)
        first = self.client.post(self.root + 'workflows/weekly_brief/run/').data
        second = self.client.post(self.root + 'workflows/weekly_brief/run/').data
        self.assertEqual(first['status'], 'completed')
        self.assertEqual(first['id'], second['id'])
        self.assertEqual(ThreadMessage.objects.count(), 6)
        self.assertEqual(AgentActivity.objects.filter(operation='Agent consultation').count(), 2)

    def test_scheduler_claims_due_weekly_slot_once(self):
        rule = Workflow.objects.create(owner=self.manager.user, enabled=True, kind=Workflow.Kind.BRIEF,
                                       next_run_at=timezone.now() - timedelta(minutes=1))
        schedule_due()
        schedule_due()
        self.assertEqual(AutomationRun.objects.filter(workflow=rule).count(), 1)
        process_runs()
        self.assertEqual(AutomationRun.objects.get(workflow=rule).status, 'completed')

    def test_employee_create_enqueues_department_checklist_and_reminders(self):
        self.authenticate(self.admin)
        department = Department.objects.create(name='Engineering')
        Workflow.objects.create(owner=self.admin, kind=Workflow.Kind.ONBOARDING, enabled=True,
                                department_checklists={str(department.pk): ['Request development access']})
        result = self.client.post('/api/v1/employees/', {
            'department': department.pk, 'manager': self.manager.pk, 'position': 'Engineer',
            'hire_date': timezone.localdate().isoformat(), 'salary': '50000',
            'user_data': {'email': 'new@example.test', 'password': 'temporary123', 'first_name': 'New', 'last_name': 'Hire'},
        }, format='json')
        self.assertEqual(result.status_code, 201, result.data)
        employee = Employee.objects.get(user__email='new@example.test')
        self.assertTrue(AutomationRun.objects.filter(key=f'employee-created:{employee.pk}').exists())
        process_runs()
        self.assertTrue(OnboardingItem.objects.filter(employee=employee, title='Request development access').exists())
        self.assertTrue(Notification.objects.filter(recipient=employee.user, title='Your onboarding checklist').exists())

    def test_leave_coverage_and_calendar_notice_are_local(self):
        Workflow.objects.create(kind=Workflow.Kind.LEAVE, enabled=True, owner=self.admin)
        kind = LeaveType.objects.create(name='Time off', days_allowed_per_year=20)
        self.authenticate(self.employee.user)
        date = timezone.localdate().isoformat()
        leave = self.client.post('/api/v1/leaves/leave-requests/', {
            'leave_type': kind.id, 'start_date': date, 'end_date': date, 'reason': 'Personal',
        }, format='json')
        self.assertEqual(leave.status_code, 201, leave.data)
        process_runs()
        self.assertTrue(Notification.objects.filter(recipient=self.manager.user, title='Leave coverage checklist').exists())
        self.authenticate(self.manager.user)
        self.assertEqual(self.client.post(f"/api/v1/leaves/leave-requests/{leave.data['id']}/approve/").status_code, 200)
        process_runs()
        recorded = AutomationRun.objects.get(key=f"leave-approved:{leave.data['id']}")
        self.assertEqual(recorded.status, 'completed')
        self.assertIn('OptiCore team calendar', recorded.result)
        self.assertTrue(Notification.objects.filter(recipient=self.manager.user, action_url='/manager/calendar').exists())

    def test_reassignment_requires_approval_and_team_scope(self):
        self.authenticate(self.manager.user)
        url = self.root + 'approvals/'
        payload = {'kind': 'task_reassignment', 'title': 'Cover documentation',
                   'task_id': self.task.pk, 'employee_id': self.peer.pk}
        self.assertEqual(self.client.post(url, {**payload, 'employee_id': self.outside.pk}, format='json').status_code, 400)
        proposal = self.client.post(url, payload, format='json')
        self.assertEqual(proposal.status_code, 201, proposal.data)
        self.task.refresh_from_db()
        self.assertEqual(self.task.assigned_to, self.employee)
        approval = f"{url}{proposal.data['id']}/decision/"
        self.assertEqual(self.client.post(approval, {'decision': 'approved'}, format='json').status_code, 200)
        self.assertEqual(self.client.post(approval, {'decision': 'approved'}, format='json').status_code, 400)
        self.task.refresh_from_db()
        self.assertEqual(self.task.assigned_to, self.peer)
