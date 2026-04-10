#!/usr/bin/env python
"""
Test script for Performance Prediction API endpoint
Tests the /api/v1/performance/predict/ endpoint

This script demonstrates how to use the Performance Prediction API
to get predicted performance scores for employees.
"""

import os
import sys
import django
import json

# Setup Django
os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'hrms.settings')
sys.path.insert(0, '/home/sakshi/vsCode/MajorProject/backend')
django.setup()

from rest_framework.test import APIClient
from django.contrib.auth import get_user_model
from apps.performance.views import PerformancePredictionView

# Get the correct User model
User = get_user_model()

# Create a test user
user, created = User.objects.get_or_create(username='test_user', defaults={'email': 'test@example.com'})
print(f"Test user: {user.username} (created: {created})")

# Create API client
client = APIClient()
client.force_authenticate(user=user)

print("\n" + "="*80)
print("TESTING PERFORMANCE PREDICTION API")
print("="*80)

# Test data (example employee features)
test_cases = [
    {
        'name': 'High Performer',
        'data': {
            'experience': 15.0,
            'skill_level': 4.5,
            'training_hours': 300,
            'project_delivery_rate': 95.0,
            'code_quality_score': 85.0,
            'team_collaboration': 4.5,
            'manager_rating': 4.8,
            'attendance_rate': 95.0,
            'innovation_score': 18,
            'customer_satisfaction': 4.5,
        }
    },
    {
        'name': 'Average Performer',
        'data': {
            'experience': 8.0,
            'skill_level': 3.0,
            'training_hours': 150,
            'project_delivery_rate': 75.0,
            'code_quality_score': 65.0,
            'team_collaboration': 3.0,
            'manager_rating': 3.0,
            'attendance_rate': 85.0,
            'innovation_score': 8,
            'customer_satisfaction': 3.0,
        }
    },
    {
        'name': 'Needs Improvement',
        'data': {
            'experience': 3.0,
            'skill_level': 2.0,
            'training_hours': 50,
            'project_delivery_rate': 50.0,
            'code_quality_score': 40.0,
            'team_collaboration': 1.5,
            'manager_rating': 1.5,
            'attendance_rate': 70.0,
            'innovation_score': 2,
            'customer_satisfaction': 1.5,
        }
    }
]

# Test each case
for test_case in test_cases:
    print(f"\n{'='*80}")
    print(f"TEST: {test_case['name']}")
    print(f"{'='*80}")
    print(f"\nInput Features:")
    for key, value in test_case['data'].items():
        print(f"  {key}: {value}")
    
    # Make API request
    response = client.post(
        '/api/v1/performance/predict/',
        test_case['data'],
        format='json'
    )
    
    print(f"\nResponse Status: {response.status_code}")
    
    if response.status_code == 200:
        result = response.json()
        print(f"\n✅ Prediction Successfully Generated!")
        print(f"\n📊 Results:")
        print(f"  Predicted Performance Score: {result['predicted_performance_score']:.2f}/5.00")
        print(f"  Performance Level: {result['performance_level']}")
        print(f"  Confidence: {result['prediction_confidence']:.1%}")
        
        print(f"\n🔝 Top Contributing Features:")
        for i, feature in enumerate(result['top_features'], 1):
            print(f"  {i}. {feature['feature']}: {feature['importance']:.1%}")
        
        print(f"\n📈 Model Information:")
        for key, value in result['model_info'].items():
            print(f"  {key}: {value}")
    else:
        print(f"❌ Error: {response.content}")

print(f"\n{'='*80}")
print("✅ TEST COMPLETE")
print(f"{'='*80}\n")
