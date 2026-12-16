from django.test import TestCase, override_settings
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import RefreshToken

from .models import User


@override_settings(ADMIN_EMAIL='admin@example.com', ADMIN_PASSWORD='test-password')
class AdminLoginTests(TestCase):
    def setUp(self):
        self.client = APIClient()

    def test_admin_login_and_token_refresh(self):
        response = self.client.post('/api/v1/auth/login/', {'email': 'admin@example.com', 'password': 'test-password'})
        self.assertEqual(response.status_code, 200)
        self.client.credentials(HTTP_AUTHORIZATION='Bearer ' + response.data['access'])
        self.assertEqual(self.client.get('/api/v1/auth/me/').status_code, 200)
        self.client.credentials()
        self.assertEqual(self.client.post('/api/v1/auth/token/refresh/', {'refresh': response.data['refresh']}).status_code, 200)

    def test_other_logins_registration_and_old_tokens_are_rejected(self):
        user = User.objects.create_user(username='employee', email='employee@example.com', password='password')
        self.assertEqual(self.client.post('/api/v1/auth/login/', {'email': user.email, 'password': 'password'}).status_code, 401)
        self.assertEqual(self.client.post('/api/v1/auth/register/', {}).status_code, 403)
        self.client.credentials(HTTP_AUTHORIZATION='Bearer ' + str(RefreshToken.for_user(user).access_token))
        self.assertEqual(self.client.get('/api/v1/auth/me/').status_code, 401)

    @override_settings(ADMIN_EMAIL='', ADMIN_PASSWORD='')
    def test_missing_configuration_cannot_authenticate(self):
        self.assertEqual(self.client.post('/api/v1/auth/login/', {'email': '', 'password': ''}).status_code, 401)
