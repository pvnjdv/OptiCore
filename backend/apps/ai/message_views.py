import logging
from datetime import timedelta

from django.db import transaction
from django.db.models import Count, Exists, OuterRef, Q, Subquery
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework.decorators import api_view, permission_classes, throttle_classes
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from .ai_service import AIService, AssistantConfigurationError
from .models import AgentActivity, MessageThread, ThreadMessage
from .network import directory, person_card, search_directory, track_activity
from .views import AssistantRateThrottle
from .streaming import stream_response

logger = logging.getLogger(__name__)


class MessageSendThrottle(AssistantRateThrottle):
    def allow_request(self, request, view):
        return request.method != 'POST' or super().allow_request(request, view)


def visible_threads(user):
    return MessageThread.objects.filter(
        Q(owner=user) | Q(kind=MessageThread.Kind.PEOPLE, partner=user)
    ).select_related('owner__employee__department', 'partner__employee__department',
                     'owner__agent_settings', 'partner__agent_settings')


def thread_card(thread, user):
    partner = thread.partner if thread.owner_id == user.pk else thread.owner
    return {'id': thread.pk, 'kind': thread.kind, 'partner': person_card(partner),
            'updated_at': thread.updated_at}


def message_card(message):
    return {'id': message.pk, 'sender': message.sender_id, 'text': message.text,
            'is_agent': message.is_agent, 'created_at': message.created_at}


@api_view(['GET'])
@permission_classes([IsAuthenticated])
def people_directory(request):
    matches = search_directory(directory(), request.query_params.get('q', ''))
    if request.query_params.get('kind') != MessageThread.Kind.AGENTS:
        matches = matches.exclude(pk=request.user.pk)
    return Response([person_card(person) for person in matches[:40]])


@api_view(['GET', 'POST'])
@permission_classes([IsAuthenticated])
def threads(request):
    if request.method == 'GET':
        kind = request.query_params.get('kind', MessageThread.Kind.PEOPLE)
        return Response([thread_card(thread, request.user)
                         for thread in visible_threads(request.user).filter(kind=kind)])
    kind = request.data.get('kind')
    partner_id = request.data.get('partner_id')
    if kind not in MessageThread.Kind.values or type(partner_id) is not int:
        return Response({'detail': 'Choose a person or agent.'}, status=400)
    partner = get_object_or_404(directory(), pk=partner_id)
    if kind == MessageThread.Kind.PEOPLE:
        if partner.pk == request.user.pk:
            return Response({'detail': 'Choose another person.'}, status=400)
        owner, other = sorted([request.user, partner], key=lambda person: person.pk)
    else:
        owner, other = request.user, partner
    thread, created = MessageThread.objects.get_or_create(kind=kind, owner=owner, partner=other)
    return Response(thread_card(thread, request.user), status=201 if created else 200)


@api_view(['GET', 'POST'])
@permission_classes([IsAuthenticated])
@throttle_classes([MessageSendThrottle])
def thread_messages(request, pk):
    thread = get_object_or_404(visible_threads(request.user), pk=pk)
    if request.method == 'GET':
        messages = thread.messages.order_by('-pk')
        before = request.query_params.get('before')
        if before:
            try:
                messages = messages.filter(pk__lt=int(before))
            except (ValueError, OverflowError):
                return Response({'detail': 'Invalid history cursor.'}, status=400)
        page = list(messages[:51])
        return Response({'messages': [message_card(item) for item in reversed(page[:50])],
                         'has_older': len(page) > 50})

    text = request.data.get('text')
    if not isinstance(text, str) or not text.strip() or len(text) > 2000:
        return Response({'detail': 'Enter a message of up to 2000 characters.'}, status=400)
    text = text.strip()
    recipient = thread.partner if thread.owner_id == request.user.pk else thread.owner
    if not directory().filter(pk=recipient.pk).exists():
        return Response({'detail': 'This contact is unavailable.'}, status=409)
    def save(reply, _stages=None):
        with transaction.atomic():
            sent = [ThreadMessage.objects.create(thread=thread, sender=request.user, text=text)]
            if reply is not None:
                sent.append(ThreadMessage.objects.create(thread=thread, sender=thread.partner,
                                                         text=reply['response'], is_agent=True))
            thread.save(update_fields=['updated_at'])
        return [message_card(message) for message in sent]

    reply = None
    if thread.kind == MessageThread.Kind.AGENTS:
        recent = list(thread.messages.order_by('-pk')[:20])
        history = [
            {'user': question.text, 'assistant': answer.text}
            for question, answer in zip(reversed(recent[1::2]), reversed(recent[::2]))
        ]
        if request.data.get('stream') is True:
            return stream_response(text, request.user, history, save, target=thread.partner)
        try:
            with track_activity(thread.partner, 'Agent conversation', requester=request.user):
                reply = AIService().generate_reply(text, request.user, history, target=thread.partner)
        except AssistantConfigurationError as error:
            return Response({'detail': str(error)}, status=503)
        except Exception:
            logger.warning('Agent conversation failed')
            return Response({'detail': 'The agent could not reply. Try again.'}, status=502)

    return Response(save(reply), status=201)


