from rest_framework import status
from rest_framework.decorators import api_view, permission_classes, throttle_classes
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from .ai_service import AIService, TOOLS, identity
from .models import AgentSettings, ChatMessage
from rest_framework.throttling import UserRateThrottle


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
    result = AIService().answer(message.strip(), request.user)
    saved = ChatMessage.objects.create(user=request.user, message=message.strip(), response=result['response'], sources=result['sources'])
    return Response({**result, 'timestamp': saved.timestamp, 'message': message.strip()})


@api_view(['GET'])
@permission_classes([IsAuthenticated])
def get_chat_history(request):
    messages = ChatMessage.objects.filter(user=request.user).order_by('-timestamp', '-id')[:50]
    return Response([{'id': item.id, 'message': item.message, 'response': item.response, 'sources': item.sources, 'timestamp': item.timestamp} for item in reversed(list(messages))])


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
    return Response(AIService().answer('', request.user, tool=tool))
