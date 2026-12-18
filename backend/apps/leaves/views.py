from django.db import transaction
from apps.automations.engine import enqueue_event
from apps.automations.models import Workflow
from rest_framework import viewsets, permissions, status
from rest_framework.decorators import action
from rest_framework.response import Response
from rest_framework.exceptions import ValidationError
from django_filters.rest_framework import DjangoFilterBackend
from rest_framework.filters import SearchFilter, OrderingFilter
from .models import LeaveType, LeaveRequest, ResignationRequest
from .serializers import LeaveTypeSerializer, LeaveRequestSerializer, ResignationRequestSerializer
from apps.employees.models import Employee
from apps.notifications.models import Notification
from django.db.models import Sum
from django.utils import timezone

class LeaveTypeViewSet(viewsets.ModelViewSet):
    queryset = LeaveType.objects.all()
    serializer_class = LeaveTypeSerializer
    permission_classes = [permissions.IsAuthenticated]
    filter_backends = [DjangoFilterBackend, SearchFilter, OrderingFilter]
    search_fields = ['name', 'description']
    ordering_fields = ['name']
    ordering = ['name']

    def get_permissions(self):
        from core.permissions import IsHROrAdmin
        return [permissions.IsAuthenticated()] if self.action in ('list', 'retrieve') else [IsHROrAdmin()]

