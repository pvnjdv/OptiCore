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
            'position': 'Developer', 'salary': '50000', 'hire_date': '2026-12-16', 'address': 'Bengaluru',
        }

    def test_create_employee_using_email_only(self):
        response = self.client.post('/api/v1/employees/', self.payload, format='json')
        self.assertEqual(response.status_code, 201, response.data)
        employee = Employee.objects.get(employee_id='EMP001')
        self.assertEqual(employee.user.email, 'employee@example.com')
        self.assertEqual(employee.address, 'Bengaluru')
        self.assertTrue(employee.user.check_password('secure-password'))
        self.assertNotIn('username', [field.name for field in User._meta.fields])

    def test_employee_id_preview_and_creation_follow_the_existing_series(self):
        legacy = User.objects.create_user(email='legacy@example.com', password='password')
        Employee.objects.create(user=legacy, employee_id='emp099', status='TERMINATED',
                                position='Developer', salary='50000', hire_date='2026-12-16')
        preview = self.client.get('/api/v1/employees/next-id/')
        self.assertEqual(preview.data['employee_id'], 'EMP100')

        # Both forms saw EMP100 before either save. The backend gives each a different ID.
        self.payload['employee_id'] = 'EMP100'
        first = self.client.post('/api/v1/employees/', self.payload, format='json')
        self.payload['user_data']['email'] = 'another@example.com'
        second = self.client.post('/api/v1/employees/', self.payload, format='json')
        self.assertEqual(first.status_code, 201, first.data)
        self.assertEqual(second.status_code, 201, second.data)
        self.assertEqual(first.data['employee_id'], 'EMP100')
        self.assertEqual(second.data['employee_id'], 'EMP101')
        self.assertEqual(self.client.get('/api/v1/employees/next-id/').data['employee_id'], 'EMP102')

    def test_manager_cannot_preview_or_create_employee_ids(self):
        manager = User.objects.create_user(email='manager@example.com', password='password', role='MANAGER')
        client = APIClient()
        client.force_authenticate(manager)
        self.assertEqual(client.get('/api/v1/employees/next-id/').status_code, 403)
        self.assertEqual(client.post('/api/v1/employees/', self.payload, format='json').status_code, 403)

    def test_duplicate_email_is_rejected_without_creating_employee(self):
        User.objects.create_user(email='employee@example.com', password='password')
        response = self.client.post('/api/v1/employees/', self.payload, format='json')
        self.assertEqual(response.status_code, 400)
        self.assertFalse(Employee.objects.filter(employee_id='EMP001').exists())

    def test_employee_must_change_temporary_password(self):
        self.assertEqual(self.client.post('/api/v1/employees/', self.payload, format='json').status_code, 201)
        self.client.credentials()
        login = self.client.post('/api/v1/auth/login/', {'email': 'employee@example.com', 'password': 'secure-password'}, format='json')
        self.assertEqual(login.status_code, 200)
        self.assertTrue(login.data['user']['must_change_password'])
        old_access = login.data['access']
        old_refresh = login.data['refresh']
        self.client.credentials(HTTP_AUTHORIZATION='Bearer ' + old_access)
        self.assertEqual(self.client.get('/api/v1/tasks/').status_code, 403)
        changed = self.client.post('/api/v1/auth/change_password/', {
            'old_password': 'secure-password', 'new_password': 'NewStrongPassword!42', 'new_password_confirm': 'NewStrongPassword!42',
        }, format='json')
        self.assertEqual(changed.status_code, 200, changed.data)
        self.assertFalse(changed.data['user']['must_change_password'])
        self.assertEqual(self.client.get('/api/v1/auth/me/').status_code, 401)
        self.client.credentials()
        self.assertEqual(self.client.post('/api/v1/auth/token/refresh/', {'refresh': old_refresh}).status_code, 401)
        self.assertEqual(self.client.post('/api/v1/auth/login/', {'email': 'employee@example.com', 'password': 'secure-password'}).status_code, 401)
        login = self.client.post('/api/v1/auth/login/', {'email': 'employee@example.com', 'password': 'NewStrongPassword!42'})
        self.assertEqual(login.status_code, 200)
        self.client.credentials(HTTP_AUTHORIZATION='Bearer ' + login.data['access'])
        self.assertEqual(self.client.get('/api/v1/users/').status_code, 403)
        self.assertEqual(self.client.get('/api/v1/analytics/dashboard/').status_code, 403)
        self.assertEqual(self.client.post('/api/v1/payroll/payroll-runs/', {'year': 2026, 'month': 12}).status_code, 403)
        self.assertEqual(self.client.post('/api/v1/employees/nlp_search/', {'query': 'all employees'}).status_code, 403)

    def test_admin_can_create_department_with_name_and_description(self):
        response = self.client.post('/api/v1/departments/', {'name': 'Engineering', 'description': 'Product development'}, format='json')
        self.assertEqual(response.status_code, 201, response.data)
        self.assertEqual(response.data['name'], 'Engineering')
        self.assertIsNone(response.data['head'])

    def test_terminating_employee_disables_their_account(self):
        created = self.client.post('/api/v1/employees/', self.payload, format='json')
        self.assertEqual(created.status_code, 201)
        employee = Employee.objects.get(employee_id='EMP001')
        response = self.client.post(f'/api/v1/employees/{employee.id}/terminate/', {'termination_date': '2026-12-17'}, format='json')
        self.assertEqual(response.status_code, 200)
        employee.user.refresh_from_db()
        self.assertFalse(employee.user.is_active)
        self.client.credentials()
        self.assertEqual(self.client.post('/api/v1/auth/login/', {'email': employee.user.email, 'password': 'secure-password'}).status_code, 401)
