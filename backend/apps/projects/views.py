from rest_framework import viewsets, permissions, status
from rest_framework.response import Response
from django_filters.rest_framework import DjangoFilterBackend
from rest_framework.filters import SearchFilter, OrderingFilter
from .models import Project, Task
from .serializers import ProjectSerializer, TaskSerializer
from core.permissions import IsManagerOrAbove
from rest_framework.decorators import action
from apps.notifications.models import Notification
from apps.employees.models import Employee
from .models import ProjectMember
from rest_framework.exceptions import PermissionDenied, ValidationError
from apps.authentication.models import User

class ProjectViewSet(viewsets.ModelViewSet):
    queryset = Project.objects.all()
    serializer_class = ProjectSerializer
    permission_classes = [permissions.IsAuthenticated]
    filter_backends = [DjangoFilterBackend, SearchFilter, OrderingFilter]
    filterset_fields = ['status']
    search_fields = ['name', 'description']
    ordering_fields = ['name', 'start_date', 'end_date']
    ordering = ['-start_date']

    def get_permissions(self):
        return [permissions.IsAuthenticated()] if self.action in ('list', 'retrieve') else [IsManagerOrAbove()]

    def get_queryset(self):
        queryset = super().get_queryset()
        if self.request.user.role == 'EMPLOYEE':
            return queryset.filter(members__user=self.request.user).distinct()
        if self.request.user.role == 'MANAGER':
            return queryset.filter(manager__user=self.request.user)
        return queryset

    def perform_create(self, serializer):
        manager = serializer.validated_data.get('manager')
        if self.request.user.role == 'MANAGER' and (not manager or manager.user_id != self.request.user.id):
            raise PermissionDenied('Managers may only create projects they manage.')
        serializer.save()

    def perform_update(self, serializer):
        manager = serializer.validated_data.get('manager', serializer.instance.manager)
        if self.request.user.role == 'MANAGER' and manager.user_id != self.request.user.id:
            raise PermissionDenied('Managers cannot transfer projects.')
        serializer.save()

class TaskViewSet(viewsets.ModelViewSet):
    queryset = Task.objects.all()
    serializer_class = TaskSerializer
    permission_classes = [permissions.IsAuthenticated]
    filter_backends = [DjangoFilterBackend, SearchFilter, OrderingFilter]
    filterset_fields = ['status', 'priority', 'project']
    search_fields = ['title', 'description']
    ordering_fields = ['title', 'due_date', 'priority']
    ordering = ['-due_date']

    def get_permissions(self):
        return [permissions.IsAuthenticated()] if self.action in ('list', 'retrieve', 'update_status') else [IsManagerOrAbove()]

    def get_queryset(self):
        queryset = super().get_queryset()
        if self.request.user.role == 'EMPLOYEE':
            return queryset.filter(assigned_to__user=self.request.user)
        if self.request.user.role == 'MANAGER':
            return queryset.filter(project__manager__user=self.request.user, assigned_to__manager__user=self.request.user)
        return queryset

    def perform_create(self, serializer):
        if self.request.user.role == 'MANAGER':
            project = serializer.validated_data['project']
            assignee = serializer.validated_data['assigned_to']
            creator = Employee.objects.filter(user=self.request.user).first()
            if not creator or project.manager_id != creator.id or assignee.manager_id != creator.id or assignee.status != 'ACTIVE':
                raise PermissionDenied('Assign tasks only to active direct reports on your projects.')
            task = serializer.save(created_by=creator)
        else:
            if 'created_by' not in serializer.validated_data:
                raise ValidationError({'created_by': 'A task creator is required.'})
            task = serializer.save()
        ProjectMember.objects.get_or_create(project=task.project, employee=task.assigned_to)
        Notification.objects.create(recipient=task.assigned_to.user, sender=self.request.user,
            title='Task assigned', message=f'You have been assigned: {task.title}', notification_type='TASK_ASSIGNED')
        for admin in User.objects.filter(role='ADMIN_HR', is_active=True).exclude(id=self.request.user.id):
            Notification.objects.create(recipient=admin, sender=self.request.user,
                title='Task assigned', message=f'{task.title} assigned to {task.assigned_to.user.get_full_name()}.', notification_type='TASK_ASSIGNED')

    def perform_update(self, serializer):
        if self.request.user.role == 'MANAGER':
            creator = Employee.objects.filter(user=self.request.user).first()
            project = serializer.validated_data.get('project', serializer.instance.project)
            assignee = serializer.validated_data.get('assigned_to', serializer.instance.assigned_to)
            if not creator or project.manager_id != creator.id or assignee.manager_id != creator.id or assignee.status != 'ACTIVE':
                raise PermissionDenied('Assign tasks only to active direct reports on your projects.')
            task = serializer.save(created_by=serializer.instance.created_by)
        else:
            task = serializer.save()
        ProjectMember.objects.get_or_create(project=task.project, employee=task.assigned_to)

    @action(detail=True, methods=['post'])
    def update_status(self, request, pk=None):
        task = self.get_object()
        new_status = request.data.get('status')
        if new_status not in ('TODO', 'IN_PROGRESS', 'REVIEW', 'COMPLETED'):
            return Response({'detail': 'Invalid task status.'}, status=status.HTTP_400_BAD_REQUEST)
        task.status = new_status
        task.save(update_fields=['status', 'updated_at'])
        if task.assigned_to.user_id != request.user.id:
            Notification.objects.create(recipient=task.assigned_to.user, sender=request.user,
                title='Task status updated', message=f'{task.title}: {task.get_status_display()}', notification_type='TASK_ASSIGNED')
        if task.project.manager.user_id != request.user.id:
            Notification.objects.create(recipient=task.project.manager.user, sender=request.user,
                title='Task status updated', message=f'{task.title}: {task.get_status_display()}', notification_type='TASK_ASSIGNED')
        for admin in User.objects.filter(role='ADMIN_HR', is_active=True).exclude(id=request.user.id).exclude(id=task.project.manager.user_id):
            Notification.objects.create(recipient=admin, sender=request.user,
                title='Task status updated', message=f'{task.title}: {task.get_status_display()}', notification_type='TASK_ASSIGNED')
        return Response(self.get_serializer(task).data)
