from rest_framework import viewsets, permissions, status
from rest_framework.decorators import action
from rest_framework.response import Response
from django_filters.rest_framework import DjangoFilterBackend
from rest_framework.filters import SearchFilter, OrderingFilter
from django.utils import timezone
from django.db.models import Q, Sum, Count, Avg
from datetime import datetime, date, timedelta
from decimal import Decimal
from apps.employees.models import ACTIVE_EMPLOYMENT, Employee
from .models import AttendanceRecord, AttendanceSettings
from .summary import daily_attendance
from .serializers import (
    AttendanceRecordSerializer, ClockInSerializer, ClockOutSerializer,
    AttendanceHistorySerializer, AttendanceStatsSerializer, AttendanceSettingsSerializer
)


class AttendanceRecordViewSet(viewsets.ModelViewSet):
    """ViewSet for attendance records with clock-in/clock-out functionality"""
    
    queryset = AttendanceRecord.objects.select_related('employee__user', 'employee__department').all()
    serializer_class = AttendanceRecordSerializer
    permission_classes = [permissions.IsAuthenticated]
    filter_backends = [DjangoFilterBackend, SearchFilter, OrderingFilter]
    filterset_fields = ['date', 'employee', 'status', 'is_overtime']
    search_fields = ['employee__user__first_name', 'employee__user__last_name', 'employee__employee_id']
    ordering_fields = ['date', 'clock_in_time', 'clock_out_time', 'total_hours']
    ordering = ['-date', '-clock_in_time']

    def get_permissions(self):
        if self.action in ('create', 'update', 'partial_update', 'destroy'):
            from core.permissions import IsHROrAdmin
            return [IsHROrAdmin()]
        return [permissions.IsAuthenticated()]
    
    def get_queryset(self):
        """Filter queryset based on user permissions"""
        user = self.request.user
        queryset = super().get_queryset()
        
        # If user is an employee, only show their own records
        if user.role == 'EMPLOYEE':
            queryset = queryset.filter(employee__user=user)
        elif user.role == 'MANAGER':
            queryset = queryset.filter(Q(employee__manager__user=user) | Q(employee__user=user))
        
        return queryset
    
    @action(detail=False, methods=['post'])
    def clock_in(self, request):
        """Clock in endpoint"""
        # Get current user's employee
        if not hasattr(request.user, 'employee'):
            return Response({
                'success': False,
                'message': 'User does not have an employee profile'
            }, status=status.HTTP_400_BAD_REQUEST)
        
        # Add employee ID to request data
        data = request.data.copy()
        data['employee'] = request.user.employee.id
        
        serializer = ClockInSerializer(data=data, context={'request': request})
        if serializer.is_valid():
            try:
                attendance = serializer.save()
                response_serializer = AttendanceRecordSerializer(attendance)
                return Response({
                    'success': True,
                    'message': 'Successfully clocked in',
                    'data': response_serializer.data
                }, status=status.HTTP_200_OK)
            except ValueError as e:
                return Response({
                    'success': False,
                    'message': str(e)
                }, status=status.HTTP_400_BAD_REQUEST)
        
        return Response({
            'success': False,
            'errors': serializer.errors
        }, status=status.HTTP_400_BAD_REQUEST)
    
    @action(detail=False, methods=['post'])
    def clock_out(self, request):
        """Clock out endpoint"""
        # Get current user's employee
        if not hasattr(request.user, 'employee'):
            return Response({
                'success': False,
                'message': 'User does not have an employee profile'
            }, status=status.HTTP_400_BAD_REQUEST)
        
        # Add employee ID to request data
        data = request.data.copy()
        data['employee'] = request.user.employee.id
        
        serializer = ClockOutSerializer(data=data, context={'request': request})
        if serializer.is_valid():
            try:
                attendance = serializer.save()
                response_serializer = AttendanceRecordSerializer(attendance)
                return Response({
                    'success': True,
                    'message': 'Successfully clocked out',
                    'data': response_serializer.data
                }, status=status.HTTP_200_OK)
            except ValueError as e:
                return Response({
                    'success': False,
                    'message': str(e)
                }, status=status.HTTP_400_BAD_REQUEST)
        
        return Response({
            'success': False,
            'errors': serializer.errors
        }, status=status.HTTP_400_BAD_REQUEST)
    
    @action(detail=False, methods=['get'])
    def current_status(self, request):
        """Get current attendance status for employee"""
        # Get employee_id from query params or use current user's employee
        employee_id = request.query_params.get('employee_id')
        
        # If no employee_id provided, try to get from current user
        if not employee_id:
            if hasattr(request.user, 'employee'):
                employee_id = request.user.employee.id
            else:
                return Response({
                    'success': False,
                    'message': 'User does not have an employee profile'
                }, status=status.HTTP_400_BAD_REQUEST)
        
        try:
            today = timezone.localdate()
            attendance = self.get_queryset().get(
                employee_id=employee_id,
                date=today
            )
            serializer = AttendanceRecordSerializer(attendance)
            return Response({
                'success': True,
                'data': serializer.data
            })
        except AttendanceRecord.DoesNotExist:
            return Response({
                'success': True,
                'data': {
                    'is_clocked_in': False,
                    'message': 'No attendance record for today'
                }
            })
    
    @action(detail=False, methods=['get'])
    def history(self, request):
        """Get attendance history with filtering"""
        employee_id = request.query_params.get('employee_id')
        start_date = request.query_params.get('start_date')
        end_date = request.query_params.get('end_date')
        
        queryset = self.get_queryset()
        
        # If no employee_id provided, use current user's employee
        if not employee_id:
            if hasattr(request.user, 'employee'):
                employee_id = request.user.employee.id
            else:
                return Response({
                    'success': False,
                    'message': 'User does not have an employee profile'
                }, status=status.HTTP_400_BAD_REQUEST)
        
        queryset = queryset.filter(employee_id=employee_id)
        
        if start_date:
            queryset = queryset.filter(date__gte=start_date)
        
        if end_date:
            queryset = queryset.filter(date__lte=end_date)
        
        # Apply pagination
        page = self.paginate_queryset(queryset)
        if page is not None:
            serializer = AttendanceHistorySerializer(page, many=True)
            return self.get_paginated_response(serializer.data)
        
        serializer = AttendanceHistorySerializer(queryset, many=True)
        return Response({
            'success': True,
            'data': serializer.data
        })
    
    @action(detail=False, methods=['get'])
    def stats(self, request):
        """Get attendance statistics"""
        employee_id = request.query_params.get('employee_id')
        start_date = request.query_params.get('start_date')
        end_date = request.query_params.get('end_date')
        
        # If no employee_id provided, use current user's employee
        if not employee_id:
            if hasattr(request.user, 'employee'):
                employee_id = request.user.employee.id
            else:
                return Response({
                    'success': False,
                    'message': 'User does not have an employee profile'
                }, status=status.HTTP_400_BAD_REQUEST)
        
        # Default to current month if no dates provided
        if not start_date or not end_date:
            today = timezone.localdate()
            start_date = date(today.year, today.month, 1)
            if today.month == 12:
                end_date = date(today.year + 1, 1, 1) - timedelta(days=1)
            else:
                end_date = date(today.year, today.month + 1, 1) - timedelta(days=1)
        
        queryset = self.get_queryset().filter(date__range=[start_date, end_date])
        queryset = queryset.filter(employee_id=employee_id)
        
        # Calculate statistics
        stats = queryset.aggregate(
            total_days=Count('id'),
            present_days=Count('id', filter=Q(status__in=['PRESENT', 'LATE', 'OVERTIME'])),
            absent_days=Count('id', filter=Q(status='ABSENT')),
            late_days=Count('id', filter=Q(status='LATE')),
            total_hours=Sum('total_hours') or Decimal('0'),
            overtime_hours=Sum('overtime_hours') or Decimal('0'),
        )
        
        # Calculate derived statistics
        stats['average_hours'] = (
            (stats['total_hours'] or Decimal('0')) / stats['total_days'] 
            if stats['total_days'] > 0 else Decimal('0')
        )
        stats['attendance_percentage'] = (
            (stats['present_days'] / stats['total_days'] * 100) 
            if stats['total_days'] > 0 else Decimal('0')
        )
        
        serializer = AttendanceStatsSerializer(stats)
        return Response({
            'success': True,
            'data': serializer.data
        })
    
    @action(detail=False, methods=['get'])
    def today_summary(self, request):
        """Get today's attendance summary"""
        today = timezone.localdate()
        staff = Employee.objects.filter(ACTIVE_EMPLOYMENT)
        if request.user.role == 'MANAGER':
            staff = staff.filter(manager__user=request.user)
        elif request.user.role == 'EMPLOYEE':
            staff = staff.filter(user=request.user)
        counts = daily_attendance(staff, today)
        today_records = self.get_queryset().filter(date=today, employee__in=staff)
        clocked_in = today_records.filter(
            clock_in_time__isnull=False,
            clock_out_time__isnull=True
        ).count()
        
        # Recent clock-ins (last 10)
        recent_clockins = today_records.filter(
            clock_in_time__isnull=False
        ).select_related('employee__user').order_by('-clock_in_time')[:10]
        
        clockin_serializer = AttendanceHistorySerializer(recent_clockins, many=True)
        
        return Response({
            'success': True,
            'data': {
                'date': today,
                'total_employees': counts['total'],
                'present_count': counts['present'],
                'currently_clocked_in': clocked_in,
                'absent_count': counts['absent'],
                'partial_count': counts['partial'],
                'on_leave_count': counts['on_leave'],
                'unrecorded_count': counts['unrecorded'],
                'recent_clock_ins': clockin_serializer.data
            }
        })


