"""Read-only record catalog for assistant lookups."""
import json
from dataclasses import dataclass

from django.apps import apps
from django.core.serializers.json import DjangoJSONEncoder
from django.db.models import Q


@dataclass(frozen=True)
class Dataset:
    model: str
    fields: str
    search_fields: str
    scope: str
    page: str = ''


PERSON = 'user__first_name user__last_name employee_id'
EMPLOYEE = 'employee__user__first_name employee__user__last_name employee__employee_id'
PAYEE = 'employee__first_name employee__last_name employee__employee__employee_id'

DATASETS = {
    'employees': Dataset('employees.Employee', PERSON + ' position department__name hire_date status',
                         PERSON + ' position department__name status', 'staff', 'employees'),
    'departments': Dataset('employees.Department', 'name description is_active', 'name', 'admin', 'departments'),
    'projects': Dataset('projects.Project', 'name description status start_date end_date',
                        'name status', 'projects', 'tasks'),
    'project_members': Dataset('projects.ProjectMember', 'project__name ' + EMPLOYEE,
                               'project__name ' + EMPLOYEE, 'admin', 'tasks'),
    'tasks': Dataset('projects.Task', 'title project__name assigned_to__employee_id status priority due_date',
                     'title project__name assigned_to__employee_id status priority due_date', 'tasks', 'tasks'),
    'attendance': Dataset('attendance.AttendanceRecord', EMPLOYEE + ' date status clock_in_time clock_out_time total_hours',
                          EMPLOYEE + ' date status', 'employee', 'attendance-history'),
    'attendance_corrections': Dataset('attendance.AttendanceCorrection', EMPLOYEE + ' date status proposed_clock_in proposed_clock_out',
                                      EMPLOYEE + ' date status', 'employee', 'attendance-history'),
    'leave_requests': Dataset('leaves.LeaveRequest', EMPLOYEE + ' leave_type__name start_date end_date days_requested status',
                              EMPLOYEE + ' leave_type__name start_date status', 'employee', 'leaves'),
    'leave_types': Dataset('leaves.LeaveType', 'name days_allowed_per_year is_active', 'name', 'shared', 'leaves'),
    'resignations': Dataset('leaves.ResignationRequest', EMPLOYEE + ' resignation_date last_working_day status',
                            EMPLOYEE + ' status', 'admin', 'employees'),
    'goals': Dataset('performance.Goal', 'owner__employee__employee_id title status due_date progress_value target_value unit',
                     'owner__employee__employee_id title status due_date', 'goals', 'performance'),
    'reviews': Dataset('performance.Review', PAYEE + ' period_start period_end review_type status overall_rating',
                       PAYEE + ' review_type status period_start', 'reviews', 'performance'),
    'performance_feedback': Dataset('performance.Feedback', 'review_id goal_id comment rating created_at',
                                    'review__pk goal__pk', 'admin', 'performance'),
    'documents': Dataset('employees.EmployeeDocument', EMPLOYEE + ' title document_type issue_date expiry_date',
                         EMPLOYEE + ' title document_type expiry_date', 'employee'),
    'onboarding': Dataset('employees.OnboardingItem', EMPLOYEE + ' title completed',
                          EMPLOYEE + ' title', 'employee'),
    'holidays': Dataset('holidays.Holiday', 'name date country description', 'name date country', 'shared', 'calendar'),
    'payroll_runs': Dataset('payroll.PayrollRun', 'year month processed', 'year month', 'admin', 'payroll'),
    'payslips': Dataset('payroll.Payslip', PAYEE + ' payroll_run__year payroll_run__month gross_salary total_deductions net_salary',
                        PAYEE + ' payroll_run__year payroll_run__month', 'pay', 'payroll'),
    'salary_structures': Dataset('payroll.SalaryStructure', PAYEE + ' salary_type basic annual_ctc effective_from is_active',
                                 PAYEE + ' salary_type', 'pay', 'payroll'),
    'loans': Dataset('payroll.EmployeeLoan', PAYEE + ' loan_type loan_amount remaining_amount status',
                     PAYEE + ' loan_type status', 'pay', 'payroll'),
    'bonuses': Dataset('payroll.Bonus', PAYEE + ' bonus_type amount applicable_month applicable_year is_processed',
                       PAYEE + ' bonus_type applicable_year', 'pay', 'payroll'),
    'reimbursements': Dataset('payroll.Reimbursement', PAYEE + ' reimbursement_type amount claim_date status',
                              PAYEE + ' reimbursement_type status', 'pay', 'payroll'),
    'payroll_payments': Dataset('payroll.PaymentStatus', 'payslip_id payment_mode status payment_date',
                                'payslip__pk status payment_date', 'admin', 'payroll'),
    'scheduled_reports': Dataset('analytics.ScheduledReport', 'name report_type schedule_type is_active next_run_at last_status',
                                 'name report_type last_status', 'admin', 'reports'),
    'notifications': Dataset('notifications.Notification', 'title notification_type is_read created_at',
                             'title notification_type', 'personal'),
    'announcements': Dataset('notifications.Announcement', 'title content priority is_active publish_date expire_date',
                             'title priority', 'admin'),
    'form_options': Dataset('employees.FormOption', 'category name is_active', 'category name', 'admin', 'settings'),
}


