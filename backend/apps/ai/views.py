from rest_framework import status
from rest_framework.decorators import api_view, permission_classes, throttle_classes
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from .ai_service import AIService, AssistantConfigurationError, TOOLS, identity
from .models import AgentSettings, ChatMessage
from rest_framework.throttling import UserRateThrottle
from django.shortcuts import get_object_or_404
import logging
from .models import Conversation
from .network import track_activity
from .streaming import stream_response

logger = logging.getLogger(__name__)


def conversation_data(item):
    return {'id': item.id, 'title': item.title, 'updated_at': item.updated_at}


def message_data(item):
    return {'id': item.id, 'message': item.message, 'response': item.response, 'sources': item.sources, 'stages': item.stages, 'timestamp': item.timestamp}


@api_view(['GET', 'POST'])
@permission_classes([IsAuthenticated])
def conversations(request):
    if request.method == 'POST':
        title = request.data.get('title', 'New chat')
        if not isinstance(title, str) or not title.strip() or len(title.strip()) > 120:
            return Response({'detail': 'Enter a title of up to 120 characters.'}, status=400)
        item = Conversation.objects.create(user=request.user, title=title.strip())
        return Response(conversation_data(item), status=201)
    return Response([conversation_data(item) for item in Conversation.objects.filter(user=request.user)])


@api_view(['GET', 'PATCH', 'DELETE'])
@permission_classes([IsAuthenticated])
def conversation_detail(request, pk):
    item = get_object_or_404(Conversation, pk=pk, user=request.user)
    if request.method == 'DELETE':
        item.delete()
        return Response(status=204)
    if request.method == 'PATCH':
        title = request.data.get('title')
        if not isinstance(title, str) or not title.strip() or len(title.strip()) > 120:
            return Response({'detail': 'Enter a title of up to 120 characters.'}, status=400)
        item.title = title.strip()
        item.save(update_fields=['title', 'updated_at'])
        return Response(conversation_data(item))
    return Response({**conversation_data(item), 'messages': [message_data(m) for m in item.messages.order_by('timestamp', 'id')]})


class AssistantRateThrottle(UserRateThrottle):
    scope = 'assistant'
    rate = '30/min'


@api_view(['GET', 'PATCH'])
@permission_classes([IsAuthenticated])
def agent_settings(request):
    if request.method == 'PATCH':
        name = request.data.get('name', '')
        if not isinstance(name, str) or len(name.strip()) > 80:
            return Response({'detail': 'Use a name of at most 80 characters.'}, status=400)
        AgentSettings.objects.update_or_create(user=request.user, defaults={'name': name.strip()})
    return Response(identity(request.user))


@api_view(['POST'])
@permission_classes([IsAuthenticated])
@throttle_classes([AssistantRateThrottle])
def chat_with_ai(request):
    message = request.data.get('message', '')
    if not isinstance(message, str) or not message.strip() or len(message) > 2000:
        return Response({'detail': 'Enter a message of up to 2000 characters.'}, status=400)
    conversation_id = request.data.get('conversation_id')
    if not isinstance(conversation_id, int) or isinstance(conversation_id, bool):
        return Response({'detail': 'Select a conversation.'}, status=400)
    conversation = get_object_or_404(Conversation, pk=conversation_id, user=request.user)
    previous = list(conversation.messages.order_by('-timestamp', '-id')[:10])
    history = [{'user': m.message, 'assistant': m.response} for m in reversed(previous)]
    def save(result, stages):
        saved = ChatMessage.objects.create(user=request.user, conversation=conversation, message=message.strip(),
                                           response=result['response'], sources=result['sources'], stages=stages)
        if conversation.title == 'New chat' and not previous:
            conversation.title = message.strip()[:120]
        conversation.save(update_fields=['title', 'updated_at'])
        return {**result, **message_data(saved), 'conversation': conversation_data(conversation)}

    if request.data.get('stream') is True:
        return stream_response(message.strip(), request.user, history, save)

    try:
        with track_activity(request.user, 'Personal assistant'):
            result = AIService().generate_reply(message.strip(), request.user, history)
    except AssistantConfigurationError as exc:
        return Response({'detail': str(exc)}, status=503)
    except Exception:
        logger.warning('Gemini request failed')
        return Response({'detail': 'The assistant is temporarily unavailable. Please try again.'}, status=502)
    return Response(save(result, []))


@api_view(['GET'])
@permission_classes([IsAuthenticated])
def get_chat_history(request):
    messages = ChatMessage.objects.filter(user=request.user).order_by('-timestamp', '-id')[:50]
    return Response([{'id': item.id, 'message': item.message, 'response': item.response, 'sources': item.sources, 'stages': item.stages, 'timestamp': item.timestamp} for item in reversed(list(messages))])


@api_view(['DELETE'])
@permission_classes([IsAuthenticated])
def clear_chat_history(request):
    ChatMessage.objects.filter(user=request.user).delete()
    return Response({'message': 'Chat history cleared'})


@api_view(['GET', 'POST'])
@permission_classes([IsAuthenticated])
@throttle_classes([AssistantRateThrottle])
def playground(request):
    if request.user.role not in ('ADMIN_HR', 'MANAGER'):
        return Response({'detail': 'Admin or manager access required.'}, status=403)
    if request.method == 'GET':
        return Response({'tools': [{'id': key, 'description': value} for key, value in TOOLS.items()], 'read_only': True})
    tool = request.data.get('tool')
    if tool not in TOOLS:
        return Response({'detail': 'Select an available operation.'}, status=400)
    with track_activity(request.user, 'Playground operation'):
        return Response(AIService().answer('', request.user, tool=tool))
