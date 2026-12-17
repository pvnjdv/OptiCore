from django.urls import path, include
from rest_framework.routers import DefaultRouter
from .views import EmployeeViewSet, DepartmentViewSet, EmployeeDocumentViewSet, FormOptionViewSet

router = DefaultRouter()
router.register(r'employees', EmployeeViewSet)
router.register(r'departments', DepartmentViewSet)
router.register(r'employee-documents', EmployeeDocumentViewSet)
router.register(r'form-options', FormOptionViewSet)

urlpatterns = [
    path('', include(router.urls)),
]
