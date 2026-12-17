from django.test import TestCase, override_settings
from rest_framework.test import APIClient

from apps.authentication.models import User
from apps.payroll.models import PayrollRun


class DemoPayrollTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.client.force_authenticate(User.objects.create_user(
            email='admin@example.com', password='password', role='ADMIN_HR',
            is_approved=True, approval_status='APPROVED',
        ))

    @override_settings(USE_STUB=False)
    def test_live_database_cannot_create_or_process_payroll(self):
        run = PayrollRun.objects.create(year=2026, month=1)
        self.assertEqual(self.client.post('/api/v1/payroll/payroll-runs/', {'year': 2026, 'month': 2}).status_code, 403)
        self.assertEqual(self.client.post(f'/api/v1/payroll/payroll-runs/{run.pk}/run/').status_code, 403)
        self.assertEqual(self.client.post('/api/v1/payroll/payslips/1/mark_paid/').status_code, 403)
        run.refresh_from_db()
        self.assertFalse(run.processed)

    @override_settings(USE_STUB=True)
    def test_demo_database_can_create_and_process_payroll(self):
        response = self.client.post('/api/v1/payroll/payroll-runs/', {'year': 2026, 'month': 2})
        self.assertEqual(response.status_code, 201, response.data)
        response = self.client.post(f"/api/v1/payroll/payroll-runs/{response.data['id']}/run/")
        self.assertEqual(response.status_code, 200, response.data)
