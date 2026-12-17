from django.contrib.auth.models import AbstractUser, BaseUserManager
from django.db import models


class WebsiteSettings(models.Model):
    name = models.CharField(max_length=80, default='HRMS')
    logo = models.ImageField(upload_to='branding/', blank=True, null=True)
    primary_color = models.CharField(max_length=7, default='#4f46e5')
    background_color = models.CharField(max_length=7, default='#f8f9fa')
    surface_color = models.CharField(max_length=7, default='#ffffff')
    text_color = models.CharField(max_length=7, default='#263648')
    font_family = models.CharField(max_length=20, default='system', choices=[('system', 'System'), ('arial', 'Arial'), ('georgia', 'Georgia')])
    button_style = models.CharField(max_length=20, default='rounded', choices=[('rounded', 'Rounded'), ('square', 'Square'), ('pill', 'Pill')])


class EmailUserManager(BaseUserManager):
    use_in_migrations = True

    def create_user(self, email, password=None, **extra_fields):
        if not email:
            raise ValueError('An email address is required.')
        user = self.model(email=self.normalize_email(email).strip(), **extra_fields)
        user.set_password(password)
        user.save(using=self._db)
        return user

    def create_superuser(self, email, password=None, **extra_fields):
        extra_fields.setdefault('is_staff', True)
        extra_fields.setdefault('is_superuser', True)
        if extra_fields.get('is_staff') is not True or extra_fields.get('is_superuser') is not True:
            raise ValueError('Superuser must have is_staff and is_superuser set to True.')
        return self.create_user(email, password, **extra_fields)


class User(AbstractUser):
    """Custom User model with role-based access"""
    
    ROLE_CHOICES = [
        ('ADMIN_HR', 'HR Admin'),
        ('MANAGER', 'Manager'),
        ('EMPLOYEE', 'Employee'),
    ]
    
    STATUS_CHOICES = [
        ('PENDING', 'Pending Approval'),
        ('APPROVED', 'Approved'),
        ('REJECTED', 'Rejected'),
    ]
    
    username = None
    email = models.EmailField(unique=True)
    objects = EmailUserManager()
    role = models.CharField(max_length=20, choices=ROLE_CHOICES, default='EMPLOYEE')
    phone = models.CharField(max_length=15, blank=True, null=True)
    must_change_password = models.BooleanField(default=False)
    session_version = models.PositiveIntegerField(default=0)
    is_verified = models.BooleanField(default=False)
    is_approved = models.BooleanField(default=False)
    approval_status = models.CharField(max_length=10, choices=STATUS_CHOICES, default='PENDING')
    approved_by = models.ForeignKey('self', on_delete=models.SET_NULL, null=True, blank=True, related_name='approved_users')
    approved_at = models.DateTimeField(null=True, blank=True)
    rejection_reason = models.TextField(blank=True, null=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)
    
    USERNAME_FIELD = 'email'
    REQUIRED_FIELDS = ['first_name', 'last_name']
    
    def __str__(self):
        return f"{self.get_full_name()} ({self.email})"
    
    @property
    def is_hr(self):
        return self.role == 'ADMIN_HR'
    
    @property
    def is_manager(self):
        return self.role in ['ADMIN_HR', 'MANAGER']
    
    @property
    def can_login(self):
        """Check if user can login (active and approved)"""
        return self.is_active and self.is_approved and self.approval_status == 'APPROVED'
