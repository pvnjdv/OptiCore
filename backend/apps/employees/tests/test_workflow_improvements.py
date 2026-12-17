from datetime import datetime, time, timedelta

from django.test import TestCase
from django.utils import timezone
from rest_framework.test import APIClient

from apps.attendance.models import AttendanceRecord
from apps.authentication.models import User
from apps.employees.models import Employee
from apps.leaves.models import LeaveRequest, LeaveType
from apps.projects.models import Project, Task


class WorkflowImprovementsTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        def person(email, role, number, manager=None):
            user = User.objects.create_user(email=email, password='ExamplePass123!', role=role, is_approved=True, approval_status='APPROVED')
            return Employee.objects.create(user=user, employee_id=number, manager=manager, position=role, hire_date=timezone.localdate(), salary=1000)
        self.manager = person('manager@example.test', 'MANAGER', 'M1')
        self.worker = person('worker@example.test', 'EMPLOYEE', 'E1', self.manager)
        self.other = person('other@example.test', 'EMPLOYEE', 'E2')
        self.admin = User.objects.create_user(email='admin@example.test', password='ExamplePass123!', role='ADMIN_HR', is_approved=True, approval_status='APPROVED')

    def test_correction_only_manager_can_review_and_updates_record(self):
        day = timezone.localdate() - timedelta(days=1)
        start = timezone.make_aware(datetime.combine(day, time(9)))
        end = start + timedelta(hours=8)
        self.client.force_authenticate(self.worker.user)
        response = self.client.post('/api/v1/attendance-corrections/', {'date': str(day), 'proposed_clock_in': start.isoformat(), 'proposed_clock_out': end.isoformat(), 'reason': 'Forgot to clock in'}, format='json')
        self.assertEqual(response.status_code, 201, response.data)
        url = f"/api/v1/attendance-corrections/{response.data['id']}/review/"
        self.assertEqual(self.client.post(url, {'decision': 'APPROVED'}).status_code, 403)
        self.client.force_authenticate(self.other.user)
        self.assertEqual(self.client.post(url, {'decision': 'APPROVED'}).status_code, 404)
        self.client.force_authenticate(self.manager.user)
        self.assertEqual(self.client.post(url, {'decision': 'APPROVED'}).status_code, 200)
        self.assertEqual(self.client.post(url, {'decision': 'APPROVED'}).status_code, 400)
        record = AttendanceRecord.objects.get(employee=self.worker, date=day)
        self.assertEqual(record.total_hours, 8)

    def test_task_comments_respect_team_scope_and_status_history(self):
        project = Project.objects.create(name='Project', manager=self.manager, start_date=timezone.localdate())
        task = Task.objects.create(title='Task', project=project, assigned_to=self.worker, created_by=self.manager)
        url = f'/api/v1/tasks/{task.id}/activity/'
        self.client.force_authenticate(self.worker.user)
        self.assertEqual(self.client.post(url, {'message': 'Working on it'}, format='json').status_code, 200)
        self.assertEqual(self.client.post(f'/api/v1/tasks/{task.id}/update_status/', {'status': 'IN_PROGRESS'}).status_code, 200)
        self.client.force_authenticate(self.other.user)
        self.assertEqual(self.client.get(url).status_code, 404)
        self.client.force_authenticate(self.manager.user)
        result = self.client.get(url)
        self.assertEqual([item['kind'] for item in result.data], ['COMMENT', 'STATUS'])

    def test_leave_balance_per_type_and_holiday_permissions(self):
        leave_type = LeaveType.objects.create(name='Annual', days_allowed_per_year=20)
        day = timezone.localdate()
        for state in ('APPROVED', 'PENDING'):
            LeaveRequest.objects.create(employee=self.worker, leave_type=leave_type, start_date=day, end_date=day, days_requested=1, reason='Test', status=state)
        self.client.force_authenticate(self.worker.user)
        data = self.client.get('/api/v1/leaves/leave-requests/balance/').data
        self.assertEqual((data['types'][0]['used'], data['types'][0]['pending'], data['types'][0]['remaining']), (1, 1, 19))
        self.assertEqual(self.client.post('/api/v1/holidays/holidays/', {'name': 'Holiday', 'date': str(day)}).status_code, 403)
        self.client.force_authenticate(self.admin)
        self.assertEqual(self.client.post('/api/v1/holidays/holidays/', {'name': 'Holiday', 'date': str(day)}).status_code, 201)

    def test_admin_resets_password_but_employee_cannot(self):
        self.client.force_authenticate(self.worker.user)
        url = f'/api/v1/employees/{self.worker.id}/reset_password/'
        self.assertEqual(self.client.post(url, {'temporary_password': 'AnotherPass123!'}).status_code, 403)
        self.client.force_authenticate(self.admin)
        self.assertEqual(self.client.post(url, {'temporary_password': 'AnotherPass123!'}).status_code, 200)
        self.worker.user.refresh_from_db()
        self.assertTrue(self.worker.user.must_change_password)
        self.assertTrue(self.worker.user.check_password('AnotherPass123!'))

    def test_onboarding_is_scoped_and_only_admin_can_update(self):
        url = f'/api/v1/employees/{self.worker.id}/onboarding/'
        self.client.force_authenticate(self.admin)
        result = self.client.post(url, {'initialize': True}, format='json')
        self.assertEqual(result.status_code, 200)
        self.assertEqual(len(result.data), 4)
        item_id = result.data[0]['id']
        self.client.force_authenticate(self.manager.user)
        self.assertEqual(self.client.get(url).status_code, 200)
        self.assertEqual(self.client.post(url, {'id': item_id, 'completed': True}, format='json').status_code, 403)
        self.client.force_authenticate(self.other.user)
        self.assertEqual(self.client.get(url).status_code, 404)
        self.client.force_authenticate(self.admin)
        result = self.client.post(url, {'id': item_id, 'completed': True}, format='json')
        self.assertTrue(result.data[0]['completed'])

    def test_new_reports_are_admin_only_and_escape_formulas(self):
        project = Project.objects.create(name='Project', manager=self.manager, start_date=timezone.localdate())
        Task.objects.create(title='=1+1', project=project, assigned_to=self.worker, created_by=self.manager)
        self.client.force_authenticate(self.worker.user)
        self.assertEqual(self.client.post('/api/v1/analytics/custom-report/', {'report_type': 'tasks', 'file_format': 'csv'}, format='json').status_code, 403)
        self.client.force_authenticate(self.admin)
        result = self.client.post('/api/v1/analytics/custom-report/', {'report_type': 'tasks', 'file_format': 'csv'}, format='json')
        self.assertEqual(result.status_code, 200)
        self.assertIn("'=1+1", result.content.decode())
        for kind in ('leaves', 'performance'):
            self.assertEqual(self.client.post('/api/v1/analytics/custom-report/', {'report_type': kind, 'file_format': 'excel'}, format='json').status_code, 200)

    def test_task_attachment_download_is_scoped(self):
        from tempfile import TemporaryDirectory
        from unittest.mock import patch
        from django.core.files.uploadedfile import SimpleUploadedFile
        from apps.projects.models import TaskAttachment
        project = Project.objects.create(name='Project', manager=self.manager, start_date=timezone.localdate())
        task = Task.objects.create(title='Task', project=project, assigned_to=self.worker, created_by=self.manager)
        storage = TaskAttachment._meta.get_field('file').storage
        with TemporaryDirectory() as directory, patch.object(storage, 'location', directory), patch.object(storage, 'base_location', directory):
            self.client.force_authenticate(self.worker.user)
            result = self.client.post(f'/api/v1/tasks/{task.id}/attachments/', {'file': SimpleUploadedFile('note.txt', b'demo')}, format='multipart')
            self.assertEqual(result.status_code, 200, result.data)
            url = f"/api/v1/tasks/{task.id}/attachments/{result.data[0]['id']}/download/"
            self.client.force_authenticate(self.other.user)
            self.assertEqual(self.client.get(url).status_code, 404)
            self.client.force_authenticate(self.manager.user)
            response = self.client.get(url)
            self.assertEqual(response.status_code, 200)
            self.assertEqual(b''.join(response.streaming_content), b'demo')

    def test_employee_documents_require_authorized_download(self):
        from tempfile import TemporaryDirectory
        from unittest.mock import patch
        from django.core.files.uploadedfile import SimpleUploadedFile
        from apps.employees.models import EmployeeDocument
        storage = EmployeeDocument._meta.get_field('document_file').storage
        with TemporaryDirectory() as directory, patch.object(storage, 'location', directory), patch.object(storage, 'base_location', directory):
            self.client.force_authenticate(self.admin)
            result = self.client.post('/api/v1/employee-documents/', {'employee': self.worker.id, 'document_type': 'ID', 'title': 'ID', 'document_file': SimpleUploadedFile('id.txt', b'private')}, format='multipart')
            self.assertEqual(result.status_code, 201, result.data)
            doc = EmployeeDocument.objects.get(employee=self.worker)
            url = f'/api/v1/employee-documents/{doc.pk}/download/'
            self.client.force_authenticate(self.other.user)
            self.assertEqual(self.client.get(url).status_code, 404)
            self.client.force_authenticate(self.worker.user)
            response = self.client.get(url)
            self.assertEqual(response.status_code, 200)
            self.assertEqual(b''.join(response.streaming_content), b'private')
            self.assertIsNone(self.client.get(f'/api/v1/employee-documents/{doc.pk}/').data['document_url'])

    def test_revoke_sessions_invalidates_access_and_refresh(self):
        login = self.client.post('/api/v1/auth/login/', {'email': self.worker.user.email, 'password': 'ExamplePass123!'}, format='json')
        self.assertEqual(login.status_code, 200)
        access, refresh = login.data['access'], login.data['refresh']
        self.client.credentials(HTTP_AUTHORIZATION='Bearer ' + access)
        self.assertEqual(self.client.post('/api/v1/auth/revoke_sessions/').status_code, 200)
        self.assertEqual(self.client.get('/api/v1/auth/me/').status_code, 401)
        self.client.credentials()
        self.assertEqual(self.client.post('/api/v1/auth/token/refresh/', {'refresh': refresh}).status_code, 401)
        self.assertEqual(self.client.post('/api/v1/auth/login/', {'email': self.worker.user.email, 'password': 'ExamplePass123!'}).status_code, 200)
