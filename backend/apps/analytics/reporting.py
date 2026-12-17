from io import BytesIO, StringIO
import csv
import pandas as pd
from django.utils import timezone
from apps.employees.models import Employee
from apps.attendance.models import AttendanceRecord
from apps.leaves.models import LeaveRequest
from apps.projects.models import Task
from apps.performance.models import Review


def build_employee_rows(queryset):
    rows = []
    for emp in queryset:
        rows.append({
            'Employee ID': emp.employee_id,
            'Name': f"{emp.user.first_name} {emp.user.last_name}",
            'Email': emp.user.email,
            'Department': emp.department.name if emp.department else '',
            'Position': emp.position or '',
            'Salary': emp.salary or '',
            'Hire Date': emp.hire_date,
            'Manager': emp.manager.user.get_full_name() if emp.manager else '',
            'Status': 'Active' if emp.user.is_active else 'Inactive'
        })
    return rows


def build_attendance_rows(queryset):
    rows = []
    for record in queryset:
        work_hours = record.total_hours
        overtime = record.overtime_hours or 0

        rows.append({
            'Date': record.date,
            'Employee': f"{record.employee.user.first_name} {record.employee.user.last_name}",
            'Department': record.employee.department.name if record.employee.department else '',
            'Status': record.status,
            'Check In': record.clock_in_time.isoformat() if record.clock_in_time else '',
            'Check Out': record.clock_out_time.isoformat() if record.clock_out_time else '',
            'Work Hours': f"{work_hours:.2f}" if work_hours else '',
            'Overtime': f"{overtime:.2f}" if overtime > 0 else ''
        })
    return rows


def rows_to_csv(rows):
    buffer = StringIO(newline='')
    if not rows:
        return BytesIO()

    fieldnames = list(rows[0].keys())
    writer = csv.DictWriter(buffer, fieldnames=fieldnames)
    writer.writeheader()
    for row in rows:
        writer.writerow({key: safe_cell(value) for key, value in row.items()})
    return BytesIO(buffer.getvalue().encode('utf-8'))


def rows_to_excel(rows):
    buffer = BytesIO()
    df = pd.DataFrame([{key: safe_cell(value) for key, value in row.items()} for row in rows])
    df.to_excel(buffer, index=False, engine='openpyxl')
    buffer.seek(0)
    return buffer


def safe_cell(value):
    # Prevent spreadsheet applications from interpreting user-supplied text as a formula.
    if isinstance(value, str) and value.lstrip().startswith(('=', '+', '-', '@')):
        return "'" + value
    return value


def get_employee_queryset(user, permissions):
    if 'view_all_employees' in permissions:
        return Employee.objects.select_related('user', 'department').all()
    if 'view_team_employees' in permissions:
        try:
            manager = Employee.objects.get(user=user)
            return Employee.objects.filter(department=manager.department).select_related('user', 'department')
        except Employee.DoesNotExist:
            return Employee.objects.none()
    return Employee.objects.filter(user=user).select_related('user', 'department')


def get_attendance_queryset(user, permissions, start_date=None, end_date=None):
    queryset = AttendanceRecord.objects.select_related('employee__user')
    if start_date:
        queryset = queryset.filter(date__gte=start_date)
    if end_date:
        queryset = queryset.filter(date__lte=end_date)

    if 'view_team_attendance' in permissions and 'view_attendance_data' not in permissions:
        try:
            manager = Employee.objects.get(user=user)
            team_users = Employee.objects.filter(department=manager.department).values_list('user', flat=True)
            queryset = queryset.filter(employee__user__in=team_users)
        except Employee.DoesNotExist:
            return AttendanceRecord.objects.none()

    return queryset


def generate_report_bytes(report_type, file_format, user, permissions, start_date=None, end_date=None):
    if report_type == 'employees':
        rows = build_employee_rows(get_employee_queryset(user, permissions))
    elif report_type == 'attendance':
        if not start_date:
            start_date = timezone.now().date() - timezone.timedelta(days=30)
        if not end_date:
            end_date = timezone.now().date()
        rows = build_attendance_rows(get_attendance_queryset(user, permissions, start_date, end_date))
    elif report_type == 'leaves':
        qs = LeaveRequest.objects.select_related('employee__user', 'leave_type')
        if start_date:
            qs = qs.filter(start_date__gte=start_date)
        if end_date:
            qs = qs.filter(start_date__lte=end_date)
        rows = [{'Employee': item.employee.user.get_full_name(), 'Type': item.leave_type.name,
                 'Start': item.start_date, 'End': item.end_date, 'Days': item.days_requested,
                 'Status': item.status} for item in qs]
    elif report_type == 'tasks':
        qs = Task.objects.select_related('assigned_to__user', 'project')
        if start_date:
            qs = qs.filter(due_date__gte=start_date)
        if end_date:
            qs = qs.filter(due_date__lte=end_date)
        rows = [{'Task': item.title, 'Project': item.project.name, 'Employee': item.assigned_to.user.get_full_name(),
                 'Due': item.due_date, 'Priority': item.priority, 'Status': item.status} for item in qs]
    elif report_type == 'performance':
        qs = Review.objects.select_related('employee', 'reviewer')
        if start_date:
            qs = qs.filter(period_end__gte=start_date)
        if end_date:
            qs = qs.filter(period_end__lte=end_date)
        rows = [{'Employee': item.employee.get_full_name(), 'Reviewer': item.reviewer.get_full_name() if item.reviewer else '',
                 'Period start': item.period_start, 'Period end': item.period_end, 'Status': item.status,
                 'Rating': item.overall_rating, 'Summary': item.summary} for item in qs]
    else:
        rows = []

    if file_format == 'excel':
        return rows_to_excel(rows)

    return rows_to_csv(rows)
