"""Limit existing and newly issued API tokens to the configured admin."""
from django.conf import settings
from django.utils.crypto import constant_time_compare, salted_hmac
from rest_framework.exceptions import AuthenticationFailed
from rest_framework_simplejwt.authentication import JWTAuthentication


def credential_fingerprint():
    if not settings.ADMIN_EMAIL or not settings.ADMIN_PASSWORD:
        return ''
    return salted_hmac('admin-session', settings.ADMIN_EMAIL + '\0' + settings.ADMIN_PASSWORD).hexdigest()


class AdminJWTAuthentication(JWTAuthentication):
    def get_user(self, validated_token):
        user = super().get_user(validated_token)
        fingerprint = credential_fingerprint()
        if (not fingerprint or user.email.lower() != settings.ADMIN_EMAIL
                or user.role != 'ADMIN_HR'
                or not constant_time_compare(validated_token.get('admin_credentials', ''), fingerprint)):
            raise AuthenticationFailed('Admin session is no longer valid.')
        return user
