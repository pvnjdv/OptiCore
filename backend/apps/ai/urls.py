from django.urls import path
from . import message_views, views
from .page_metrics import page_metrics

app_name = 'ai'

urlpatterns = [
    path('page-metrics/', page_metrics),
    path('directory/', message_views.people_directory),
    path('message-threads/', message_views.threads),
    path('message-threads/<int:pk>/', message_views.thread_messages),
    path('agent-activity/', message_views.agent_activity),
    path('agent-activity/logs/', message_views.all_agent_logs),
    path('agent-activity/<int:pk>/logs/', message_views.agent_logs),
    path('settings/', views.agent_settings),
    path('playground/', views.playground),
    path('conversations/', views.conversations),
    path('conversations/<int:pk>/', views.conversation_detail),
    path('chat/', views.chat_with_ai, name='chat'),
    path('history/', views.get_chat_history, name='history'),
    path('clear/', views.clear_chat_history, name='clear'),
]
