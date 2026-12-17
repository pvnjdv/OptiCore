"""Update previously seeded labels without replacing user accounts or resetting data."""
from apps.authentication.models import User
from apps.employees.models import Employee
from apps.projects.models import Project, Task, TaskActivity
from apps.performance.models import Goal, Review
from apps.notifications.models import Notification
from apps.holidays.models import Holiday
from apps.attendance.models import AttendanceCorrection
from apps.leaves.models import LeaveRequest
from django.conf import settings
from pathlib import Path
from django.db.models import Q


def normalize_existing(data):
    if not settings.USE_STUB or Path(settings.DATABASES['default']['NAME']).resolve() != (settings.BASE_DIR / 'stub' / 'demo.sqlite3').resolve():
        raise ValueError('Sample records can only be updated in stub mode.')
    people = [*data['managers'], *data['employees']]
    for item in people:
        old_email = item['email'].replace('@opticore.test', '@demo.local')
        old_user = User.objects.filter(email__iexact=old_email).first()
        if old_user:
            if User.objects.filter(email__iexact=item['email']).exclude(pk=old_user.pk).exists():
                raise ValueError(f"Cannot rename {old_email}: {item['email']} already exists.")
            old_user.email = item['email']
            old_user.save(update_fields=['email'])
        user = old_user or User.objects.filter(email__iexact=item['email']).first()
        if user:
            profile = Employee.objects.filter(user=user).first()
            old_id = item['employee_id'].replace('MGR0', 'DEMO-M', 1).replace('EMP0', 'DEMO-E', 1)
            if profile and profile.employee_id == old_id:
                if Employee.objects.filter(employee_id=item['employee_id']).exclude(pk=profile.pk).exists():
                    raise ValueError(f"Cannot rename employee ID {old_id}: {item['employee_id']} already exists.")
                profile.employee_id = item['employee_id']
                profile.save(update_fields=['employee_id'])
    users = User.objects.filter(email__in=[item['email'] for item in people])
    employees = Employee.objects.filter(user__in=users)
    manager = Employee.objects.filter(user__email='manager@opticore.test').first()
    if manager:
        for project in Project.objects.filter(name='Demo product', manager=manager):
            if Project.objects.filter(name='Product platform', manager=manager).exclude(pk=project.pk).exists():
                raise ValueError('Cannot rename the seeded project: Product platform already exists for this manager.')
            project.name = 'Product platform'
            project.save(update_fields=['name'])
            for task in Task.objects.filter(project=project, title__startswith='Demo product: work item '):
                task.title = task.title.replace('Demo product:', 'Product platform:', 1)
                task.save(update_fields=['title'])
    for item in data['projects']:
        Project.objects.filter(name=item['name'], manager__user__email=item['manager'], description__startswith='Synthetic demo project:').update(description=item['description'])
    Project.objects.filter(name='Product platform', manager=manager, description='Example work for the demo team').update(description='Product platform project and associated work.')
    Task.objects.filter(assigned_to__in=employees, description='Synthetic work item for testing team workflows.').update(description='Project work item.')
    Goal.objects.filter(owner__in=users, title='Demo: quarterly development goal').update(title='Quarterly development goal')
    Review.objects.filter(employee__in=users, summary='Demo review for the current period.').update(summary='Performance review for the current period.')
    Review.objects.filter(employee__in=users, summary='Synthetic quarterly review.').update(summary='Quarterly performance review.')
    LeaveRequest.objects.filter(employee__in=employees, reason='Synthetic leave request for demo workflows.').update(reason='Planned time off.')
    LeaveRequest.objects.filter(employee__in=employees, reason='Demo leave request').update(reason='Planned time off.')
    AttendanceCorrection.objects.filter(employee__in=employees, reason='Demo correction request').update(reason='Attendance correction request')
    TaskActivity.objects.filter(task__assigned_to__in=employees, message='Demo update: work is progressing.').update(message='Work is progressing.')
    Holiday.objects.filter(name='Demo company holiday').update(name='Company holiday')
    Holiday.objects.filter(name='Demo team day').update(name='Team day')
    seeded_notifications = {
        ('Demo task assigned', 'Your demo projects and tasks are ready.'): ('Task assigned', 'Your projects and tasks are ready.'),
        ('Demo task assigned', 'Your demo task is ready to review.'): ('Task assigned', 'Your task is ready to review.'),
        ('Demo team update', 'Your demo team and projects are ready.'): ('Team update', 'Your team and projects are ready.'),
        ('Demo workspace ready', 'Demo employees, tasks and reports are available.'): ('Workspace ready', 'Employees, tasks and reports are available.'),
    }
    for (old_title, old_message), (title, message) in seeded_notifications.items():
        Notification.objects.filter(Q(recipient__in=users) | Q(recipient__email=settings.ADMIN_EMAIL), title=old_title, message=old_message).update(title=title, message=message)
