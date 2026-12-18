from rest_framework import viewsets, permissions, status
from rest_framework.decorators import action
from rest_framework.response import Response
from django_filters.rest_framework import DjangoFilterBackend
from rest_framework.filters import SearchFilter, OrderingFilter
from rest_framework.parsers import MultiPartParser, FormParser
from .models import ACTIVE_EMPLOYMENT, Employee, Department, EmployeeDocument, OnboardingItem, FormOption
from .employee_ids import next_employee_id
from .serializers import (
    EmployeeSerializer, 
    EmployeeCreateSerializer,
    EmployeeProfileSerializer,
    DepartmentSerializer,
    EmployeeUpdateSerializer,
    EmployeeDocumentSerializer,
    EmployeeDocumentCreateSerializer,
    FormOptionSerializer,
)
from .nlp_search import parse_nl_query, build_search_filters
from django.db.models import Q
from django.db import transaction
from datetime import date
from core.permissions import IsHROrAdmin, IsManagerOrAbove, IsOwnerOrHR


class FormOptionViewSet(viewsets.ModelViewSet):
    serializer_class = FormOptionSerializer
    queryset = FormOption.objects.all()
    http_method_names = ['get', 'post', 'patch', 'head', 'options']
    filterset_fields = ['category']
    filter_backends = [DjangoFilterBackend]

    def get_permissions(self):
        return [permissions.IsAuthenticated()] if self.action in ('list', 'retrieve') else [IsHROrAdmin()]

    def get_queryset(self):
        qs = super().get_queryset()
        user = self.request.user
        if (user.role == 'ADMIN_HR' or user.is_superuser) and (self.action not in ('list', 'retrieve') or self.request.query_params.get('include_inactive') == 'true'):
            return qs
        return qs.filter(is_active=True)


class DepartmentViewSet(viewsets.ModelViewSet):
    """Department management viewset"""
    queryset = Department.objects.filter(is_active=True)
    serializer_class = DepartmentSerializer
    permission_classes = [permissions.IsAuthenticated]
    filter_backends = [DjangoFilterBackend, SearchFilter, OrderingFilter]
    search_fields = ['name', 'description']
    ordering_fields = ['name', 'created_at']
    ordering = ['name']
    
    def get_permissions(self):
        """HR/Admin can create/update/delete departments"""
        if self.action in ['create', 'update', 'partial_update', 'destroy']:
            permission_classes = [IsHROrAdmin]
        else:
            permission_classes = [permissions.IsAuthenticated]
        return [permission() for permission in permission_classes]


