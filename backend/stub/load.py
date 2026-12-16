"""Initialize the isolated demo database. Never writes to the normal database."""
import json
import os
import sys
from pathlib import Path
from decimal import Decimal

BACKEND = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(BACKEND))
os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'hrms.settings.development')

import django
django.setup()

from django.conf import settings
from django.core.management import call_command
from django.utils import timezone
from django.db import transaction
from apps.authentication.models import User
from apps.employees.models import Department, Employee
from apps.leaves.models import LeaveType, LeaveRequest
from apps.projects.models import Project, ProjectMember, Task
from apps.attendance.models import AttendanceRecord
from apps.performance.models import Goal, Review
from apps.payroll.models import SalaryStructure, PayrollRun, Payslip
from apps.notifications.models import Notification


def main():
    stub_dir = (BACKEND / 'stub').resolve()
    database = Path(settings.DATABASES['default']['NAME']).resolve()
    source = (BACKEND / settings.STUB_DATA_LINK).resolve()
    if not settings.USE_STUB or database != stub_dir / 'demo.sqlite3':
        raise SystemExit('Set USE_STUB=True before loading demo data; the normal database is never seeded.')
    if not source.is_relative_to(stub_dir) or not source.is_file():
        raise SystemExit('STUB_DATA_LINK must refer to an existing file inside backend/stub.')
    with source.open(encoding='utf-8') as source_file:
        data = json.load(source_file)
    call_command('migrate', interactive=False, verbosity=0)
    today = timezone.localdate()
    with transaction.atomic():
        department, _ = Department.objects.get_or_create(name=data['department']['name'], defaults={'description': data['department']['description']})
        demo_emails = {data['manager']['email'].lower(), *(item['email'].lower() for item in data['employees'])}
        if settings.ADMIN_EMAIL and settings.ADMIN_EMAIL in demo_emails:
            raise ValueError('The admin email must differ from demo manager and employee emails.')
        admin = None
        if settings.ADMIN_EMAIL:
            admin, created = User.objects.get_or_create(email=settings.ADMIN_EMAIL, defaults={
                'first_name': 'Admin', 'role': 'ADMIN_HR', 'is_approved': True, 'approval_status': 'APPROVED',
            })
            if created:
                admin.set_unusable_password()
                admin.save(update_fields=['password'])

        def person(item, role, manager=None):
            user, created = User.objects.get_or_create(email=item['email'], defaults={
                'first_name': item['first_name'], 'last_name': item['last_name'], 'role': role,
                'is_approved': True, 'approval_status': 'APPROVED', 'must_change_password': True,
            })
            if created:
                user.set_password(data['password'])
                user.save(update_fields=['password'])
            employee, _ = Employee.objects.get_or_create(user=user, defaults={
                'employee_id': item['employee_id'], 'position': item['position'], 'department': department,
                'manager': manager, 'hire_date': today - timezone.timedelta(days=180), 'salary': item['salary'],
            })
            return employee

        manager = person(data['manager'], 'MANAGER')
        employees = [person(item, 'EMPLOYEE', manager) for item in data['employees']]
        types = [LeaveType.objects.get_or_create(name=item['name'], defaults={'days_allowed_per_year': item['days_allowed_per_year']})[0] for item in data['leave_types']]
        project, _ = Project.objects.get_or_create(name=data['project']['name'], manager=manager, defaults={
            'description': data['project']['description'], 'status': data['project']['status'], 'start_date': today - timezone.timedelta(days=30),
        })
        for item in data['tasks']:
            employee = employees[item['employee_index']]
            ProjectMember.objects.get_or_create(project=project, employee=employee)
            Task.objects.get_or_create(project=project, assigned_to=employee, title=item['title'], defaults={'created_by': manager, 'status': item['status'], 'due_date': today + timezone.timedelta(days=7)})
        for employee in [manager, *employees]:
            AttendanceRecord.objects.get_or_create(employee=employee, date=today, defaults={'status': 'PRESENT', 'clock_in_time': timezone.now()})
        LeaveRequest.objects.get_or_create(employee=employees[0], leave_type=types[0], start_date=today + timezone.timedelta(days=14), defaults={
            'end_date': today + timezone.timedelta(days=15), 'days_requested': 2, 'reason': 'Demo leave request',
        })
        goal = data['goal']
        Goal.objects.get_or_create(owner=employees[0].user, title=goal['title'], defaults={
            'target_value': goal['target_value'], 'progress_value': goal['progress_value'], 'unit': goal['unit'], 'status': 'IN_PROGRESS',
        })
        Review.objects.get_or_create(employee=employees[0].user, reviewer=manager.user, review_type='MANAGER', defaults={'period_start': today - timezone.timedelta(days=90), 'period_end': today, 'summary': 'Demo review for the current period.', 'overall_rating': 4, 'status': 'SUBMITTED'})
        Notification.objects.get_or_create(recipient=employees[0].user, title='Demo task assigned', defaults={'message': 'Your demo task is ready to review.', 'notification_type': 'TASK_ASSIGNED'})
        Notification.objects.get_or_create(recipient=manager.user, title='Demo team update', defaults={'message': 'Your demo team and projects are ready.', 'notification_type': 'INFO'})
        if admin:
            Notification.objects.get_or_create(recipient=admin, title='Demo workspace ready', defaults={'message': 'Demo employees, tasks and reports are available.', 'notification_type': 'INFO'})
        for employee in employees:
            SalaryStructure.objects.get_or_create(employee=employee.user, defaults={'basic': employee.salary, 'annual_ctc': Decimal(str(employee.salary)) * 12})
        payroll, _ = PayrollRun.objects.get_or_create(year=today.year, month=today.month, defaults={'created_by': manager.user, 'processed': True})
        for employee in employees:
            Payslip.objects.get_or_create(payroll_run=payroll, employee=employee.user, defaults={'gross_salary': employee.salary, 'total_deductions': 0, 'net_salary': employee.salary, 'components': {'basic': float(employee.salary)}})
    print('Demo data ready in backend/stub/demo.sqlite3. Normal application data was not changed.')


if __name__ == '__main__':
    main()
