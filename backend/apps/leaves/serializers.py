from rest_framework import serializers
from .models import LeaveType, LeaveRequest, ResignationRequest
from apps.employees.models import Employee

class LeaveTypeSerializer(serializers.ModelSerializer):
    class Meta:
        model = LeaveType
        fields = '__all__'

class EmployeeBasicSerializer(serializers.ModelSerializer):
    """Basic employee info for leave requests"""
    user = serializers.SerializerMethodField()
    
    class Meta:
        model = Employee
        fields = ['id', 'employee_id', 'user']
    
    def get_user(self, obj):
        return {
            'id': obj.user.id,
            'first_name': obj.user.first_name,
            'last_name': obj.user.last_name,
            'email': obj.user.email
        }

class LeaveRequestSerializer(serializers.ModelSerializer):
    employee_name = serializers.CharField(source='employee.user.get_full_name', read_only=True)
    leave_type_name = serializers.CharField(source='leave_type.name', read_only=True)
    employee_detail = EmployeeBasicSerializer(source='employee', read_only=True)
    leave_type_detail = LeaveTypeSerializer(source='leave_type', read_only=True)
    approved_by_name = serializers.CharField(source='approved_by.user.get_full_name', read_only=True)

    class Meta:
        model = LeaveRequest
        fields = '__all__'
        read_only_fields = ('created_at', 'updated_at', 'processed_on', 'employee', 'status', 'approved_by', 'rejection_reason', 'days_requested')

    def validate(self, attrs):
        leave_type = attrs.get('leave_type')
        if leave_type and not leave_type.is_active:
            raise serializers.ValidationError({'leave_type': 'This leave type is inactive.'})
        start = attrs.get('start_date', getattr(self.instance, 'start_date', None))
        end = attrs.get('end_date', getattr(self.instance, 'end_date', None))
        if start and end and end < start:
            raise serializers.ValidationError({'end_date': 'End date must be on or after start date.'})
        if start and end:
            attrs['days_requested'] = (end - start).days + 1
        return attrs

class ResignationRequestSerializer(serializers.ModelSerializer):
    employee_name = serializers.CharField(source='employee.user.get_full_name', read_only=True)

    class Meta:
        model = ResignationRequest
        fields = '__all__'
        read_only_fields = ('created_at', 'updated_at', 'employee', 'status', 'approved_by', 'rejection_reason', 'processed_on')
