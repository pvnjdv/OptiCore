from django.db import models
from django.contrib.auth import get_user_model

User = get_user_model()
class Conversation(models.Model):
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name='assistant_conversations')
    title = models.CharField(max_length=120, default='New chat')
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['-updated_at', '-id']


# model to store conversation history
class ChatMessage(models.Model):
    """Model to store chat messages for conversation history"""
    user = models.ForeignKey(User, on_delete=models.CASCADE)
    conversation = models.ForeignKey(Conversation, on_delete=models.CASCADE, related_name='messages', null=True)
    message = models.TextField()
    response = models.TextField()
    timestamp = models.DateTimeField(auto_now_add=True)
    is_ai_response = models.BooleanField(default=True)
    sources = models.JSONField(default=list, blank=True)
    stages = models.JSONField(default=list, blank=True)

    class Meta:
        ordering = ['-timestamp']

    def __str__(self):
        return f"{self.user.email}: {self.message[:50]}..."


class AgentSettings(models.Model):
    user = models.OneToOneField(User, on_delete=models.CASCADE, related_name='agent_settings')
    name = models.CharField(max_length=80, blank=True)


class MessageThread(models.Model):
    class Kind(models.TextChoices):
        PEOPLE = 'people', 'People'
        AGENTS = 'agents', 'Agents'

    kind = models.CharField(max_length=8, choices=Kind.choices)
    owner = models.ForeignKey(User, on_delete=models.CASCADE, related_name='+')
    partner = models.ForeignKey(User, on_delete=models.CASCADE, related_name='+')
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=['kind', 'owner', 'partner'], name='unique_message_thread'),
        ]
        ordering = ['-updated_at', '-pk']


class ThreadMessage(models.Model):
    thread = models.ForeignKey(MessageThread, on_delete=models.CASCADE, related_name='messages')
    sender = models.ForeignKey(User, on_delete=models.CASCADE, related_name='+')
    text = models.TextField()
    is_agent = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)


class AgentActivity(models.Model):
    agent = models.ForeignKey(User, on_delete=models.CASCADE, related_name='agent_activity')
    requester = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, related_name='+')
    operation = models.CharField(max_length=32)
    topic = models.CharField(max_length=32, blank=True)
    status = models.CharField(max_length=12, default='running')
    started_at = models.DateTimeField(auto_now_add=True)
    finished_at = models.DateTimeField(null=True, blank=True)
