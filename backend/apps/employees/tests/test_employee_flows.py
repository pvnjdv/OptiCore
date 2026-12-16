from datetime import timedelta
from django.test import TestCase
from django.utils import timezone
from rest_framework.test import APIClient

from apps.authentication.models import User
from apps.employees.models import Employee
from apps.leaves.models import LeaveType, LeaveRequest
from apps.notifications.models import Notification
from apps.projects.models import Project, Task


class EmployeeFlowTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.user = User.objects.create_user(email='one@example.com', password='password', role='EMPLOYEE', is_approved=True, approval_status='APPROVED')
        self.other = User.objects.create_user(email='two@example.com', password='password', role='EMPLOYEE', is_approved=True, approval_status='APPROVED')
        today = timezone.localdate()
        self.employee = Employee.objects.create(user=self.user, employee_id='EMP001', position='Developer', hire_date=today, salary=1000)
        self.other_employee = Employee.objects.create(user=self.other, employee_id='EMP002', position='Developer', hire_date=today, salary=1000)
        self.client.force_authenticate(user=self.user)

    def test_dashboard_and_notifications_only_include_current_user(self):
        today = timezone.localdate()
        project = Project.objects.create(name='Project', manager=self.employee, start_date=today)
        own_task = Task.objects.create(title='Mine', project=project, assigned_to=self.employee, created_by=self.employee)
        other_task = Task.objects.create(title='Other', project=project, assigned_to=self.other_employee, created_by=self.employee)
        mine = Notification.objects.create(recipient=self.user, title='Mine', message='Hello')
        other = Notification.objects.create(recipient=self.other, title='Other', message='Private')
        result = self.client.get('/api/v1/dashboard/employee/')
        self.assertEqual(result.data['tasks']['total'], 1)
        self.assertEqual(result.data['unread_notifications'], 1)
        self.assertEqual(self.client.post(f'/api/v1/tasks/{other_task.id}/update_status/', {'status': 'COMPLETED'}).status_code, 404)
        self.assertEqual(self.client.post(f'/api/v1/tasks/{own_task.id}/update_status/', {'status': 'COMPLETED'}).status_code, 200)
        self.assertEqual(self.client.get('/api/v1/dashboard/employee/').data['tasks']['completed'], 1)
        self.assertEqual(self.client.post(f'/api/v1/notifications/{other.id}/mark_read/').status_code, 404)
        self.assertEqual(self.client.post(f'/api/v1/notifications/{mine.id}/mark_read/').status_code, 200)
        mine.refresh_from_db()
        self.assertTrue(mine.is_read)

    def test_leave_uses_actual_type_and_validates_dates(self):
        leave_type = LeaveType.objects.create(name='Annual', days_allowed_per_year=12)
        today = timezone.localdate()
        payload = {'leave_type': leave_type.id, 'start_date': today.isoformat(), 'end_date': (today + timedelta(days=2)).isoformat(), 'reason': 'Family'}
        result = self.client.post('/api/v1/leaves/leave-requests/', payload, format='json')
        self.assertEqual(result.status_code, 201, result.data)
        leave = LeaveRequest.objects.get(pk=result.data['id'])
        self.assertEqual(leave.employee, self.employee)
        self.assertEqual(leave.days_requested, 3)
        payload['end_date'] = (today - timedelta(days=1)).isoformat()
        self.assertEqual(self.client.post('/api/v1/leaves/leave-requests/', payload, format='json').status_code, 400)
        self.assertEqual(self.client.get('/api/v1/leaves/leave-requests/balance/').data['total'], 12)

    def test_profile_changes_are_scoped_to_current_employee(self):
        result = self.client.patch('/api/v1/employees/update_profile/', {'address': 'Pune'}, format='json')
        self.assertEqual(result.status_code, 200)
        self.employee.refresh_from_db()
        self.assertEqual(self.employee.address, 'Pune')
        self.assertEqual(self.client.get(f'/api/v1/employees/{self.other_employee.id}/').status_code, 404)

    def test_leave_approval_notifies_employee(self):
        leave_type = LeaveType.objects.create(name='Annual', days_allowed_per_year=12)
        today = timezone.localdate()
        leave = LeaveRequest.objects.create(employee=self.employee, leave_type=leave_type, start_date=today, end_date=today, days_requested=1, reason='Personal')
        admin = User.objects.create_user(email='hr@example.com', password='password', role='ADMIN_HR', is_approved=True, approval_status='APPROVED')
        self.client.force_authenticate(user=admin)
        response = self.client.post(f'/api/v1/leaves/leave-requests/{leave.id}/approve/')
        self.assertEqual(response.status_code, 200, response.data)
        self.assertTrue(Notification.objects.filter(recipient=self.user, title='Leave approved').exists())
