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

    class Meta:
        ordering = ['-timestamp']

    def __str__(self):
        return f"{self.user.email}: {self.message[:50]}..."


class AgentSettings(models.Model):
    user = models.OneToOneField(User, on_delete=models.CASCADE, related_name='agent_settings')
    name = models.CharField(max_length=80, blank=True)
