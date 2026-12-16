from datetime import timedelta
from django.test import TestCase
from tempfile import TemporaryDirectory
from django.utils import timezone
from rest_framework.test import APIClient
from apps.authentication.models import User
from apps.employees.models import Employee
from apps.attendance.models import AttendanceRecord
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

    def test_admin_can_create_and_run_schedule(self):
        user = User.objects.create_user(email='hr@example.com', password='password', role='ADMIN_HR')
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
            self.assertTrue(response.data['file'])