class EmployeeViewSet(viewsets.ModelViewSet):
    """Employee management viewset"""
    queryset = Employee.objects.select_related('user', 'department', 'manager').all()
    serializer_class = EmployeeSerializer
    permission_classes = [permissions.IsAuthenticated]
    filter_backends = [DjangoFilterBackend, SearchFilter, OrderingFilter]
    filterset_fields = ['department', 'status', 'position']
    search_fields = ['user__first_name', 'user__last_name', 'user__email', 'employee_id', 'position']
    ordering_fields = ['employee_id', 'user__first_name', 'hire_date']
    ordering = ['employee_id']

    def get_queryset(self):
        queryset = super().get_queryset()
        if self.request.user.role == 'EMPLOYEE':
            return queryset.filter(user=self.request.user)
        if self.request.user.role == 'MANAGER':
            return queryset.filter(Q(manager__user=self.request.user) | Q(user=self.request.user))
        return queryset
    
    def get_permissions(self):
        """Set permissions based on action"""
        if self.action in ['create', 'next_id', 'destroy', 'terminate', 'reset_password']:
            permission_classes = [IsHROrAdmin]
        elif self.action in ['update', 'partial_update']:
            permission_classes = [IsHROrAdmin]
        elif self.action in ['list', 'nlp_search', 'subordinates']:
            # HR and Managers can view all employees
            permission_classes = [IsManagerOrAbove]
        else:
            permission_classes = [permissions.IsAuthenticated]
        return [permission() for permission in permission_classes]
    
    def get_serializer_class(self):
        """Return appropriate serializer based on action"""
        if self.action == 'create':
            return EmployeeCreateSerializer
        elif self.action == 'update_profile':
            return EmployeeProfileSerializer
        elif self.action in ['update', 'partial_update']:
            return EmployeeUpdateSerializer
        return EmployeeSerializer
    
    @action(detail=False, methods=['get'], url_path='next-id')
    def next_id(self, request):
        response = Response({'employee_id': next_employee_id()})
        response['Cache-Control'] = 'no-store'
        return response

    @action(detail=False, methods=['get'])
    def my_profile(self, request):
        """Get current user's employee profile"""
        try:
            employee = request.user.employee
            serializer = self.get_serializer(employee)
            return Response(serializer.data)
        except Employee.DoesNotExist:
            return Response({'error': 'Employee profile not found'}, status=status.HTTP_404_NOT_FOUND)

    @action(detail=True, methods=['post'])
    def reset_password(self, request, pk=None):
        from django.conf import settings
        from django.contrib.auth.password_validation import validate_password
        from django.core.exceptions import ValidationError as DjangoValidationError
        employee = self.get_object()
        if employee.user.email.lower() == settings.ADMIN_EMAIL.lower():
            return Response({'detail': 'The configured admin password is managed in the environment.'}, status=status.HTTP_400_BAD_REQUEST)
        password = request.data.get('temporary_password')
        if not isinstance(password, str) or not password:
            return Response({'detail': 'A temporary password is required.'}, status=status.HTTP_400_BAD_REQUEST)
        try:
            validate_password(password, employee.user)
        except DjangoValidationError as exc:
            return Response({'detail': ' '.join(exc.messages)}, status=status.HTTP_400_BAD_REQUEST)
        employee.user.set_password(password)
        employee.user.must_change_password = True
        employee.user.save(update_fields=['password', 'must_change_password'])
        return Response({'detail': 'Temporary password set. The employee must change it at login.'})

    @action(detail=True, methods=['get', 'post'])
    def onboarding(self, request, pk=None):
        employee = self.get_object()
        if request.method == 'POST':
            if not (request.user.role == 'ADMIN_HR' or request.user.is_superuser):
                from rest_framework.exceptions import PermissionDenied
                raise PermissionDenied('Only HR can update onboarding.')
            if request.data.get('initialize') is True:
                for title in ('Confirm employee details', 'Collect required documents', 'Confirm access and first login', 'Arrange manager onboarding'):
                    OnboardingItem.objects.get_or_create(employee=employee, title=title)
            else:
                item = employee.onboarding_items.filter(pk=request.data.get('id')).first()
                completed = request.data.get('completed')
                if not item or not isinstance(completed, bool):
                    return Response({'detail': 'A checklist item and completion state are required.'}, status=status.HTTP_400_BAD_REQUEST)
                item.completed = completed
                item.updated_by = request.user
                item.save()
        return Response([{'id': item.id, 'title': item.title, 'completed': item.completed,
                          'updated_at': item.updated_at, 'updated_by': item.updated_by.get_full_name() if item.updated_by else None}
                         for item in employee.onboarding_items.select_related('updated_by')])
    
    @action(detail=False, methods=['put', 'patch'])
    def update_profile(self, request):
        """Update current user's employee profile"""
        try:
            employee = request.user.employee
            serializer = self.get_serializer(employee, data=request.data, partial=True)
            if serializer.is_valid():
                serializer.save()
                return Response(serializer.data)
            return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)
        except Employee.DoesNotExist:
            return Response({'error': 'Employee profile not found'}, status=status.HTTP_404_NOT_FOUND)
    
    @action(detail=True, methods=['post'], permission_classes=[IsHROrAdmin])
    @transaction.atomic
    def terminate(self, request, pk=None):
        """Terminate an employee"""
        employee = self.get_object()
        termination_date = request.data.get('termination_date')
        reason = request.data.get('reason', '')
        
        if not termination_date:
            return Response({'error': 'Termination date is required'}, status=status.HTTP_400_BAD_REQUEST)
        
        employee.status = 'TERMINATED'
        employee.termination_date = termination_date
        employee.save()
        employee.user.is_active = False
        employee.user.save(update_fields=['is_active'])
        
        # Create notification
        from apps.notifications.models import Notification
        Notification.objects.create(
            recipient=employee.user,
            title='Employment Terminated',
            message=f'Your employment has been terminated. Reason: {reason}',
            notification_type='WARNING'
        )
        
        return Response({'message': 'Employee terminated successfully'})
    
    @action(detail=False, methods=['get'], permission_classes=[IsManagerOrAbove])
    def subordinates(self, request):
        """Get employees under current manager"""
        if not hasattr(request.user, 'employee'):
            return Response({'error': 'User is not an employee'}, status=status.HTTP_400_BAD_REQUEST)
        
        subordinates = Employee.objects.filter(
            ACTIVE_EMPLOYMENT, manager=request.user.employee,
        ).select_related('user', 'department')
        
        serializer = self.get_serializer(subordinates, many=True)
        return Response(serializer.data)

    @action(detail=False, methods=['post'], permission_classes=[IsManagerOrAbove])
    def nlp_search(self, request):
        """Natural language search endpoint for employees.

        Expects JSON: { "query": "Python developers with ML experience" }
        """
        query_text = request.data.get('query') or request.query_params.get('q')
        if not query_text:
            return Response({'error': 'query is required'}, status=status.HTTP_400_BAD_REQUEST)

        parsed = parse_nl_query(query_text)
        filters = build_search_filters(parsed)

        qs = Employee.objects.select_related('user', 'department').prefetch_related('projects').filter(status='ACTIVE')
        if request.user.role == 'MANAGER':
            qs = qs.filter(manager__user=request.user)

        # Role filter
        if filters.get('role_keyword'):
            rk = filters['role_keyword']
            qs = qs.filter(position__icontains=rk)

        # Experience filter (years of service)
        min_exp = filters.get('min_experience')
        results = []
        today = date.today()

        # Skills and project matching: simple text search across position and project name/description
        skill_keywords = [s.lower() for s in filters.get('skills', [])]
        project_keywords = [p.lower() for p in filters.get('projects', [])]

        if skill_keywords:
            skill_q = Q()
            for sk in skill_keywords:
                skill_q |= Q(position__icontains=sk) | Q(user__first_name__icontains=sk) | Q(user__last_name__icontains=sk) | Q(projects__name__icontains=sk) | Q(projects__description__icontains=sk)
            qs = qs.filter(skill_q)

        if project_keywords:
            proj_q = Q()
            for pk in project_keywords:
                proj_q |= Q(projects__name__icontains=pk) | Q(projects__description__icontains=pk)
            qs = qs.filter(proj_q)

        qs = qs.distinct()

        # Compute score for ranking
        for emp in qs:
            years = 0
            if emp.hire_date:
                years = today.year - emp.hire_date.year
                if (today.month, today.day) < (emp.hire_date.month, emp.hire_date.day):
                    years -= 1

            # experience match score
            exp_score = 0
            if min_exp:
                if years >= min_exp:
                    exp_score = min(10, (years - min_exp) + 5)

            # skill/project matches
            matched_skills = []
            matched_projects = []
            emp_pos = (emp.position or '').lower()
            for sk in skill_keywords:
                if sk in emp_pos:
                    matched_skills.append(sk)
            for proj in emp.projects.all():
                pname = (proj.name or '').lower()
                pdesc = (proj.description or '').lower()
                for sk in skill_keywords:
                    if sk in pname or sk in pdesc:
                        if sk not in matched_skills:
                            matched_skills.append(sk)
                for pk in project_keywords:
                    if pk in pname or pk in pdesc:
                        matched_projects.append(proj.name)

            skill_score = len(matched_skills) * 10
            project_score = len(set(matched_projects)) * 5

            total_score = skill_score + project_score + exp_score

            results.append({
                'id': emp.id,
                'employee_id': emp.employee_id,
                'name': emp.user.get_full_name(),
                'position': emp.position,
                'department': emp.department.name if emp.department else None,
                'years_of_service': years,
                'matched_skills': matched_skills,
                'matched_projects': list(set(matched_projects)),
                'score': total_score,
            })

        # sort by score desc
        results = sorted(results, key=lambda r: r['score'], reverse=True)

        return Response({'parsed': parsed, 'results': results})