def monitor_scope(user):
    if user.role == 'ADMIN_HR':
        return Q()
    if user.role == 'MANAGER':
        return Q(pk=user.pk) | Q(employee__manager__user=user)
    return Q(pk=user.pk)


def agent_network_threads(user):
    monitored = directory().filter(monitor_scope(user)).values('pk')
    return MessageThread.objects.filter(
        kind=MessageThread.Kind.AGENTS,
        owner__in=directory(),
        partner__in=directory(),
    ).filter(
        Q(owner__in=monitored) | Q(partner__in=monitored),
        Exists(ThreadMessage.objects.filter(thread_id=OuterRef('pk'), is_agent=False)),
    )


@api_view(['GET'])
@permission_classes([IsAuthenticated])
def agent_activity(request):
    cutoff = timezone.now() - timedelta(minutes=2)
    latest = AgentActivity.objects.filter(agent_id=OuterRef('pk')).order_by('-pk')
    agents = directory().annotate(
        completed=Count('agent_activity', filter=Q(agent_activity__status='completed')),
        failed=Count('agent_activity', filter=Q(agent_activity__status='failed')),
        running=Count('agent_activity', filter=Q(agent_activity__status='running',
                                                 agent_activity__started_at__gte=cutoff)),
        latest_operation=Subquery(latest.values('operation')[:1]),
        latest_at=Subquery(latest.values('started_at')[:1]),
    )
    monitors = set(directory().filter(monitor_scope(request.user)).values_list('pk', flat=True))
    connections = {}
    kinds = {}

    def connect(first, second, kind):
        if first == second:
            return
        for source, target in ((first, second), (second, first)):
            connections.setdefault(source, set()).add(target)
            kinds.setdefault(source, {}).setdefault(target, set()).add(kind)

    for first, second in agent_network_threads(request.user).values_list('owner_id', 'partner_id'):
        connect(first, second, 'chat')
    exchanges = AgentActivity.objects.filter(
        Q(agent_id__in=monitors) | Q(requester_id__in=monitors),
        requester__isnull=False,
    )
    consultations = exchanges.filter(operation='Agent consultation', status='completed')
    active = exchanges.filter(status='running', started_at__gte=cutoff)
    for queryset, kind in ((consultations, 'consultation'), (active, 'live')):
        for first, second in queryset.values_list('requester_id', 'agent_id').distinct():
            connect(first, second, kind)
    cards = []
    for agent in agents.order_by('first_name', 'last_name', 'pk'):
        card = person_card(agent)
        card['connections'] = sorted(connections.get(agent.pk, ()))
        card['connection_kinds'] = {key: sorted(value) for key, value in kinds.get(agent.pk, {}).items()}
        if agent.pk in monitors:
            card['activity'] = {
                'completed': agent.completed, 'failed': agent.failed, 'running': agent.running,
                'latest_operation': agent.latest_operation, 'latest_at': agent.latest_at,
            }
        cards.append(card)
    return Response(cards)


@api_view(['GET'])
@permission_classes([IsAuthenticated])
def agent_logs(request, pk):
    agent = get_object_or_404(directory(), pk=pk)
    monitored = directory().filter(monitor_scope(request.user))
    if not monitored.filter(pk=pk).exists():
        # A requester can see the activity associated with their own consultations.
        visibility = Q(agent_id=pk, requester=request.user) | Q(agent=request.user, requester_id=pk)
    else:
        visibility = Q(agent_id=pk) | Q(requester_id=pk)
    rows = activity_rows().filter(visibility).order_by('-started_at', '-pk')[:75]
    return Response([activity_card(row) for row in rows])


def activity_rows():
    return AgentActivity.objects.select_related(
        'agent__employee__department', 'agent__agent_settings',
        'requester__employee__department', 'requester__agent_settings',
    )


def activity_card(row):
    return {
        'id': row.pk,
        'operation': row.operation,
        'status': row.status,
        'topic': row.topic,
        'started_at': row.started_at,
        'finished_at': row.finished_at,
        'agent': person_card(row.agent),
        'requester': person_card(row.requester) if row.requester_id else None,
    }


@api_view(['GET'])
@permission_classes([IsAuthenticated])
def all_agent_logs(request):
    if request.user.role != 'ADMIN_HR':
        return Response({'detail': 'Admin access required.'}, status=403)
    before = request.query_params.get('before')
    rows = activity_rows().order_by('-pk')
    if before:
        if not before.isascii() or not before.isdecimal() or len(before) > 18:
            return Response({'detail': 'Invalid log cursor.'}, status=400)
        rows = rows.filter(pk__lt=int(before))
    page = list(rows[:76])
    return Response({
        'logs': [activity_card(row) for row in page[:75]],
        'next': page[74].pk if len(page) > 75 else None,
    })
