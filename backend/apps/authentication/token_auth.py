"""Limit existing and newly issued API tokens to the configured admin."""
from django.conf import settings
from django.utils.crypto import constant_time_compare, salted_hmac
from rest_framework.exceptions import AuthenticationFailed, PermissionDenied
from rest_framework_simplejwt.authentication import JWTAuthentication


def credential_fingerprint():
    if not settings.ADMIN_EMAIL or not settings.ADMIN_PASSWORD:
        return ''
    return salted_hmac('admin-session', settings.ADMIN_EMAIL + '\0' + settings.ADMIN_PASSWORD).hexdigest()


class AdminJWTAuthentication(JWTAuthentication):
    def authenticate(self, request):
        result = super().authenticate(request)
        if result and result[0].must_change_password and request.path not in (
            '/api/v1/auth/me/', '/api/v1/auth/change_password/', '/api/v1/auth/logout/'
        ):
            raise PermissionDenied('Change your temporary password before continuing.')
        return result

    def get_user(self, validated_token):
        user = super().get_user(validated_token)
        if not user.can_login:
            raise AuthenticationFailed('Account is inactive.')
        if validated_token.get('session_version', 0) != user.session_version:
            raise AuthenticationFailed('Session has been revoked.')
        if user.email.lower() == settings.ADMIN_EMAIL:
            fingerprint = credential_fingerprint()
            if not fingerprint or user.role != 'ADMIN_HR' or not constant_time_compare(validated_token.get('admin_credentials', ''), fingerprint):
                raise AuthenticationFailed('Admin session is no longer valid.')
        elif not constant_time_compare(validated_token.get('password_fingerprint', ''), password_fingerprint(user)):
            raise AuthenticationFailed('Session is no longer valid.')
        return user


def password_fingerprint(user):
    return salted_hmac('user-password-session', user.password).hexdigest()


def issue_tokens(user):
    from rest_framework_simplejwt.tokens import RefreshToken
    refresh = RefreshToken.for_user(user)
    refresh['session_version'] = user.session_version
    if user.email.lower() == settings.ADMIN_EMAIL:
        refresh['admin_credentials'] = credential_fingerprint()
    else:
        refresh['password_fingerprint'] = password_fingerprint(user)
    return {'refresh': str(refresh), 'access': str(refresh.access_token)}