class EmployeeDocumentViewSet(viewsets.ModelViewSet):
    """Employee document management viewset"""
    queryset = EmployeeDocument.objects.select_related('employee', 'employee__user', 'uploaded_by').all()
    serializer_class = EmployeeDocumentSerializer
    permission_classes = [permissions.IsAuthenticated]
    parser_classes = [MultiPartParser, FormParser]
    filter_backends = [DjangoFilterBackend, SearchFilter, OrderingFilter]
    filterset_fields = ['employee', 'document_type']
    search_fields = ['title', 'description', 'employee__user__first_name', 'employee__user__last_name']
    ordering_fields = ['created_at', 'title', 'document_type']
    ordering = ['-created_at']

    def get_serializer_class(self):
        if self.action in ['create', 'update', 'partial_update']:
            return EmployeeDocumentCreateSerializer
        return EmployeeDocumentSerializer

    def get_queryset(self):
        user = self.request.user
        base_queryset = super().get_queryset()

        if user.role == 'ADMIN_HR':
            return base_queryset
        if user.role == 'MANAGER':
            return base_queryset.filter(Q(employee__manager__user=user) | Q(employee__user=user))

        if hasattr(user, 'employee'):
            return base_queryset.filter(employee=user.employee)

        return base_queryset.none()

    def get_permissions(self):
        if self.action in ['create', 'update', 'partial_update', 'destroy']:
            permission_classes = [IsHROrAdmin]
        else:
            permission_classes = [permissions.IsAuthenticated]
        return [permission() for permission in permission_classes]

    def perform_create(self, serializer):
        serializer.save(uploaded_by=self.request.user)

    @action(detail=True, methods=['get'])
    def download(self, request, pk=None):
        from django.http import FileResponse, Http404
        document = self.get_object()
        if not document.document_file:
            raise Http404
        try:
            return FileResponse(document.document_file.open('rb'), as_attachment=True, filename=document.document_file.name.rsplit('/', 1)[-1])
        except FileNotFoundError:
            raise Http404
