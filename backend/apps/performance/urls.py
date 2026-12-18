from rest_framework.routers import DefaultRouter
from django.urls import path
from .views import GoalViewSet, ReviewViewSet, FeedbackViewSet, PerformancePredictionView, sample_performance_indicators

router = DefaultRouter()
router.register(r'goals', GoalViewSet, basename='goal')
router.register(r'reviews', ReviewViewSet, basename='review')
router.register(r'feedbacks', FeedbackViewSet, basename='feedback')

urlpatterns = [
    path('sample-indicators/', sample_performance_indicators, name='sample-performance-indicators'),
    path('predict/', PerformancePredictionView.as_view(), name='performance-predict'),
] + router.urls
