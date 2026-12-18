from django.db.models import Count, Exists, OuterRef, Q

from apps.leaves.models import LeaveRequest
from .models import AttendanceRecord

PRESENT_STATUSES = ('PRESENT', 'LATE', 'OVERTIME')
PARTIAL_STATUSES = ('PARTIAL', 'HALF_DAY', 'EARLY_OUT')


def approved_leave_on(date):
    return LeaveRequest.objects.filter(status='APPROVED', start_date__lte=date, end_date__gte=date)


def daily_attendance(staff, date):
    """Assign each employee to one category for the date."""
    leave = approved_leave_on(date).filter(employee_id=OuterRef('pk'))
    records = AttendanceRecord.objects.filter(employee_id=OuterRef('pk'), date=date)
    counts = staff.annotate(
        on_approved_leave=Exists(leave),
        was_present=Exists(records.filter(status__in=PRESENT_STATUSES)),
        worked_partial_day=Exists(records.filter(status__in=PARTIAL_STATUSES)),
        was_absent=Exists(records.filter(status='ABSENT')),
    ).aggregate(
        total=Count('pk'),
        on_leave=Count('pk', filter=Q(on_approved_leave=True)),
        present=Count('pk', filter=Q(on_approved_leave=False, was_present=True)),
        partial=Count('pk', filter=Q(on_approved_leave=False, worked_partial_day=True)),
        absent=Count('pk', filter=Q(on_approved_leave=False, was_absent=True)),
    )
    counts['unrecorded'] = counts['total'] - sum(counts[key] for key in ('on_leave', 'present', 'partial', 'absent'))
    return counts
