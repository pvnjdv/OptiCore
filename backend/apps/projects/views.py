from rest_framework import viewsets, permissions, status
from rest_framework.response import Response
from django_filters.rest_framework import DjangoFilterBackend
from rest_framework.filters import SearchFilter, OrderingFilter
from .models import Project, Task, TaskActivity, TaskAttachment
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
        return [permissions.IsAuthenticated()] if self.action in ('list', 'retrieve', 'update_status', 'activity', 'attachments', 'download_attachment') else [IsManagerOrAbove()]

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
        old_status = task.status
        task.status = new_status
        task.save(update_fields=['status', 'updated_at'])
        if old_status != new_status:
            TaskActivity.objects.create(task=task, author=request.user, kind='STATUS', message=f'{old_status} → {new_status}')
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

    @action(detail=True, methods=['get', 'post'])
    def activity(self, request, pk=None):
        task = self.get_object()
        if request.method == 'POST':
            message = request.data.get('message', '')
            if not isinstance(message, str) or not message.strip() or len(message) > 2000:
                raise ValidationError({'message': 'Enter a comment of up to 2000 characters.'})
            TaskActivity.objects.create(task=task, author=request.user, kind='COMMENT', message=message.strip())
            recipients = {task.assigned_to.user_id, task.project.manager.user_id}
            recipients.update(User.objects.filter(role='ADMIN_HR', is_active=True).values_list('id', flat=True))
            recipients.discard(request.user.id)
            Notification.objects.bulk_create([Notification(recipient_id=pk, sender=request.user,
                title='Task comment', message=f'New comment on {task.title}.', notification_type='TASK_ASSIGNED') for pk in recipients])
        return Response([{'id': item.id, 'author': item.author.get_full_name() if item.author else 'Former user',
                          'kind': item.kind, 'message': item.message, 'created_at': item.created_at}
                         for item in task.activity.select_related('author')])

    @action(detail=True, methods=['get', 'post'])
    def attachments(self, request, pk=None):
        from pathlib import Path
        task = self.get_object()
        if request.method == 'POST':
            upload = request.FILES.get('file')
            if not upload or upload.size > 10 * 1024 * 1024:
                raise ValidationError({'file': 'Select a file of at most 10 MB.'})
            TaskAttachment.objects.create(task=task, file=upload, filename=Path(upload.name).name[:255], uploaded_by=request.user)
        return Response([{'id': item.id, 'filename': item.filename, 'created_at': item.created_at,
                          'uploaded_by': item.uploaded_by.get_full_name() if item.uploaded_by else 'Former user'}
                         for item in task.attachments.select_related('uploaded_by').order_by('-created_at')])

    @action(detail=True, methods=['get'], url_path=r'attachments/(?P<attachment_id>[^/.]+)/download')
    def download_attachment(self, request, pk=None, attachment_id=None):
        from django.http import FileResponse, Http404
        task = self.get_object()
        item = task.attachments.filter(pk=attachment_id).first()
        if not item:
            raise Http404
        try:
            return FileResponse(item.file.open('rb'), as_attachment=True, filename=item.filename)
        except FileNotFoundError:
            raise Http404
