"""Initialize the isolated sample database. Never writes to the normal database."""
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
from apps.employees.models import Department, Employee, OnboardingItem, FormOption
from apps.leaves.models import LeaveType, LeaveRequest
from apps.projects.models import Project, ProjectMember, Task, TaskActivity
from apps.attendance.models import AttendanceRecord, AttendanceCorrection
from apps.holidays.models import Holiday
from apps.performance.models import Goal, Review
from apps.payroll.models import SalaryStructure, PayrollRun, Payslip
from apps.notifications.models import Notification


def main():
    stub_dir = (BACKEND / 'stub').resolve()
    database = Path(settings.DATABASES['default']['NAME']).resolve()
    source = (BACKEND / settings.STUB_DATA_LINK).resolve()
    if not settings.USE_STUB or database != stub_dir / 'demo.sqlite3':
        raise SystemExit('Set USE_STUB=True before loading sample data; the normal database is never seeded.')
    if not source.is_relative_to(stub_dir) or not source.is_file():
        raise SystemExit('STUB_DATA_LINK must refer to an existing file inside backend/stub.')
    with source.open(encoding='utf-8') as source_file:
        data = json.load(source_file)
    call_command('migrate', interactive=False, verbosity=0)
    today = timezone.localdate()
    with transaction.atomic():
        from cleanup import normalize_existing
        normalize_existing(data)
        departments = {
            item['name']: Department.objects.get_or_create(
                name=item['name'], defaults={'description': item['description']}
            )[0]
            for item in data['departments']
        }
        sample_emails = {item['email'].lower() for item in [*data['managers'], *data['employees']]}
        if settings.ADMIN_EMAIL and settings.ADMIN_EMAIL.lower() in sample_emails:
            raise ValueError('The admin email must differ from sample manager and employee emails.')
        admin = None
        if settings.ADMIN_EMAIL:
            admin, created = User.objects.get_or_create(email=settings.ADMIN_EMAIL, defaults={
                'first_name': 'Admin', 'role': 'ADMIN_HR', 'is_approved': True, 'approval_status': 'APPROVED',
            })
            if created:
                admin.set_unusable_password()
                admin.save(update_fields=['password'])

        def person(item, role, manager=None, index=0):
            user, created = User.objects.get_or_create(email=item['email'], defaults={
                'first_name': item['first_name'], 'last_name': item['last_name'], 'role': role,
                'is_approved': True, 'approval_status': 'APPROVED', 'must_change_password': True,
            })
            if created:
                user.set_password(data['password'])
                user.save(update_fields=['password'])
            employee, _ = Employee.objects.get_or_create(user=user, defaults={
                'employee_id': item['employee_id'], 'position': item['position'],
                'department': departments[item['department']], 'manager': manager,
                'hire_date': today - timezone.timedelta(days=90 + index * 17), 'salary': item['salary'],
                'address': ['Mumbai', 'Pune', 'Bengaluru', 'Hyderabad', 'Delhi'][index % 5],
            })
            return employee

        managers = {item['email']: person(item, 'MANAGER', index=i)
                    for i, item in enumerate(data['managers'])}
        employees = [person(item, 'EMPLOYEE', managers[item['manager']], i)
                     for i, item in enumerate(data['employees'])]
        from team_scenarios import seed_team_progress, seed_team_task_update
        manager_scenarios = data.get('manager_scenarios', {})
        teams = {manager.pk: [] for manager in managers.values()}
        for employee in employees:
            if employee.manager_id in teams:
                teams[employee.manager_id].append(employee)
        team_positions = {employee.pk: index for team in teams.values() for index, employee in enumerate(team)}
        for employee in [*managers.values(), *employees]:
            for category, value in [('position', employee.position), ('city', employee.address)]:
                if value and len(value) <= 100:
                    FormOption.objects.get_or_create(category=category, name=value)
        for item in data['managers']:
            department = departments[item['department']]
            if department.head_id is None:
                department.head = managers[item['email']]
                department.save(update_fields=['head'])
        types = [LeaveType.objects.get_or_create(name=item['name'], defaults={
            'days_allowed_per_year': item['days_allowed_per_year']
        })[0] for item in data['leave_types']]

        task_statuses = ['TODO', 'IN_PROGRESS', 'REVIEW', 'COMPLETED']
        priorities = ['LOW', 'MEDIUM', 'HIGH', 'URGENT']
        for project_index, item in enumerate(data['projects']):
            manager = managers[item['manager']]
            project, _ = Project.objects.get_or_create(name=item['name'], manager=manager, defaults={
                'description': item['description'], 'status': item['status'],
                'start_date': today - timezone.timedelta(days=30 + 7 * project_index),
                'end_date': today + timezone.timedelta(days=60), 'budget': Decimal('125000'),
            })
            scenario = manager_scenarios.get(manager.employee_id)
            for index, employee in enumerate(teams[manager.pk]):
                ProjectMember.objects.get_or_create(project=project, employee=employee)
                state = 'COMPLETED' if project.status == 'COMPLETED' else task_statuses[(index + project_index) % 4]
                task, _ = Task.objects.get_or_create(project=project, assigned_to=employee,
                    title=f'{item["name"]}: work item {index + 1}', defaults={
                        'created_by': manager, 'status': state, 'priority': priorities[index % 4],
                        'description': 'Project work item.',
                        'due_date': today + timezone.timedelta(days=(index - 3) * 3),
                        'estimated_hours': 8 + index,
                    })
                if scenario and project.status == 'IN_PROGRESS' and index < 4:
                    seed_team_task_update(task, scenario)

        sample_leave_today = set(data.get('on_leave_today', []))
        already_on_leave = set(LeaveRequest.objects.filter(
            status='APPROVED', start_date__lte=today, end_date__gte=today,
        ).values_list('employee_id', flat=True))
        for index, employee in enumerate([*managers.values(), *employees]):
            for days_ago in range(1, 8):
                date = today - timezone.timedelta(days=days_ago)
                if date.weekday() >= 5:
                    continue
                absent = (index + days_ago) % 13 == 0
                start = timezone.make_aware(timezone.datetime.combine(date, timezone.datetime.min.time())) + timezone.timedelta(hours=9)
                duration = 4 if (index + days_ago) % 11 == 0 else (9 if index % 6 == 0 else 8)
                AttendanceRecord.objects.get_or_create(employee=employee, date=date, defaults={
                    'status': 'ABSENT' if absent else 'PRESENT',
                    'clock_in_time': None if absent else start,
                    'clock_out_time': None if absent else start + timezone.timedelta(hours=duration),
                })
            if employee.pk in already_on_leave:
                continue
            if employee.employee_id in sample_leave_today:
                LeaveRequest.objects.get_or_create(employee=employee, leave_type=types[0],
                    start_date=today, defaults={
                        'end_date': today, 'days_requested': 1, 'reason': 'Scheduled personal leave.',
                        'status': 'APPROVED', 'approved_by': employee.manager, 'processed_on': timezone.now(),
                    })
            else:
                AttendanceRecord.objects.get_or_create(employee=employee, date=today, defaults={
                    'status': 'PRESENT', 'clock_in_time': timezone.now(),
                })

        leave_statuses = ['PENDING', 'APPROVED', 'REJECTED', 'CANCELLED']
        goal_statuses = ['OPEN', 'IN_PROGRESS', 'IN_PROGRESS', 'ACHIEVED']
        for index, employee in enumerate(employees):
            for title in ('Confirm employee details', 'Collect required documents', 'Confirm access and first login', 'Arrange manager onboarding'):
                OnboardingItem.objects.get_or_create(employee=employee, title=title)
            if index % 2 == 0:
                leave_status = leave_statuses[(index // 2) % 4]
                start_date = today + timezone.timedelta(days=10 + index)
                LeaveRequest.objects.get_or_create(employee=employee, leave_type=types[index % len(types)],
                    start_date=start_date, defaults={
                        'end_date': start_date + timezone.timedelta(days=1), 'days_requested': 2,
                        'reason': 'Planned time off.', 'status': leave_status,
                        'approved_by': employee.manager if leave_status in ('APPROVED', 'REJECTED') else None,
                        'rejection_reason': 'Team coverage unavailable.' if leave_status == 'REJECTED' else None,
                        'processed_on': timezone.now() if leave_status in ('APPROVED', 'REJECTED') else None,
                    })
            goal_state = goal_statuses[index % 4]
            Goal.objects.get_or_create(owner=employee.user, title='Quarterly development goal', defaults={
                'target_value': 100, 'progress_value': [0, 30, 65, 100][index % 4], 'unit': '%',
                'status': goal_state, 'due_date': today + timezone.timedelta(days=45),
            })
            scenario = manager_scenarios.get(employee.manager.employee_id) if employee.manager_id else None
            if scenario and employee.pk in team_positions:
                seed_team_progress(employee, team_positions[employee.pk], scenario, today)
            elif employee.manager_id and index % 3 == 0:
                Review.objects.get_or_create(employee=employee.user, reviewer=employee.manager.user,
                    review_type='MANAGER', period_start=today - timezone.timedelta(days=90), period_end=today,
                    defaults={'summary': 'Quarterly performance review.', 'overall_rating': 3 + index % 3,
                              'status': 'DRAFT' if index % 2 else 'SUBMITTED'})
            Notification.objects.get_or_create(recipient=employee.user, title='Task assigned', defaults={
                'message': 'Your projects and tasks are ready.', 'notification_type': 'TASK_ASSIGNED',
            })
            SalaryStructure.objects.get_or_create(employee=employee.user, defaults={
                'basic': employee.salary, 'annual_ctc': Decimal(str(employee.salary)) * 12,
            })
        for offset, name in [(20, 'Company holiday'), (60, 'Team day')]:
            Holiday.objects.get_or_create(date=today + timezone.timedelta(days=offset), country='', defaults={'name': name})
        correction_date = today - timezone.timedelta(days=2)
        correction_start = timezone.make_aware(timezone.datetime.combine(correction_date, timezone.datetime.min.time())) + timezone.timedelta(hours=9)
        for employee in [team[0] for team in teams.values() if team]:
            AttendanceCorrection.objects.get_or_create(employee=employee, date=correction_date,
                reason='Attendance correction request', defaults={'proposed_clock_in': correction_start,
                    'proposed_clock_out': correction_start + timezone.timedelta(hours=8)})
        for task in Task.objects.filter(assigned_to__in=employees).order_by('id')[:8]:
            TaskActivity.objects.get_or_create(task=task, author=task.assigned_to.user, kind='COMMENT',
                message='Work is progressing.')
        for manager in managers.values():
            Notification.objects.get_or_create(recipient=manager.user, title='Team update', defaults={
                'message': 'Your team and projects are ready.', 'notification_type': 'INFO',
            })
        if admin:
            Notification.objects.get_or_create(recipient=admin, title='Workspace ready', defaults={
                'message': 'Employees, tasks and reports are available.', 'notification_type': 'INFO',
            })
        payroll, _ = PayrollRun.objects.get_or_create(year=today.year, month=today.month,
            defaults={'created_by': next(iter(managers.values())).user, 'processed': True})
        for employee in employees:
            Payslip.objects.get_or_create(payroll_run=payroll, employee=employee.user, defaults={
                'gross_salary': employee.salary, 'total_deductions': 0, 'net_salary': employee.salary,
                'components': {'basic': float(employee.salary)},
            })
        from messages import seed_messages
        seed_messages(data.get('message_exchanges'), admin, managers, employees)
    print('Sample data is ready. Normal application data was not changed.')


if __name__ == '__main__':
    main()
