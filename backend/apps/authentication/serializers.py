from rest_framework import serializers
from django.contrib.auth.password_validation import validate_password
from .models import User




class UserSerializer(serializers.ModelSerializer):
    """User serializer"""
    full_name = serializers.SerializerMethodField()
    approved_by_name = serializers.SerializerMethodField()
    
    class Meta:
        model = User
        fields = [
            'id', 'email', 'first_name', 'last_name', 'full_name', 'role',
            'phone', 'is_active', 'date_joined', 'is_approved', 'approval_status', 'must_change_password',
            'approved_by', 'approved_by_name', 'approved_at', 'rejection_reason'
        ]
        read_only_fields = [
            'id', 'email', 'role', 'date_joined', 'is_approved', 'approval_status', 'must_change_password',
            'approved_by', 'approved_at', 'rejection_reason'
        ]
    
    def get_full_name(self, obj):
        return obj.get_full_name()
    
    def get_approved_by_name(self, obj):
        if obj.approved_by:
            return obj.approved_by.get_full_name()
        return None


class PasswordChangeSerializer(serializers.Serializer):
    """Password change serializer"""
    old_password = serializers.CharField(write_only=True)
    new_password = serializers.CharField(write_only=True, validators=[validate_password])
    new_password_confirm = serializers.CharField(write_only=True)
    
    def validate(self, attrs):
        if attrs['new_password'] != attrs['new_password_confirm']:
            raise serializers.ValidationError("New password fields didn't match.")
        return attrs
    
    def validate_old_password(self, value):
        user = self.context['request'].user
        if not user.check_password(value):
            raise serializers.ValidationError('Old password is incorrect')
        return value
