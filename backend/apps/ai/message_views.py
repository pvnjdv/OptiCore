import logging
from datetime import timedelta

from django.db import transaction
from django.db.models import Count, OuterRef, Q, Subquery
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework.decorators import api_view, permission_classes, throttle_classes
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from .ai_service import AIService, AssistantConfigurationError
from .models import AgentActivity, MessageThread, ThreadMessage
from .network import directory, person_card, search_directory, track_activity
from .views import AssistantRateThrottle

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
    reply = None
    if thread.kind == MessageThread.Kind.AGENTS:
        recent = list(thread.messages.order_by('-pk')[:20])
        history = [
            {'user': question.text, 'assistant': answer.text}
            for question, answer in zip(reversed(recent[1::2]), reversed(recent[::2]))
        ]
        try:
            with track_activity(thread.partner, 'Agent conversation'):
                reply = AIService().generate_reply(text, request.user, history, target=thread.partner)
        except AssistantConfigurationError as error:
            return Response({'detail': str(error)}, status=503)
        except Exception:
            logger.warning('Agent conversation failed')
            return Response({'detail': 'The agent could not reply. Try again.'}, status=502)

    with transaction.atomic():
        sent = [ThreadMessage.objects.create(thread=thread, sender=request.user, text=text)]
        if reply is not None:
            sent.append(ThreadMessage.objects.create(thread=thread, sender=thread.partner,
                                                     text=reply['response'], is_agent=True))
        thread.save(update_fields=['updated_at'])
    return Response([message_card(message) for message in sent], status=201)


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
    can_monitor_all = request.user.role == 'ADMIN_HR'
    cards = []
    for agent in agents.order_by('first_name', 'last_name', 'pk'):
        card = person_card(agent)
        employee = getattr(agent, 'employee', None)
        can_monitor = (can_monitor_all or agent.pk == request.user.pk
                       or (request.user.role == 'MANAGER' and employee is not None
                           and employee.manager_id == getattr(getattr(request.user, 'employee', None), 'pk', None)
                           and employee.manager_id is not None))
        if can_monitor:
            card['activity'] = {
                'completed': agent.completed, 'failed': agent.failed, 'running': agent.running,
                'latest_operation': agent.latest_operation, 'latest_at': agent.latest_at,
            }
        cards.append(card)
    return Response(cards)
