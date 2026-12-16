from django.test import TestCase, override_settings
from rest_framework.test import APIClient

from apps.authentication.models import User
from apps.employees.models import Employee


@override_settings(ADMIN_EMAIL='admin@example.com', ADMIN_PASSWORD='admin-password')
class EmployeeCreationTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        response = self.client.post('/api/v1/auth/login/', {'email': 'admin@example.com', 'password': 'admin-password'})
        self.client.credentials(HTTP_AUTHORIZATION='Bearer ' + response.data['access'])
        self.payload = {
            'user_data': {'email': 'employee@example.com', 'first_name': 'Jane', 'last_name': 'Doe', 'password': 'secure-password', 'role': 'EMPLOYEE'},
            'employee_id': 'EMP001', 'position': 'Developer', 'salary': '50000', 'hire_date': '2026-12-16', 'address': 'Bengaluru',
        }

    def test_create_employee_using_email_only(self):
        response = self.client.post('/api/v1/employees/', self.payload, format='json')
        self.assertEqual(response.status_code, 201, response.data)
        employee = Employee.objects.get(employee_id='EMP001')
        self.assertEqual(employee.user.email, 'employee@example.com')
        self.assertEqual(employee.address, 'Bengaluru')
        self.assertTrue(employee.user.check_password('secure-password'))
        self.assertNotIn('username', [field.name for field in User._meta.fields])

    def test_duplicate_email_is_rejected_without_creating_employee(self):
        User.objects.create_user(email='employee@example.com', password='password')
        response = self.client.post('/api/v1/employees/', self.payload, format='json')
        self.assertEqual(response.status_code, 400)
        self.assertFalse(Employee.objects.filter(employee_id='EMP001').exists())