class AttendanceSettingsViewSet(viewsets.ModelViewSet):
    """ViewSet for attendance settings"""
    
    queryset = AttendanceSettings.objects.all()
    serializer_class = AttendanceSettingsSerializer
    permission_classes = [permissions.IsAuthenticated]
    
    def get_permissions(self):
        """Only HR admin can modify settings"""
        if self.action in ['create', 'update', 'partial_update', 'destroy']:
            from core.permissions import IsHROrAdmin
            self.permission_classes = [IsHROrAdmin]
        return super().get_permissions()
    
    @action(detail=False, methods=['get'])
    def current(self, request):
        """Get current attendance settings"""
        settings = AttendanceSettings.get_settings()
        serializer = AttendanceSettingsSerializer(settings)
        return Response({
            'success': True,
            'data': serializer.data
        })


# Backward compatibility
class AttendanceViewSet(AttendanceRecordViewSet):
    """Backward compatibility alias"""
    pass


from django.db import transaction
from rest_framework.exceptions import PermissionDenied, ValidationError
from apps.notifications.models import Notification
from apps.authentication.models import User
from .models import AttendanceCorrection
from .serializers import AttendanceCorrectionSerializer


class AttendanceCorrectionViewSet(viewsets.ModelViewSet):
    serializer_class = AttendanceCorrectionSerializer
    permission_classes = [permissions.IsAuthenticated]
    http_method_names = ['get', 'post', 'head', 'options']

    def get_queryset(self):
        qs = AttendanceCorrection.objects.select_related('employee__user', 'employee__manager', 'reviewed_by').order_by('-created_at')
        user = self.request.user
        if user.role == 'ADMIN_HR' or user.is_superuser:
            return qs
        if user.role == 'MANAGER':
            return qs.filter(Q(employee__manager__user=user) | Q(employee__user=user))
        return qs.filter(employee__user=user)

    def perform_create(self, serializer):
        employee = getattr(self.request.user, 'employee', None)
        if not employee:
            raise ValidationError('Employee profile required.')
        correction = serializer.save(employee=employee)
        recipients = set(User.objects.filter(role='ADMIN_HR', is_active=True).values_list('id', flat=True))
        if employee.manager_id:
            recipients.add(employee.manager.user_id)
        recipients.discard(self.request.user.id)
        Notification.objects.bulk_create([Notification(recipient_id=pk, sender=self.request.user,
            title='Attendance correction requested', message=f'{employee.user.get_full_name()} requested a correction for {correction.date}.', notification_type='INFO') for pk in recipients])

    @action(detail=True, methods=['post'])
    def review(self, request, pk=None):
        correction = self.get_object()
        user = request.user
        if not (user.role == 'ADMIN_HR' or user.is_superuser or
                (user.role == 'MANAGER' and correction.employee.manager_id and correction.employee.manager.user_id == user.id)):
            raise PermissionDenied('Only HR or the employee’s manager may review this request.')
        decision = request.data.get('decision')
        if decision not in ('APPROVED', 'REJECTED'):
            raise ValidationError({'decision': 'Choose APPROVED or REJECTED.'})
        with transaction.atomic():
            correction = AttendanceCorrection.objects.select_for_update().get(pk=correction.pk)
            if correction.status != 'PENDING':
                raise ValidationError('This request has already been reviewed.')
            if decision == 'APPROVED':
                record, _ = AttendanceRecord.objects.get_or_create(employee=correction.employee, date=correction.date)
                record.clock_in_time = correction.proposed_clock_in
                record.clock_out_time = correction.proposed_clock_out
                record.total_hours = None
                record.save()
            correction.status = decision
            correction.reviewed_by = user
            correction.review_note = str(request.data.get('review_note', ''))[:2000]
            correction.reviewed_at = timezone.now()
            correction.save()
            Notification.objects.create(recipient=correction.employee.user, sender=user,
                title='Attendance correction reviewed', message=f'Your correction for {correction.date} was {decision.lower()}.', notification_type='INFO')
        return Response(self.get_serializer(correction).data)