class LeaveRequestViewSet(viewsets.ModelViewSet):
    queryset = LeaveRequest.objects.all()
    serializer_class = LeaveRequestSerializer
    permission_classes = [permissions.IsAuthenticated]
    filter_backends = [DjangoFilterBackend, SearchFilter, OrderingFilter]
    filterset_fields = ['status', 'leave_type']
    search_fields = ['employee__user__first_name', 'employee__user__last_name']
    ordering_fields = ['start_date', 'end_date', 'created_at']
    ordering = ['-created_at']

    def get_queryset(self):
        user = self.request.user
        
        # HR Admins, Staff, and Superusers can see all leave requests
        if (user.is_staff or user.is_superuser or user.role == 'ADMIN_HR'):
            return LeaveRequest.objects.all()
        
        # Managers can only see leave requests from their direct subordinates
        if user.role == 'MANAGER':
            try:
                manager_employee = Employee.objects.get(user=user)
                # Get all subordinates under this manager
                subordinate_employees = manager_employee.subordinates.all()
                # Return leave requests only from subordinates
                return LeaveRequest.objects.filter(employee__in=subordinate_employees)
            except Employee.DoesNotExist:
                return LeaveRequest.objects.none()
        
        # Regular employees can only see their own leave requests
        try:
            employee = Employee.objects.get(user=user)
            return LeaveRequest.objects.filter(employee=employee)
        except Employee.DoesNotExist:
            return LeaveRequest.objects.none()

    @transaction.atomic
    def perform_create(self, serializer):
        # Automatically set the employee to current user
        try:
            employee = Employee.objects.get(user=self.request.user)
            leave = serializer.save(employee=employee)
            from apps.authentication.models import User
            recipients = set(User.objects.filter(role='ADMIN_HR', is_active=True).values_list('id', flat=True))
            if employee.manager_id:
                recipients.add(employee.manager.user_id)
            recipients.discard(self.request.user.id)
            Notification.objects.bulk_create([Notification(recipient_id=user_id, sender=self.request.user,
                title='Leave requested', message=f'{employee.user.get_full_name()} requested leave from {leave.start_date} to {leave.end_date}.', notification_type='LEAVE_REQUEST') for user_id in recipients])
            enqueue_event(Workflow.Kind.LEAVE, 'leave-requested', leave.pk)
        except Employee.DoesNotExist:
            raise ValidationError("Employee profile not found for current user")

    @action(detail=False, methods=['get'])
    def balance(self, request):
        """Get leave balance for current user"""
        try:
            employee = Employee.objects.get(user=request.user)
            
            # Calculate total used days this year
            used_days = LeaveRequest.objects.filter(
                employee=employee,
                status='APPROVED',
                start_date__year=timezone.now().year
            ).aggregate(total=Sum('days_requested'))['total'] or 0
            
            total_days = LeaveType.objects.filter(is_active=True).aggregate(total=Sum('days_allowed_per_year'))['total'] or 0
            remaining_days = total_days - used_days
            
            per_type = []
            for leave_type in LeaveType.objects.filter(is_active=True):
                requests = LeaveRequest.objects.filter(employee=employee, leave_type=leave_type, start_date__year=timezone.localdate().year)
                used = requests.filter(status='APPROVED').aggregate(total=Sum('days_requested'))['total'] or 0
                pending = requests.filter(status='PENDING').aggregate(total=Sum('days_requested'))['total'] or 0
                per_type.append({'id': leave_type.id, 'name': leave_type.name, 'allowance': leave_type.days_allowed_per_year,
                                 'used': used, 'pending': pending, 'remaining': leave_type.days_allowed_per_year - used})
            return Response({
                'total': total_days, 'used': used_days, 'remaining': remaining_days,
                'pending': sum(item['pending'] for item in per_type), 'types': per_type,
            })
        except Employee.DoesNotExist:
            return Response({
                'total': 0,
                'used': 0,
                'remaining': 0
            })

    @action(detail=True, methods=['post'])
    def approve(self, request, pk=None):
        """Approve a leave request"""
        try:
            leave_request = self.get_object()
            
            # Check if user has permission to approve (HR, Manager, Staff, or Superuser)
            if not (request.user.is_staff or request.user.is_superuser or 
                    request.user.role == 'ADMIN_HR' or request.user.role == 'MANAGER'):
                return Response(
                    {'error': 'You do not have permission to approve leave requests'},
                    status=status.HTTP_403_FORBIDDEN
                )
            
            # If user is a manager, ensure they can only approve requests from their subordinates
            if request.user.role == 'MANAGER':
                try:
                    manager_employee = Employee.objects.get(user=request.user)
                    if leave_request.employee.manager != manager_employee:
                        return Response(
                            {'error': 'You can only approve leave requests from your direct team members'},
                            status=status.HTTP_403_FORBIDDEN
                        )
                except Employee.DoesNotExist:
                    return Response(
                        {'error': 'Manager employee profile not found'},
                        status=status.HTTP_400_BAD_REQUEST
                    )
            
            # Check if already processed
            if leave_request.status != 'PENDING':
                return Response(
                    {'error': 'Leave request has already been processed'},
                    status=status.HTTP_400_BAD_REQUEST
                )
            
            # Get approver employee
            approver = Employee.objects.filter(user=request.user).first()
            
            # Approve the leave request
            leave_request.status = 'APPROVED'
            leave_request.approved_by = approver
            leave_request.processed_on = timezone.now()
            with transaction.atomic():
                leave_request.save()
                Notification.objects.create(recipient=leave_request.employee.user, sender=request.user,
                    title='Leave approved', message=f'Your leave request for {leave_request.start_date} to {leave_request.end_date} was approved.', notification_type='LEAVE_REQUEST')
                enqueue_event(Workflow.Kind.LEAVE, 'leave-approved', leave_request.pk)
            
            serializer = self.get_serializer(leave_request)
            return Response({
                'message': 'Leave request approved successfully',
                'data': serializer.data
            })
            
        except Exception as e:
            return Response(
                {'error': str(e)},
                status=status.HTTP_500_INTERNAL_SERVER_ERROR
            )

    @action(detail=True, methods=['post'])
    def reject(self, request, pk=None):
        """Reject a leave request"""
        try:
            leave_request = self.get_object()
            
            # Check if user has permission to reject (HR, Manager, Staff, or Superuser)
            if not (request.user.is_staff or request.user.is_superuser or 
                    request.user.role == 'ADMIN_HR' or request.user.role == 'MANAGER'):
                return Response(
                    {'error': 'You do not have permission to reject leave requests'},
                    status=status.HTTP_403_FORBIDDEN
                )
            
            # If user is a manager, ensure they can only reject requests from their subordinates
            if request.user.role == 'MANAGER':
                try:
                    manager_employee = Employee.objects.get(user=request.user)
                    if leave_request.employee.manager != manager_employee:
                        return Response(
                            {'error': 'You can only reject leave requests from your direct team members'},
                            status=status.HTTP_403_FORBIDDEN
                        )
                except Employee.DoesNotExist:
                    return Response(
                        {'error': 'Manager employee profile not found'},
                        status=status.HTTP_400_BAD_REQUEST
                    )
            
            # Check if already processed
            if leave_request.status != 'PENDING':
                return Response(
                    {'error': 'Leave request has already been processed'},
                    status=status.HTTP_400_BAD_REQUEST
                )
            
            # Get rejection reason from request data
            rejection_reason = request.data.get('rejection_reason', 'No reason provided')
            
            # Get approver employee
            approver = Employee.objects.filter(user=request.user).first()
            
            # Reject the leave request
            leave_request.status = 'REJECTED'
            leave_request.approved_by = approver
            leave_request.rejection_reason = rejection_reason
            leave_request.processed_on = timezone.now()
            leave_request.save()
            Notification.objects.create(recipient=leave_request.employee.user, sender=request.user,
                title='Leave rejected', message=f'Your leave request for {leave_request.start_date} to {leave_request.end_date} was rejected.', notification_type='LEAVE_REQUEST')
            
            serializer = self.get_serializer(leave_request)
            return Response({
                'message': 'Leave request rejected successfully',
                'data': serializer.data
            })
            
        except Exception as e:
            return Response(
                {'error': str(e)},
                status=status.HTTP_500_INTERNAL_SERVER_ERROR
            )

class ResignationRequestViewSet(viewsets.ModelViewSet):
    queryset = ResignationRequest.objects.all()
    serializer_class = ResignationRequestSerializer
    permission_classes = [permissions.IsAuthenticated]
    filter_backends = [DjangoFilterBackend, SearchFilter, OrderingFilter]
    filterset_fields = ['status']
    search_fields = ['employee__user__first_name', 'employee__user__last_name']
    ordering_fields = ['resignation_date', 'last_working_day', 'created_at']
    ordering = ['-created_at']

    def get_queryset(self):
        queryset = super().get_queryset()
        if self.request.user.role == 'EMPLOYEE':
            return queryset.filter(employee__user=self.request.user)
        return queryset

    def perform_create(self, serializer):
        employee = Employee.objects.filter(user=self.request.user).first()
        if not employee:
            raise ValidationError('Employee profile not found for current user')
        serializer.save(employee=employee)
