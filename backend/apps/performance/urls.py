from rest_framework.routers import DefaultRouter
from django.urls import path
from .views import GoalViewSet, ReviewViewSet, FeedbackViewSet, PerformancePredictionView

router = DefaultRouter()
router.register(r'goals', GoalViewSet, basename='goal')
router.register(r'reviews', ReviewViewSet, basename='review')
router.register(r'feedbacks', FeedbackViewSet, basename='feedback')

urlpatterns = [
    path('predict/', PerformancePredictionView.as_view(), name='performance-predict'),
] + router.urls
