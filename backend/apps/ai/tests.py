from django.test import TestCase, override_settings
from unittest.mock import patch, MagicMock
from .ai_service import AIService
from django.utils import timezone
from rest_framework.test import APIClient
from apps.authentication.models import User
from apps.employees.models import Employee
from apps.projects.models import Project, Task
from .models import ChatMessage
from .workspace import Workspace


class AssistantTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        def person(email, role, number, manager=None):
            user = User.objects.create_user(email=email, password='password', role=role, first_name=number, is_approved=True, approval_status='APPROVED')
            return Employee.objects.create(user=user, employee_id=number, manager=manager, position=role, hire_date=timezone.localdate(), salary=1000)
        self.manager = person('manager@example.test', 'MANAGER', 'M1')
        self.worker = person('employee@example.test', 'EMPLOYEE', 'E1', self.manager)
        self.outsider = person('other@example.test', 'EMPLOYEE', 'E2')
        self.admin = User.objects.create_user(email='admin@example.test', password='password', role='ADMIN_HR')
        project = Project.objects.create(name='Project', manager=self.manager, start_date=timezone.localdate())
        Task.objects.create(title='Visible work', assigned_to=self.worker, created_by=self.manager, project=project)
        Task.objects.create(title='Private other work', assigned_to=self.outsider, created_by=self.manager, project=project)

    def chat(self, message):
        conversation = self.client.post('/api/v1/ai/conversations/').data
        with patch.object(AIService, 'generate_reply', lambda service, query, user, history: service.answer(query, user)):
            return self.client.post('/api/v1/ai/chat/', {'message': message, 'conversation_id': conversation['id']}, format='json')

    def test_personal_name_never_changes_owner(self):
        self.client.force_authenticate(self.worker.user)
        self.assertEqual(self.client.get('/api/v1/ai/settings/').data['name'], 'E1 Agent')
        self.assertEqual(self.client.patch('/api/v1/ai/settings/', {'name': 'My Helper'}).status_code, 200)
        result = self.chat('Whose agent are you?').data
        self.assertIn('My Helper', result['response'])
        self.assertIn('E1', result['response'])
        self.client.force_authenticate(self.outsider.user)
        self.assertEqual(self.client.get('/api/v1/ai/settings/').data['name'], 'E2 Agent')
        self.assertEqual(len(self.client.get('/api/v1/ai/history/').data), 0)
        self.client.force_authenticate(self.admin)
        self.assertEqual(self.client.get('/api/v1/ai/settings/').data['name'], 'OptiCore Assist')

    def test_scoped_tasks_and_playground(self):
        for user in [self.worker.user, self.manager.user]:
            self.client.force_authenticate(user)
            result = self.chat('Show tasks').data
            self.assertIn('Visible work', result['response'])
            self.assertNotIn('Private other work', result['response'])
        self.assertEqual(self.client.post('/api/v1/ai/playground/', {'tool': 'tasks'}).status_code, 200)
        self.assertEqual(Task.objects.count(), 2)
        self.client.force_authenticate(self.worker.user)
        self.assertEqual(self.client.get('/api/v1/ai/playground/').status_code, 403)
        self.assertEqual(self.client.post('/api/v1/ai/chat/', {'message': ['invalid']}, format='json').status_code, 400)
        self.client.force_authenticate(self.admin)
        result = self.chat('Show tasks').data
        self.assertIn('Private other work', result['response'])

    def test_draft_summary_keeps_sources_and_does_not_write_tasks(self):
        self.client.force_authenticate(self.admin)
        result = self.chat('Draft a report').data
        self.assertEqual(result['tool'], 'draft_report')
        self.assertIn('Draft workspace summary', result['response'])
        history = self.client.get('/api/v1/ai/history/').data
        self.assertEqual(history[0]['sources'], result['sources'])
        self.assertEqual(Task.objects.count(), 2)

    def test_conversations_are_private_and_can_be_renamed_deleted(self):
        self.client.force_authenticate(self.worker.user)
        chat = self.client.post('/api/v1/ai/conversations/').data
        url = f"/api/v1/ai/conversations/{chat['id']}/"
        self.assertEqual(self.client.patch(url, {'title': 'Work'}, format='json').data['title'], 'Work')
        self.client.force_authenticate(self.outsider.user)
        self.assertEqual(self.client.get(url).status_code, 404)
        self.assertEqual(self.client.delete(url).status_code, 404)
        self.client.force_authenticate(self.worker.user)
        self.assertEqual(self.client.delete(url).status_code, 204)

    def test_first_message_title_is_kept_after_reply_and_rename(self):
        self.client.force_authenticate(self.worker.user)
        chat = self.client.post('/api/v1/ai/conversations/', {'title': 'First question'}, format='json').data
        self.assertEqual(chat['title'], 'First question')
        url = f"/api/v1/ai/conversations/{chat['id']}/"
        self.client.patch(url, {'title': 'My chosen title'}, format='json')
        with patch.object(AIService, 'generate_reply', return_value={'response': 'Hello', 'sources': []}):
            response = self.client.post('/api/v1/ai/chat/', {'conversation_id': chat['id'], 'message': 'First question'}, format='json')
        self.assertEqual(response.data['conversation']['title'], 'My chosen title')
        self.assertEqual(self.client.get(url).data['title'], 'My chosen title')

    @patch.dict('os.environ', {'GEMINI_API_KEY': 'test-key', 'GEMINI_MODEL': 'test-model'})
    @patch('google.genai.Client')
    def test_gemini_receives_only_scoped_summary_and_history(self, client):
        client.return_value.models.generate_content.return_value.text = 'Generated answer'
        self.client.force_authenticate(self.worker.user)
        chat = self.client.post('/api/v1/ai/conversations/').data
        payload = {'conversation_id': chat['id'], 'message': 'Show tasks'}
        result = self.client.post('/api/v1/ai/chat/', payload, format='json')
        self.assertEqual(result.data['response'], 'Generated answer')
        prompt = client.return_value.models.generate_content.call_args.kwargs['contents']
        self.assertIn('Visible work', prompt)
        self.assertNotIn('Private other work', prompt)
        self.client.post('/api/v1/ai/chat/', payload, format='json')
        prompt = client.return_value.models.generate_content.call_args.kwargs['contents']
        self.assertIn('Generated answer', prompt)

    @patch.dict('os.environ', {'GEMINI_API_KEY': ''})
    def test_missing_key_returns_error_without_saving_message(self):
        self.client.force_authenticate(self.worker.user)
        chat = self.client.post('/api/v1/ai/conversations/').data
        result = self.client.post('/api/v1/ai/chat/', {'conversation_id': chat['id'], 'message': 'Hello'}, format='json')
        self.assertEqual(result.status_code, 503)
        self.assertEqual(ChatMessage.objects.count(), 0)

    def test_workspace_catalog_respects_roles(self):
        admin = Workspace(self.admin)
        manager = Workspace(self.manager.user)
        employee = Workspace(self.outsider.user)
        for dataset in admin.datasets:
            with self.subTest(dataset=dataset):
                self.assertIn('rows', admin.read_workspace(dataset, search='test'))
        self.assertEqual(admin.read_workspace('tasks')['total'], 2)
        self.assertEqual(manager.read_workspace('tasks')['total'], 1)
        self.assertEqual(manager.read_workspace('employees', 'E2')['total'], 0)
        self.assertEqual(employee.read_workspace('employees')['total'], 1)
        self.assertIn('error', manager.read_workspace('payroll_runs'))

    def test_people_threads_are_shared_only_with_both_participants(self):
        url = '/api/v1/ai/message-threads/'
        self.client.force_authenticate(self.worker.user)
        thread = self.client.post(url, {'kind': 'people', 'partner_id': self.manager.user_id}, format='json').data
        detail = f"{url}{thread['id']}/"
        self.assertEqual(self.client.post(detail, {'text': 'Ready for review'}).status_code, 201)

        self.client.force_authenticate(self.manager.user)
        reverse = self.client.post(url, {'kind': 'people', 'partner_id': self.worker.user_id}, format='json')
        self.assertEqual(reverse.data['id'], thread['id'])
        self.assertEqual(self.client.get(detail).data['messages'][0]['text'], 'Ready for review')

        self.client.force_authenticate(self.outsider.user)
        self.assertEqual(self.client.get(detail).status_code, 404)

    def test_agent_chat_preserves_identity_and_reports_activity(self):
        url = '/api/v1/ai/message-threads/'
        self.client.force_authenticate(self.worker.user)
        thread = self.client.post(url, {'kind': 'agents', 'partner_id': self.manager.user_id}, format='json').data
        detail = f"{url}{thread['id']}/"
        result = self.client.post(detail, {'text': 'Whose agent are you?'})
        self.assertEqual(result.status_code, 201)
        self.assertIn('M1', result.data[1]['text'])
        self.assertTrue(result.data[1]['is_agent'])

        self.client.force_authenticate(self.manager.user)
        self.assertEqual(self.client.get(detail).status_code, 404)
        tiles = self.client.get('/api/v1/ai/agent-activity/').data
        mine = next(tile for tile in tiles if tile['id'] == self.manager.user_id)
        outsider = next(tile for tile in tiles if tile['id'] == self.outsider.user_id)
        self.assertEqual(mine['activity']['completed'], 1)
        self.assertNotIn('activity', outsider)

    def test_agent_lookup_preserves_requester_scope(self):
        from .network import AgentNetwork

        result = AgentNetwork(self.manager.user).ask_coworker_agent(self.worker.user_id, 'tasks')
        self.assertEqual(result['tasks'][0]['title'], 'Visible work')
        result = AgentNetwork(self.manager.user).ask_coworker_agent(self.outsider.user_id, 'tasks')
        self.assertEqual(result['tasks'], [])
        result = AgentNetwork(self.worker.user).ask_coworker_agent(self.outsider.user_id, 'tasks')
        self.assertEqual(result['visible_record_count'], 0)

    @patch.dict('os.environ', {'GEMINI_API_KEY': 'test-key'})
    @patch('google.genai.Client')
    def test_agent_consultation_appears_in_inbox_and_scoped_logs(self, gemini):
        from types import SimpleNamespace

        def consult(*, config, **kwargs):
            tool = next(tool for tool in config.tools if tool.__name__ == 'ask_coworker_agent')
            result = tool(self.worker.user_id, 'tasks')
            return SimpleNamespace(text=result['tasks'][0]['title'])

        gemini.return_value.models.generate_content.side_effect = consult
        self.client.force_authenticate(self.manager.user)
        chat = self.client.post('/api/v1/ai/conversations/').data
        reply = self.client.post('/api/v1/ai/chat/', {
            'conversation_id': chat['id'], 'message': 'Ask E1 Agent about their tasks',
        }, format='json')
        self.assertEqual(reply.data['response'], 'Visible work')
        threads = self.client.get('/api/v1/ai/message-threads/?kind=agents').data
        self.assertEqual(len(threads), 1)
        messages = self.client.get(f"/api/v1/ai/message-threads/{threads[0]['id']}/").data['messages']
        self.assertEqual([item['sender'] for item in messages], [self.manager.user_id, self.worker.user_id])
        self.assertTrue(all(item['is_agent'] for item in messages))
        self.assertIn('Visible work', messages[1]['text'])
        self.assertNotIn('Private other work', messages[1]['text'])

        log_path = f'/api/v1/ai/agent-activity/{self.worker.user_id}/logs/'
        self.assertEqual(self.client.get(log_path).data[0]['requester']['id'], self.manager.user_id)
        graph = self.client.get('/api/v1/ai/agent-activity/').data
        manager = next(agent for agent in graph if agent['id'] == self.manager.user_id)
        self.assertIn(self.worker.user_id, manager['connections'])

        self.client.force_authenticate(self.outsider.user)
        self.assertEqual(self.client.get(log_path).data, [])
        graph = self.client.get('/api/v1/ai/agent-activity/').data
        manager = next(agent for agent in graph if agent['id'] == self.manager.user_id)
        self.assertEqual(manager['connections'], [])

    def test_page_metrics_use_the_requesters_workspace_scope(self):
        Task.objects.update(status='COMPLETED')
        url = '/api/v1/ai/page-metrics/?section=tasks'
        for user, expected in ((self.admin, 2), (self.manager.user, 1), (self.worker.user, 1)):
            self.client.force_authenticate(user)
            records = self.client.get(url).data
            counts = {item['label']: item['value'] for item in records}
            self.assertEqual(counts['Completed tasks'], expected)

    @patch.dict('os.environ', {'GEMINI_API_KEY': 'test-key'})
    @patch('google.genai.Client')
    def test_assistant_stream_reports_real_tool_steps_and_saves_reply(self, provider):
        import json
        from google.genai import types

        def chunk(part, finish=None):
            return types.GenerateContentResponse(candidates=[
                types.Candidate(content=types.Content(role='model', parts=[part]), finish_reason=finish)
            ])

        function = types.Part.from_function_call(
            name='ask_coworker_agent', args={'agent_id': self.worker.user_id, 'topic': 'tasks'},
        )
        provider.return_value.models.generate_content_stream.side_effect = [
            iter([chunk(function, 'STOP')]),
            iter([chunk(types.Part(text='Hidden text', thought=True)), chunk(types.Part(text='Visible ')),
                  chunk(types.Part(text='work'), 'STOP')]),
        ]
        self.client.force_authenticate(self.manager.user)
        chat = self.client.post('/api/v1/ai/conversations/').data
        reply = self.client.post('/api/v1/ai/chat/', {
            'conversation_id': chat['id'], 'message': 'Ask E1 Agent about tasks', 'stream': True,
        }, format='json')
        events = [json.loads(line) for line in reply.streaming_content]
        self.assertEqual([event['label'] for event in events if event['type'] == 'stage'],
                         ['Thinking', 'Consulting another agent', 'Responding'])
        self.assertEqual([event['text'] for event in events if event['type'] == 'delta'], ['Visible ', 'work'])
        self.assertEqual(events[-1]['type'], 'done')
        self.assertEqual(ChatMessage.objects.get(conversation_id=chat['id']).response, 'Visible work')

    @patch.dict('os.environ', {'GEMINI_API_KEY': 'test-key'})
    @patch('google.genai.Client')
    def test_stream_can_use_more_than_four_lookup_rounds(self, provider):
        from google.genai import types

        calls = [types.Part.from_function_call(name='read_page_metrics', args={'section': 'tasks'})
                 for _ in range(9)]
        lookup = types.GenerateContentResponse(candidates=[
            types.Candidate(content=types.Content(role='model', parts=calls), finish_reason='STOP'),
        ])
        final = types.GenerateContentResponse(candidates=[
            types.Candidate(content=types.Content(role='model', parts=[types.Part(text='Complete')]),
                            finish_reason='STOP'),
        ])
        stream = provider.return_value.models.generate_content_stream
        stream.side_effect = [iter([lookup]) for _ in range(6)] + [iter([final])]

        events = list(AIService().stream_reply('Summarize the records', self.admin, []))
        self.assertEqual(stream.call_count, 7)
        self.assertEqual(events[-1][1]['response'], 'Complete')

    def test_agent_thread_stream_and_admin_log_access(self):
        import json

        self.client.force_authenticate(self.manager.user)
        thread = self.client.post('/api/v1/ai/message-threads/', {
            'kind': 'agents', 'partner_id': self.worker.user_id,
        }, format='json').data
        reply = self.client.post(f"/api/v1/ai/message-threads/{thread['id']}/", {
            'text': 'Whose agent are you?', 'stream': True,
        }, format='json')
        events = [json.loads(line) for line in reply.streaming_content]
        self.assertEqual(events[-1]['type'], 'done')
        self.assertIn('E1', events[-1]['result'][1]['text'])

        url = '/api/v1/ai/agent-activity/logs/'
        self.assertEqual(self.client.get(url).status_code, 403)
        self.client.force_authenticate(self.admin)
        self.assertEqual(self.client.get(url).data['logs'][0]['operation'], 'Agent conversation')
