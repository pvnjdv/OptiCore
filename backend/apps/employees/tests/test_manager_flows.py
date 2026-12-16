from django.test import TestCase
from django.utils import timezone
from rest_framework.test import APIClient

from apps.authentication.models import User
from apps.employees.models import Employee
from apps.notifications.models import Notification
from apps.projects.models import Project, Task


class ManagerFlowTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        today = timezone.localdate()
        def person(email, role, employee_id, manager=None):
            user = User.objects.create_user(email=email, password='password', role=role, is_approved=True, approval_status='APPROVED')
            return Employee.objects.create(user=user, employee_id=employee_id, manager=manager, position=role, hire_date=today, salary=1000)
        self.manager = person('manager@example.com', 'MANAGER', 'M001')
        self.worker = person('worker@example.com', 'EMPLOYEE', 'E001', self.manager)
        self.outsider = person('outsider@example.com', 'EMPLOYEE', 'E002')
        self.client.force_authenticate(self.manager.user)

    def test_manager_assigns_task_and_employee_updates_it(self):
        project = self.client.post('/api/v1/projects/', {'name': 'Project', 'manager': self.manager.id, 'start_date': timezone.localdate().isoformat(), 'status': 'IN_PROGRESS'}, format='json')
        self.assertEqual(project.status_code, 201, project.data)
        task = self.client.post('/api/v1/tasks/', {'title': 'Build feature', 'project': project.data['id'], 'assigned_to': self.worker.id}, format='json')
        self.assertEqual(task.status_code, 201, task.data)
        self.assertTrue(Notification.objects.filter(recipient=self.worker.user, title='Task assigned').exists())
        denied = self.client.post('/api/v1/tasks/', {'title': 'Outsider', 'project': project.data['id'], 'assigned_to': self.outsider.id}, format='json')
        self.assertEqual(denied.status_code, 403)
        self.client.force_authenticate(self.worker.user)
        self.assertEqual(self.client.post(f"/api/v1/tasks/{task.data['id']}/update_status/", {'status': 'COMPLETED'}).status_code, 200)
        self.assertTrue(Notification.objects.filter(recipient=self.manager.user, title='Task status updated').exists())
        self.client.force_authenticate(self.manager.user)
        self.assertEqual(self.client.get('/api/v1/dashboard/manager/').data['completed_tasks'], 1)

    def test_manager_cannot_access_other_team(self):
        self.assertEqual(self.client.get(f'/api/v1/employees/{self.outsider.id}/').status_code, 404)
        self.assertEqual(self.client.get('/api/v1/dashboard/manager/').data['team_members'], 1)

    def test_manager_review_is_visible_to_employee_and_admin(self):
        admin = User.objects.create_user(email='hr@example.com', password='password', role='ADMIN_HR', is_approved=True, approval_status='APPROVED')
        today = timezone.localdate().isoformat()
        result = self.client.post('/api/v1/performance/reviews/', {
            'employee': self.worker.user_id, 'reviewer': self.manager.user_id,
            'period_start': today, 'period_end': today, 'review_type': 'MANAGER', 'summary': 'Good work',
        }, format='json')
        self.assertEqual(result.status_code, 201, result.data)
        self.assertEqual(self.client.post(f"/api/v1/performance/reviews/{result.data['id']}/submit/").status_code, 200)
        self.assertTrue(Notification.objects.filter(recipient=self.worker.user, title='Performance review submitted').exists())
        self.assertTrue(Notification.objects.filter(recipient=admin, title='Performance review submitted').exists())
        self.client.force_authenticate(self.worker.user)
        reviews = self.client.get('/api/v1/performance/reviews/').data['results']
        self.assertEqual(reviews[0]['summary'], 'Good work')