class Workspace:
    def __init__(self, user):
        self.user = user
        self.sources = {}
        self.datasets = {
            name: dataset for name, dataset in DATASETS.items()
            if dataset.scope != 'admin' or user.role == 'ADMIN_HR'
        }

    def scope(self, queryset, scope):
        user = self.user
        if scope == 'personal':
            return queryset.filter(recipient=user)
        if user.role == 'ADMIN_HR' or scope == 'shared':
            return queryset
        manager = user.role == 'MANAGER'
        if scope == 'staff':
            condition = Q(user=user)
            if manager:
                condition |= Q(manager__user=user)
            return queryset.filter(condition)
        if scope == 'employee':
            condition = Q(employee__user=user)
            if manager:
                condition |= Q(employee__manager__user=user)
            return queryset.filter(condition)
        if scope == 'projects':
            return queryset.filter(manager__user=user) if manager else queryset.filter(members__user=user).distinct()
        if scope == 'tasks':
            if manager:
                return queryset.filter(project__manager__user=user, assigned_to__manager__user=user)
            return queryset.filter(assigned_to__user=user)
        if scope == 'goals':
            return queryset.filter(owner__employee__manager__user=user) if manager else queryset.filter(owner=user)
        if scope == 'reviews' and manager:
            return queryset.filter(employee__employee__manager__user=user)
        return queryset.filter(employee=user)

    def read_workspace(self, dataset: str, search: str = '', offset: int = 0) -> dict:
        """Read up to 25 matching workspace records and the total match count.

        Args:
            dataset: A dataset name from the available catalog.
            search: Optional words to match, such as a name, status, or date.
            offset: Start position for the next page of records.
        """
        entry = self.datasets.get(dataset)
        if entry is None:
            return {'error': 'Dataset is unavailable.'}
        if not 0 <= offset <= 10000:
            return {'error': 'Offset must be between 0 and 10000.'}
        queryset = self.scope(apps.get_model(entry.model).objects.all(), entry.scope)
        for word in search[:160].split()[:8]:
            matches = Q()
            for field in entry.search_fields.split():
                matches |= Q(**{f'{field}__icontains': word})
            queryset = queryset.filter(matches)
        total = queryset.count()
        rows = list(queryset.order_by('-pk').values('pk', *entry.fields.split())[offset:offset + 25])
        for row in rows:
            for field, value in row.items():
                if isinstance(value, str):
                    row[field] = value[:500]
        page = entry.page
        role = self.user.role
        if page == 'payroll' and role != 'ADMIN_HR':
            page = 'payslip' if role == 'EMPLOYEE' else ''
        elif page == 'employees' and role == 'EMPLOYEE':
            page = 'profile'
        if dataset == 'documents' and role == 'EMPLOYEE':
            page = 'documents'
        if page:
            base = {'ADMIN_HR': 'hr', 'MANAGER': 'manager'}.get(role, 'employee')
            url = f'/{base}/{page}'
            self.sources[url] = {'label': dataset.replace('_', ' ').capitalize(), 'url': url}
        return json.loads(json.dumps({'total': total, 'rows': rows, 'offset': offset}, cls=DjangoJSONEncoder))
