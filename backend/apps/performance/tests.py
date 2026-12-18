import json
import warnings
from datetime import date

from django.conf import settings
from django.test import TestCase, override_settings
from rest_framework.test import APIClient
from sklearn.exceptions import InconsistentVersionWarning

from apps.authentication.models import User
from apps.employees.models import Employee


class SamplePerformanceTests(TestCase):
    indicators_url = '/api/v1/performance/sample-indicators/'
    predict_url = '/api/v1/performance/predict/'

    def setUp(self):
        self.client = APIClient()
        self.admin = User.objects.create_user(email='admin@example.com', role='ADMIN_HR')
        self.client.force_authenticate(self.admin)

    @override_settings(USE_STUB=False)
    def test_predictions_are_disabled_in_normal_workspace(self):
        self.assertEqual(self.client.get(self.indicators_url).data, {'enabled': False})
        self.assertEqual(self.client.post(self.indicators_url).status_code, 403)
        self.assertEqual(self.client.post(self.predict_url).status_code, 403)

    @override_settings(USE_STUB=True, STUB_DATA_LINK='stub/data.json')
    def test_model_scores_all_seeded_profiles_and_excludes_unmatched_employees(self):
        data = json.loads((settings.BASE_DIR / 'stub/data.json').read_text())
        sample = data['employees'][0]
        excellent_sample = data['employees'][12]
        seeded = {}
        for group, role in [('employees', 'EMPLOYEE'), ('managers', 'MANAGER')]:
            for profile in data[group]:
                seeded[profile['email']] = Employee.objects.create(
                    user=User.objects.create_user(email=profile['email'], role=role),
                    employee_id=profile['employee_id'], position=profile['position'],
                    hire_date=date(2025, 1, 1), salary=profile['salary'],
                )
        employee = seeded[sample['email']]
        excellent_employee = seeded[excellent_sample['email']]
        another = User.objects.create_user(email='not-sampled@example.com', role='EMPLOYEE')
        Employee.objects.create(user=another, employee_id='E-CUSTOM', position='Developer',
                                hire_date=date(2025, 1, 1), salary=50000)
        with warnings.catch_warnings():
            warnings.simplefilter('ignore', InconsistentVersionWarning)
            single = self.client.post(self.predict_url, data['performance_model_inputs'][sample['email']], format='json')
            batch = self.client.post(self.indicators_url)
        self.assertEqual(single.status_code, 200, single.data)
        self.assertIsNone(single.data['prediction_confidence'])
        self.assertEqual(len(single.data['top_features']), 5)
        score = single.data['predicted_performance_score']
        self.assertGreaterEqual(score, 1)
        self.assertLessEqual(score, 5)
        self.assertEqual(batch.status_code, 200, batch.data)
        by_employee = {indicator['employee_id']: indicator for indicator in batch.data['employees']}
        self.assertEqual(set(by_employee), {person.pk for person in seeded.values()})
        self.assertEqual(set(data['performance_model_inputs']), set(seeded))
        self.assertEqual({indicator['label'] for indicator in by_employee.values()},
                         {'Poor performance', 'Average', 'Above average', 'Excellent'})
        self.assertEqual(by_employee[employee.pk], {
            'employee_id': employee.pk, 'employee_code': employee.employee_id, 'name': employee.employee_id,
            'department': '', 'score': score, 'needs_review': True, 'label': 'Poor performance',
        })
        self.assertLess(score, batch.data['threshold'])
        excellent = by_employee[excellent_employee.pk]
        self.assertEqual(excellent['label'], 'Excellent')
        self.assertFalse(excellent['needs_review'])
        self.assertGreaterEqual(excellent['score'], batch.data['high_threshold'])
        self.client.force_authenticate(employee.user)
        self.assertEqual(self.client.post(self.indicators_url).status_code, 403)
