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
        user = User.objects.create_user(email='employee@example.com', password='password')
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
        user = User.objects.create_user(email='employee@example.com', password='password')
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
            self.assertIn('/branding/thumbnails/', result.data['logo_display'])
            from pathlib import Path
            from .models import WebsiteSettings
            original = WebsiteSettings.objects.get(pk=1).logo
            self.assertTrue(original.storage.exists(original.name))
            thumbnails = list(Path(media_root, 'branding', 'thumbnails').glob('*.webp'))
            self.assertEqual(len(thumbnails), 1)
            with Image.open(thumbnails[0]) as thumb:
                self.assertLessEqual(max(thumb.size), 128)
            self.assertEqual(self.client.get(url).data['name'], 'OptiCore')
            result = self.client.patch(url, {'logo': ''}, format='multipart')
            self.assertEqual(result.status_code, 200)
            self.assertIsNone(result.data['logo'])

    def test_theme_settings_validate_and_are_visible_to_all_roles(self):
        login = self.client.post('/api/v1/auth/login/', {'email': 'admin@example.com', 'password': 'test-password'})
        self.client.credentials(HTTP_AUTHORIZATION='Bearer ' + login.data['access'])
        url = '/api/v1/website-settings/'
        response = self.client.patch(url, {'primary_color': '#234567', 'background_color': '#f1f2f3',
                                           'surface_color': '#ffffff', 'text_color': '#101010',
                                           'font_family': 'arial', 'button_style': 'pill'}, format='json')
        self.assertEqual(response.status_code, 200, response.data)
        self.assertEqual(response.data['font_family'], 'arial')
        self.assertEqual(self.client.patch(url, {'primary_color': 'red'}, format='json').status_code, 400)
        self.assertEqual(self.client.patch(url, {'surface_color': '#111111'}, format='json').status_code, 400)
        self.assertEqual(self.client.patch(url, {'font_family': 'untrusted font'}, format='json').status_code, 400)
        self.client.credentials()
        employee = User.objects.create_user(email='staff@example.com', password='password', role='EMPLOYEE')
        self.client.force_authenticate(employee)
        self.assertEqual(self.client.get(url).data['primary_color'], '#234567')
        self.assertEqual(self.client.patch(url, {'button_style': 'square'}, format='json').status_code, 403)
