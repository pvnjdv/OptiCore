import logging

import joblib
import numpy as np
import pandas as pd
from django.conf import settings
from rest_framework.exceptions import APIException

logger = logging.getLogger(__name__)

FEATURES = {
    'experience': 'Experience',
    'skill_level': 'SkillLevel',
    'training_hours': 'TrainingHours',
    'project_delivery_rate': 'ProjectDeliveryRate',
    'code_quality_score': 'CodeQualityScore',
    'team_collaboration': 'TeamCollaboration',
    'manager_rating': 'ManagerRating',
    'attendance_rate': 'AttendanceRate',
    'innovation_score': 'InnovationScore',
    'customer_satisfaction': 'CustomerSatisfaction',
}
FOLLOW_UP_SCORE = 3.0
HIGH_SCORE = 3.5
PERFORMANCE_LEVELS = [(2.0, 'Needs Improvement'), (FOLLOW_UP_SCORE, 'Below Average'),
                      (HIGH_SCORE, 'Average'), (4.5, 'Above Average')]


class PredictionUnavailable(APIException):
    status_code = 503
    default_detail = 'The sample performance model is unavailable.'


def predict(samples):
    frame = pd.DataFrame(samples, columns=FEATURES.keys()).rename(columns=FEATURES)
    try:
        model_path = settings.BASE_DIR / 'models' / 'best_performance_model.pkl'
        preprocessor_path = model_path.with_name('best_performance_model_preprocessor.pkl')
        model = joblib.load(model_path)
        preprocessor = joblib.load(preprocessor_path)
        scores = np.asarray(model.predict(preprocessor.transform(frame)), dtype=float)
        if scores.shape != (len(frame),) or not np.isfinite(scores).all():
            raise ValueError('The model did not return one finite score per sample.')
        weights = np.asarray(getattr(model, 'coef_', getattr(model, 'feature_importances_', []))).ravel()
        if weights.size != len(FEATURES) or not np.isfinite(weights).all():
            weights = np.zeros(len(FEATURES))
    except Exception as exc:
        logger.warning('Sample performance prediction failed', exc_info=True)
        raise PredictionUnavailable() from exc

    absolute_weights = np.abs(weights)
    total_weight = absolute_weights.sum()
    ranked = np.argsort(-absolute_weights)[:5] if total_weight else []
    results = []
    for row, raw_score in zip(frame.itertuples(index=False, name=None), scores):
        score = round(float(np.clip(raw_score, 1.0, 5.0)), 2)
        level = next((label for limit, label in PERFORMANCE_LEVELS if score < limit), 'Excellent')
        results.append({
            'predicted_performance_score': score,
            'prediction_confidence': None,
            'performance_level': level,
            'top_features': [
                {'feature': frame.columns[index], 'importance': float(absolute_weights[index] / total_weight),
                 'value': float(row[index])}
                for index in ranked
            ],
            'model_info': {'model_name': type(model).__name__, 'training_data': 'synthetic'},
        })
    return results
