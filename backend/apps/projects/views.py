from rest_framework import viewsets, permissions, status
from rest_framework.response import Response
from django_filters.rest_framework import DjangoFilterBackend
from rest_framework.filters import SearchFilter, OrderingFilter
from .models import Project, Task
from .serializers import ProjectSerializer, TaskSerializer
from core.permissions import IsManagerOrAbove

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
        return queryset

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
        return [permissions.IsAuthenticated()] if self.action in ('list', 'retrieve') else [IsManagerOrAbove()]

    def get_queryset(self):
        queryset = super().get_queryset()
        if self.request.user.role == 'EMPLOYEE':
            return queryset.filter(assigned_to__user=self.request.user)
        return queryset
