from django.urls import path, include
from rest_framework.routers import DefaultRouter
from .views import AuthViewSet, UserViewSet
from rest_framework_simplejwt.serializers import TokenRefreshSerializer
from rest_framework_simplejwt.views import TokenRefreshView
from rest_framework_simplejwt.tokens import RefreshToken
from .token_auth import AdminJWTAuthentication
from .branding import WebsiteSettingsView


class AdminTokenRefreshSerializer(TokenRefreshSerializer):
    def validate(self, attrs):
        AdminJWTAuthentication().get_user(RefreshToken(attrs['refresh']))
        return super().validate(attrs)


class AdminTokenRefreshView(TokenRefreshView):
    serializer_class = AdminTokenRefreshSerializer
from .dashboard_views import (
    DashboardSummaryAPIView,
    AttendanceTrendAPIView,
    DepartmentDistributionAPIView,
    RecentActivitiesAPIView,
    EmployeeDashboardAPIView,
    ManagerDashboardAPIView,
)

router = DefaultRouter()
router.register(r'auth', AuthViewSet, basename='auth')
router.register(r'users', UserViewSet)

urlpatterns = [
    path('website-settings/', WebsiteSettingsView.as_view(), name='website-settings'),
    path('auth/token/refresh/', AdminTokenRefreshView.as_view(), name='token-refresh'),
    path('', include(router.urls)),
    path('dashboard/summary/', DashboardSummaryAPIView.as_view(), name='dashboard-summary'),
    path('dashboard/employee/', EmployeeDashboardAPIView.as_view(), name='employee-dashboard'),
    path('dashboard/manager/', ManagerDashboardAPIView.as_view(), name='manager-dashboard'),
    path('dashboard/attendance-trend/', AttendanceTrendAPIView.as_view(), name='attendance-trend'),
    path('dashboard/department-distribution/', DepartmentDistributionAPIView.as_view(), name='department-distribution'),
    path('dashboard/recent-activities/', RecentActivitiesAPIView.as_view(), name='recent-activities'),
]
