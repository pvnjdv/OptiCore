from datetime import timedelta
from django.test import TestCase
from tempfile import TemporaryDirectory
from django.utils import timezone
from rest_framework.test import APIClient
from apps.authentication.models import User
from apps.employees.models import Employee
from apps.attendance.models import AttendanceRecord, AttendanceSettings
from .reporting import generate_report_bytes


class ReportTests(TestCase):
    def test_employee_and_attendance_csv(self):
        user = User.objects.create_user(email='person@example.com', password='password')
        employee = Employee.objects.create(user=user, employee_id='EMP001', position='Developer', hire_date=timezone.now().date(), salary=1000)
        now = timezone.now()
        AttendanceRecord.objects.create(employee=employee, date=now.date(), clock_in_time=now - timedelta(hours=8), clock_out_time=now)
        permissions = ['view_all_employees', 'view_attendance_data']
        employees = generate_report_bytes('employees', 'csv', user, permissions).getvalue().decode()
        attendance = generate_report_bytes('attendance', 'csv', user, permissions).getvalue().decode()
        self.assertIn('person@example.com', employees)
        self.assertIn('8.00', attendance)
        excel = generate_report_bytes('employees', 'excel', user, permissions).getvalue()
        self.assertTrue(excel.startswith(b'PK'))
        attendance_excel = generate_report_bytes('attendance', 'excel', user, permissions).getvalue()
        self.assertTrue(attendance_excel.startswith(b'PK'))
        admin = User.objects.create_user(email='hr@example.com', password='password', role='ADMIN_HR')
        client = APIClient()
        client.force_authenticate(user=admin)
        self.assertEqual(client.get('/api/v1/analytics/export/attendance/?file_format=csv').status_code, 200)
        self.assertTrue(client.get('/api/v1/analytics/export/attendance/?file_format=excel').content.startswith(b'PK'))

    def test_admin_can_create_and_run_schedule(self):
        user = User.objects.create_user(email='hr@example.com', password='password', role='ADMIN_HR')
        employee = User.objects.create_user(email='worker@example.com', password='password')
        Employee.objects.create(user=employee, employee_id='REPORT01', position='Engineer',
                                hire_date=timezone.localdate(), salary=1000)
        client = APIClient()
        client.force_authenticate(user=user)
        with TemporaryDirectory() as media_root, self.settings(MEDIA_ROOT=media_root):
            created = client.post('/api/v1/analytics/scheduled-reports/', {
                'name': 'Daily employees', 'report_type': 'employees', 'file_format': 'csv',
                'schedule_type': 'daily', 'time_of_day': '09:00:00', 'is_active': True,
            }, format='json')
            self.assertEqual(created.status_code, 201, created.data)
            response = client.post(f"/api/v1/analytics/scheduled-reports/{created.data['id']}/run_now/")
            self.assertEqual(response.status_code, 200, response.data)
            url = f"/api/v1/analytics/scheduled-reports/{created.data['id']}/download/"
            self.assertTrue(response.data['file'].endswith(url))
            downloaded = client.get(url)
            self.assertEqual(downloaded.status_code, 200)
            self.assertIn('attachment', downloaded['Content-Disposition'])
            self.assertIn(b'worker@example.com', b''.join(downloaded.streaming_content))

            client.force_authenticate(user=employee)
            self.assertEqual(client.get(url).status_code, 403)

    def test_attendance_thresholds_are_configurable(self):
        settings = AttendanceSettings.get_settings()
        settings.standard_work_hours = 6
        settings.overtime_threshold_hours = 6
        settings.save()
        user = User.objects.create_user(email='staff@example.com', password='password')
        employee = Employee.objects.create(user=user, employee_id='EMP01', position='Engineer', hire_date=timezone.localdate(), salary=1000)
        now = timezone.now()
        record = AttendanceRecord.objects.create(employee=employee, date=now.date(), clock_in_time=now - timedelta(hours=7), clock_out_time=now)
        self.assertTrue(record.is_overtime)
        self.assertEqual(record.overtime_hours, 1)
        self.assertEqual(record.status, 'PRESENT')

    def test_dashboard_reads_current_data_without_cache(self):
        admin = User.objects.create_user(email='admin@example.com', password='password', role='ADMIN_HR')
        client = APIClient()
        client.force_authenticate(user=admin)
        initial = client.get('/api/v1/analytics/dashboard/').data
        self.assertEqual(initial['employee_stats']['total_employees'], 0)
        self.assertEqual(len(initial['attendance_trends']), 30)
        self.assertEqual(initial['attendance_trends'][-1]['date'], timezone.localdate().isoformat())
        user = User.objects.create_user(email='new@example.com', password='password')
        Employee.objects.create(user=user, employee_id='EMP02', position='Engineer', hire_date=timezone.localdate(), salary=1000)
        self.assertEqual(client.get('/api/v1/analytics/dashboard/').data['employee_stats']['total_employees'], 1)

    def test_employee_can_clock_in_and_out_from_dashboard(self):
        user = User.objects.create_user(email='clock@example.com', password='password', role='EMPLOYEE')
        employee = Employee.objects.create(user=user, employee_id='CLOCK01', position='Engineer', hire_date=timezone.localdate(), salary=1000)
        client = APIClient()
        client.force_authenticate(user=user)
        self.assertEqual(client.post('/api/v1/clock-in/', {}, format='json').status_code, 200)
        self.assertTrue(client.get('/api/v1/current-status/').data['data']['is_clocked_in'])
        self.assertEqual(client.post('/api/v1/clock-out/', {}, format='json').status_code, 200)
        record = AttendanceRecord.objects.get(employee=employee, date=timezone.localdate())
        self.assertIsNotNone(record.clock_out_time)
        self.assertFalse(client.get('/api/v1/current-status/').data['data']['is_clocked_in'])
