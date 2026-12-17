"""Populate the stub workspace's People and Agents inboxes."""
from django.utils import timezone

from apps.ai.models import AgentActivity, MessageThread, ThreadMessage


def seed_thread(kind, first, second, exchange, started_at):
    if not exchange:
        return
    owner, partner = (
        sorted((first, second), key=lambda user: user.pk)
        if kind == MessageThread.Kind.PEOPLE else (first, second)
    )
    thread, created = MessageThread.objects.get_or_create(kind=kind, owner=owner, partner=partner)
    if not created:
        return
    is_agent = kind == MessageThread.Kind.AGENTS
    for index, text in enumerate(exchange):
        sender = first if index % 2 == 0 else second
        reply = is_agent and index % 2 == 1
        timestamp = started_at + timezone.timedelta(minutes=index * 3)
        message = ThreadMessage.objects.create(thread=thread, sender=sender, text=text, is_agent=reply)
        ThreadMessage.objects.filter(pk=message.pk).update(created_at=timestamp)
        if reply:
            activity = AgentActivity.objects.create(agent=second, requester=first, operation='Agent conversation',
                                                    status='completed', finished_at=timestamp)
            AgentActivity.objects.filter(pk=activity.pk).update(started_at=timestamp - timezone.timedelta(seconds=2))
    MessageThread.objects.filter(pk=thread.pk).update(updated_at=timestamp)


def seed_messages(exchanges, admin, managers, employees):
    if not exchanges:
        return
    people = MessageThread.Kind.PEOPLE
    agents = MessageThread.Kind.AGENTS
    now = timezone.now()

    def add(kind, first, second, scenario, offset):
        seed_thread(kind, first, second, exchanges[scenario], now - timezone.timedelta(hours=offset))

    for index, employee in enumerate(employees):
        add(people, employee.manager.user, employee.user, 'team_check_in', 4 + index)
        add(agents, employee.user, employee.manager.user, 'meet_manager_agent', 2 + index)

    for index, manager in enumerate(managers.values()):
        teammate = next((employee for employee in employees if employee.manager_id == manager.pk), None)
        if teammate:
            add(agents, manager.user, teammate.user, 'team_agent_check_in', 2 + index)
        if admin:
            add(people, admin, manager.user, 'hr_check_in', 1 + index)
            add(agents, admin, manager.user, 'meet_manager_agent', 1 + index)
            add(agents, manager.user, admin, 'ask_hr_agent', 3 + index)

    for first, second in zip(employees[::2], employees[1::2]):
        add(people, first.user, second.user, 'peer_handoff', 3)
