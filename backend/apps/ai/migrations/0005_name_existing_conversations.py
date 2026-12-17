from django.db import migrations


def name_conversations(apps, schema_editor):
    Conversation = apps.get_model('ai', 'Conversation')
    Message = apps.get_model('ai', 'ChatMessage')
    database = schema_editor.connection.alias
    for conversation in Conversation.objects.using(database).filter(title__in=['New chat', 'Previous conversation']).iterator():
        first = Message.objects.using(database).filter(conversation_id=conversation.id).order_by('timestamp', 'id').first()
        if first and first.message.strip():
            conversation.title = ' '.join(first.message.split())[:120]
            conversation.save(using=database, update_fields=['title'])


class Migration(migrations.Migration):
    dependencies = [('ai', '0004_conversation_chatmessage_conversation')]
    operations = [migrations.RunPython(name_conversations, migrations.RunPython.noop)]
