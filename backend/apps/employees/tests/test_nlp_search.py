from django.test import SimpleTestCase
import os
import sys
import types

from apps.employees.nlp_search import parse_nl_query


class NLPSearchTests(SimpleTestCase):
    def test_rule_based_parse(self):
        q = "Find Python developers with 3+ years experience and ML projects"
        res = parse_nl_query(q)
        self.assertIsInstance(res, dict)
        # skills should at least contain Python (rule-based may find it)
        skills = [s.lower() for s in (res.get('skills') or [])]
        self.assertTrue(any('python' in s for s in skills) or res.get('role') is not None)
        self.assertIsNotNone(res.get('experience'))
        self.assertEqual(res['experience']['min'], 3)

    def test_llm_parse_mocked(self):
        # Mock OPENAI_API_KEY and a fake openai module
        os.environ['OPENAI_API_KEY'] = 'test'
        fake_openai = types.SimpleNamespace()

        class ChatComp:
            @staticmethod
            def create(*args, **kwargs):
                return {
                    'choices': [
                        {'message': {'content': '{"skills": ["Python", "Machine Learning"], "experience": {"min": 2}, "role": "developer", "projects": ["ML"]}'}}
                    ]
                }

        fake_openai.ChatCompletion = ChatComp
        sys.modules['openai'] = fake_openai

        try:
            res = parse_nl_query('Find Python developers with ML experience')
            self.assertIsInstance(res, dict)
            skills = [s.lower() for s in (res.get('skills') or [])]
            self.assertTrue('python' in ' '.join(skills) or any('python' in s for s in skills))
            self.assertEqual(res.get('experience', {}).get('min'), 2)
            self.assertEqual(res.get('role'), 'developer')
        finally:
            # cleanup
            del os.environ['OPENAI_API_KEY']
            sys.modules.pop('openai', None)
