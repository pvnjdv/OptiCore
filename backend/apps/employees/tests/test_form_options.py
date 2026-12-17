from django.test import TestCase
from rest_framework.test import APIClient

from apps.authentication.models import User
from apps.employees.models import FormOption


class FormOptionTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.admin = User.objects.create_user(email='admin@example.test', password='Password123!', role='ADMIN_HR', is_approved=True, approval_status='APPROVED')
        self.employee = User.objects.create_user(email='employee@example.test', password='Password123!', role='EMPLOYEE', is_approved=True, approval_status='APPROVED')

    def test_admin_manages_options_and_employee_sees_only_active(self):
        self.client.force_authenticate(self.admin)
        created = self.client.post('/api/v1/form-options/', {'category': 'position', 'name': ' Engineer '}, format='json')
        self.assertEqual(created.status_code, 201, created.data)
        pk = created.data['id']
        self.assertEqual(created.data['name'], 'Engineer')
        self.assertEqual(self.client.post('/api/v1/form-options/', {'category': 'position', 'name': 'engineer'}, format='json').status_code, 400)
        self.assertEqual(self.client.patch(f'/api/v1/form-options/{pk}/', {'is_active': False}, format='json').status_code, 200)
        self.client.force_authenticate(self.employee)
        self.assertEqual(self.client.get('/api/v1/form-options/?include_inactive=true').data['count'], 0)
        self.assertEqual(self.client.patch(f'/api/v1/form-options/{pk}/', {'is_active': True}, format='json').status_code, 403)
        self.client.force_authenticate(self.admin)
        self.assertEqual(self.client.get('/api/v1/form-options/?include_inactive=true').data['count'], 1)
        self.assertEqual(self.client.patch(f'/api/v1/form-options/{pk}/', {'name': 'Senior Engineer', 'is_active': True}, format='json').status_code, 200)
        self.assertEqual(FormOption.objects.get(pk=pk).name, 'Senior Engineer')
        self.assertEqual(self.client.patch(f'/api/v1/form-options/{pk}/', {'category': 'city'}, format='json').status_code, 400)
        self.client.force_authenticate(self.employee)
        self.assertEqual(self.client.get('/api/v1/form-options/?category=position').data['count'], 1)
        self.assertEqual(self.client.get('/api/v1/form-options/?category=city').data['count'], 0)
