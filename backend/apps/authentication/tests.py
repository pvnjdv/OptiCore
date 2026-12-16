from django.test import TestCase, override_settings
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import RefreshToken
from django.core.files.uploadedfile import SimpleUploadedFile
from io import BytesIO
from PIL import Image
from tempfile import TemporaryDirectory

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

    def test_branding_is_admin_only_and_persists_with_logo(self):
        url = '/api/v1/website-settings/'
        self.assertEqual(self.client.get(url).status_code, 401)
        user = User.objects.create_user(username='employee', email='employee@example.com', password='password')
        self.client.force_authenticate(user)
        self.assertEqual(self.client.patch(url, {'name': 'Forbidden'}).status_code, 403)
        self.client.force_authenticate(None)
        login = self.client.post('/api/v1/auth/login/', {'email': 'admin@example.com', 'password': 'test-password'})
        self.client.credentials(HTTP_AUTHORIZATION='Bearer ' + login.data['access'])
        self.assertEqual(self.client.get(url).data['name'], 'HRMS')
        image = BytesIO()
        Image.new('RGB', (2, 2)).save(image, format='PNG')
        with TemporaryDirectory() as media_root, self.settings(MEDIA_ROOT=media_root):
            logo = SimpleUploadedFile('logo.png', image.getvalue(), content_type='image/png')
            result = self.client.patch(url, {'name': 'OptiCore', 'logo': logo}, format='multipart')
            self.assertEqual(result.status_code, 200)
            self.assertTrue(result.data['logo'])
            self.assertEqual(self.client.get(url).data['name'], 'OptiCore')
            result = self.client.patch(url, {'logo': ''}, format='multipart')
            self.assertEqual(result.status_code, 200)
            self.assertIsNone(result.data['logo'])
