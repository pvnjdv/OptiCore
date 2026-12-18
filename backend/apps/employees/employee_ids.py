import re

from rest_framework.exceptions import ValidationError

from .models import Employee


def next_employee_id():
    """Find the next number in the workspace's EMP ID series."""
    highest = 0
    existing_ids = Employee.objects.filter(employee_id__istartswith='EMP').order_by().values_list(
        'employee_id', flat=True,
    )
    for employee_id in existing_ids.iterator():
        match = re.fullmatch(r'EMP([0-9]+)', employee_id, re.IGNORECASE)
        if match:
            highest = max(highest, int(match[1]))
    candidate = f'EMP{highest + 1:03d}'
    if len(candidate) > Employee._meta.get_field('employee_id').max_length:
        raise ValidationError({'employee_id': 'The employee ID series has no numbers left.'})
    return candidate
