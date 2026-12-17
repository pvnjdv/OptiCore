from rest_framework import viewsets, status, permissions
from rest_framework.decorators import action
from rest_framework.response import Response
from rest_framework_simplejwt.tokens import RefreshToken
from django.contrib.auth import logout
from django.views.decorators.csrf import csrf_exempt
from django.utils.decorators import method_decorator
from django.conf import settings
from django.utils.crypto import constant_time_compare
from .models import User
from .token_auth import issue_tokens
from core.permissions import IsHROrAdmin
from .serializers import (
    UserSerializer,
    PasswordChangeSerializer
)

@method_decorator(csrf_exempt, name='dispatch')
class AuthViewSet(viewsets.GenericViewSet):
    """Authentication viewset"""
    
    @action(detail=False, methods=['post'], permission_classes=[permissions.AllowAny])
    def register(self, request):
        return Response({'detail': 'Registration is disabled.'}, status=status.HTTP_403_FORBIDDEN)
    
    @action(detail=False, methods=['post'], permission_classes=[permissions.AllowAny])
    def login(self, request):
        """User login"""
        email = request.data.get('email', '')
        password = request.data.get('password', '')
        if not isinstance(email, str) or not isinstance(password, str) or not email.strip() or not password:
            return Response({'detail': 'Invalid credentials.'}, status=status.HTTP_401_UNAUTHORIZED)
        email = email.strip().lower()
        if settings.ADMIN_EMAIL and email == settings.ADMIN_EMAIL:
            if not settings.ADMIN_PASSWORD or not constant_time_compare(password, settings.ADMIN_PASSWORD):
                return Response({'detail': 'Invalid credentials.'}, status=status.HTTP_401_UNAUTHORIZED)
            user, created = User.objects.get_or_create(email=settings.ADMIN_EMAIL, defaults={
                'first_name': 'Admin', 'role': 'ADMIN_HR', 'is_approved': True, 'approval_status': 'APPROVED'})
            if created:
                user.set_unusable_password()
                user.save(update_fields=['password'])
            if user.role != 'ADMIN_HR' or not user.can_login:
                return Response({'detail': 'Configured admin account is not active and approved.'}, status=status.HTTP_403_FORBIDDEN)
        else:
            user = User.objects.filter(email__iexact=email).first()
            if not user or not user.can_login or not user.check_password(password):
                return Response({'detail': 'Invalid credentials.'}, status=status.HTTP_401_UNAUTHORIZED)
        return Response({'user': UserSerializer(user).data, **issue_tokens(user)})
    
    @action(detail=False, methods=['post'])
    def logout(self, request):
        """User logout"""
        try:
            refresh_token = request.data.get('refresh')
            token = RefreshToken(refresh_token)
            token.blacklist()
            logout(request)
            return Response({'message': 'Successfully logged out'})
        except Exception:
            return Response({'error': 'Invalid token'}, status=status.HTTP_400_BAD_REQUEST)
    
    @action(detail=False, methods=['get'])
    def me(self, request):
        """Get current user profile"""
        serializer = UserSerializer(request.user)
        return Response(serializer.data)

    @action(detail=False, methods=['post'])
    def revoke_sessions(self, request):
        from django.db.models import F
        User.objects.filter(pk=request.user.pk).update(session_version=F('session_version') + 1)
        return Response({'detail': 'All sessions have been signed out.'})
    
    @action(detail=False, methods=['put'])
    def update_profile(self, request):
        """Update user profile"""
        serializer = UserSerializer(request.user, data=request.data, partial=True)
        if serializer.is_valid():
            serializer.save()
            return Response(serializer.data)
        return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)
    
    @action(detail=False, methods=['post'])
    def change_password(self, request):
        """Change user password"""
        serializer = PasswordChangeSerializer(data=request.data, context={'request': request})
        if serializer.is_valid():
            user = request.user
            if user.email.lower() == settings.ADMIN_EMAIL:
                return Response({'detail': 'The admin password is configured in the environment.'}, status=status.HTTP_403_FORBIDDEN)
            user.set_password(serializer.validated_data['new_password'])
            user.must_change_password = False
            user.save(update_fields=['password', 'must_change_password'])
            return Response({'user': UserSerializer(user).data, **issue_tokens(user)})
        return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)


class UserViewSet(viewsets.ModelViewSet):
    """User management viewset (HR/Admin only)"""
    queryset = User.objects.all()
    serializer_class = UserSerializer
    permission_classes = [IsHROrAdmin]
