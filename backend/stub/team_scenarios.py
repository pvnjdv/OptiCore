"""Add progress and review history for the configured sample teams."""
from datetime import timedelta

from django.utils import timezone

from apps.performance.models import Goal, Review
from apps.projects.models import TaskActivity


def seed_team_progress(employee, team_position, scenario, today):
    progress = (55, 100, 25, 80, 45, 70, 90, 100)[team_position % 8]
    Goal.objects.get_or_create(owner=employee.user, title=scenario['goal'], defaults={
        'description': scenario['goal_description'],
        'target_value': 100,
        'progress_value': progress,
        'unit': '%',
        'status': 'ACHIEVED' if progress == 100 else 'IN_PROGRESS',
        'due_date': today + timedelta(days=30),
    })

    this_month = today.replace(day=1)
    last_month_end = this_month - timedelta(days=1)
    last_month = last_month_end.replace(day=1)
    earlier_month_end = last_month - timedelta(days=1)
    earlier_month = earlier_month_end.replace(day=1)
    previous_rating = ('3.1', '3.6', '2.4', '4.0', '3.2', '4.1', '3.4', '4.2')[team_position % 8]
    recent_rating = ('3.8', '4.5', '2.8', '4.0', '3.5', '4.3', '3.7', '4.7')[team_position % 8]
    periods = [
        (earlier_month, earlier_month_end, 'APPROVED', previous_rating, scenario['previous_review']),
        (last_month, last_month_end, 'SUBMITTED', recent_rating, scenario['recent_review']),
    ]
    if team_position == 0:
        next_month = (this_month + timedelta(days=32)).replace(day=1)
        periods.append((this_month, next_month - timedelta(days=1), 'DRAFT', None,
                        'Review the current goals and agree on the next milestone.'))

    now = timezone.now()
    for start, end, status, rating, summary in periods:
        Review.objects.get_or_create(
            employee=employee.user, reviewer=employee.manager.user, review_type='MANAGER',
            period_start=start, period_end=end, defaults={
                'summary': summary,
                'overall_rating': rating,
                'status': status,
                'submitted_at': now if status != 'DRAFT' else None,
                'processed_at': now if status == 'APPROVED' else None,
            },
        )


def seed_team_task_update(task, scenario):
    if task.status in ('TODO', 'IN_PROGRESS'):
        message = f"Blocker: {scenario['blocker']}"
    elif task.status == 'REVIEW':
        message = scenario['task_update']
    elif task.status == 'COMPLETED':
        message = 'The work was delivered and the handoff is complete.'
    else:
        return
    TaskActivity.objects.get_or_create(task=task, author=task.assigned_to.user, kind='COMMENT', message=message)
