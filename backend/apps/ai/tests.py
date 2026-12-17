from django.test import TestCase
from django.utils import timezone
from rest_framework.test import APIClient
from apps.authentication.models import User
from apps.employees.models import Employee
from apps.projects.models import Project, Task
from .models import ChatMessage


class AssistantTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        def person(email, role, number, manager=None):
            user = User.objects.create_user(email=email, password='password', role=role, first_name=number, is_approved=True, approval_status='APPROVED')
            return Employee.objects.create(user=user, employee_id=number, manager=manager, position=role, hire_date=timezone.localdate(), salary=1000)
        self.manager = person('manager@example.test', 'MANAGER', 'M1')
        self.worker = person('employee@example.test', 'EMPLOYEE', 'E1', self.manager)
        self.outsider = person('other@example.test', 'EMPLOYEE', 'E2')
        self.admin = User.objects.create_user(email='admin@example.test', password='password', role='ADMIN_HR')
        project = Project.objects.create(name='Project', manager=self.manager, start_date=timezone.localdate())
        Task.objects.create(title='Visible work', assigned_to=self.worker, created_by=self.manager, project=project)
        Task.objects.create(title='Private other work', assigned_to=self.outsider, created_by=self.manager, project=project)

    def test_personal_name_never_changes_owner(self):
        self.client.force_authenticate(self.worker.user)
        self.assertEqual(self.client.get('/api/v1/ai/settings/').data['name'], 'E1 Agent')
        self.assertEqual(self.client.patch('/api/v1/ai/settings/', {'name': 'My Helper'}).status_code, 200)
        result = self.client.post('/api/v1/ai/chat/', {'message': 'Whose agent are you?'}).data
        self.assertIn('My Helper', result['response'])
        self.assertIn('E1', result['response'])
        self.client.force_authenticate(self.outsider.user)
        self.assertEqual(self.client.get('/api/v1/ai/settings/').data['name'], 'E2 Agent')
        self.assertEqual(len(self.client.get('/api/v1/ai/history/').data), 0)
        self.client.force_authenticate(self.admin)
        self.assertEqual(self.client.get('/api/v1/ai/settings/').data['name'], 'OptiCore Assist')

    def test_scoped_tasks_and_playground(self):
        for user in [self.worker.user, self.manager.user]:
            self.client.force_authenticate(user)
            result = self.client.post('/api/v1/ai/chat/', {'message': 'Show tasks'}).data
            self.assertIn('Visible work', result['response'])
            self.assertNotIn('Private other work', result['response'])
        self.assertEqual(self.client.post('/api/v1/ai/playground/', {'tool': 'tasks'}).status_code, 200)
        self.assertEqual(Task.objects.count(), 2)
        self.client.force_authenticate(self.worker.user)
        self.assertEqual(self.client.get('/api/v1/ai/playground/').status_code, 403)
        self.assertEqual(self.client.post('/api/v1/ai/chat/', {'message': ['invalid']}, format='json').status_code, 400)
        self.client.force_authenticate(self.admin)
        result = self.client.post('/api/v1/ai/chat/', {'message': 'Show tasks'}).data
        self.assertIn('Private other work', result['response'])

    def test_draft_summary_keeps_sources_and_does_not_write_tasks(self):
        self.client.force_authenticate(self.admin)
        result = self.client.post('/api/v1/ai/chat/', {'message': 'Draft a report'}).data
        self.assertEqual(result['tool'], 'draft_report')
        self.assertIn('Draft workspace summary', result['response'])
        history = self.client.get('/api/v1/ai/history/').data
        self.assertEqual(history[0]['sources'], result['sources'])
        self.assertEqual(Task.objects.count(), 2)
