import json

from django.conf import settings
from django.db import models
from rest_framework import viewsets, status
from rest_framework.decorators import action, api_view, permission_classes
from rest_framework.response import Response
from rest_framework.permissions import IsAuthenticated
from rest_framework.views import APIView
from .models import Goal, Review, Feedback
from .serializers import (
    GoalSerializer, ReviewSerializer, FeedbackSerializer,
    PerformancePredictionInputSerializer, PerformancePredictionOutputSerializer
)
from core.permissions import IsHROrAdmin, IsManagerOrAbove
from rest_framework.exceptions import PermissionDenied
from apps.notifications.models import Notification
from apps.authentication.models import User
from apps.employees.models import Employee
from .prediction import FOLLOW_UP_SCORE, HIGH_SCORE, PredictionUnavailable, predict


class GoalViewSet(viewsets.ModelViewSet):
    queryset = Goal.objects.select_related('owner').all()
    serializer_class = GoalSerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        user = self.request.user
        if user.is_staff or user.is_superuser or user.role == 'ADMIN_HR':
            return Goal.objects.all()
        if user.role == 'MANAGER':
            return Goal.objects.filter(owner__employee__manager__user=user)
        return Goal.objects.filter(owner=user)

    def _check_owner(self, owner):
        user = self.request.user
        if user.role == 'ADMIN_HR' or user.is_superuser:
            return
        if user.role == 'MANAGER' and hasattr(owner, 'employee') and owner.employee.manager_id == getattr(getattr(user, 'employee', None), 'id', None):
            return
        if owner != user:
            raise PermissionDenied('You cannot manage goals for this employee.')

    def perform_create(self, serializer):
        self._check_owner(serializer.validated_data['owner'])
        serializer.save()

    def perform_update(self, serializer):
        self._check_owner(serializer.validated_data.get('owner', serializer.instance.owner))
        serializer.save()

    @action(detail=True, methods=['post'])
    def update_progress(self, request, pk=None):
        goal = self.get_object()
        progress = request.data.get('progress_value')
        if progress is None:
            return Response({'error': 'progress_value required'}, status=status.HTTP_400_BAD_REQUEST)
        try:
            goal.progress_value = progress
            if 'status' in request.data:
                goal.status = request.data['status']
            goal.save()
            recipients = set(User.objects.filter(role='ADMIN_HR', is_active=True).values_list('id', flat=True))
            if hasattr(goal.owner, 'employee') and goal.owner.employee.manager_id:
                recipients.add(goal.owner.employee.manager.user_id)
            recipients.discard(request.user.id)
            Notification.objects.bulk_create([Notification(recipient_id=user_id, sender=request.user,
                title='Goal progress updated', message=f'{goal.owner.get_full_name()}: {goal.title} is now {goal.progress_value} {goal.unit}.', notification_type='INFO') for user_id in recipients])
            return Response(self.get_serializer(goal).data)
        except Exception as e:
            return Response({'error': str(e)}, status=status.HTTP_400_BAD_REQUEST)


class ReviewViewSet(viewsets.ModelViewSet):
    queryset = Review.objects.select_related('employee', 'reviewer').all()
    serializer_class = ReviewSerializer
    permission_classes = [IsAuthenticated]

    def get_permissions(self):
        return [IsAuthenticated()] if self.action in ('list', 'retrieve') else [IsManagerOrAbove()]

    def get_queryset(self):
        user = self.request.user
        if user.is_staff or user.is_superuser or user.role == 'ADMIN_HR':
            return Review.objects.all()
        if user.role == 'MANAGER':
            return Review.objects.filter(employee__employee__manager__user=user)
        return Review.objects.filter(employee=user)

    def perform_create(self, serializer):
        user = self.request.user
        employee = serializer.validated_data['employee']
        if user.role == 'MANAGER' and (not hasattr(employee, 'employee') or employee.employee.manager_id != getattr(getattr(user, 'employee', None), 'id', None)):
            raise PermissionDenied('Managers can review only their direct reports.')
        serializer.save(reviewer=user)

    @action(detail=True, methods=['post'])
    def submit(self, request, pk=None):
        review = self.get_object()
        review.submit()
        recipients = set(User.objects.filter(role='ADMIN_HR', is_active=True).values_list('id', flat=True))
        recipients.add(review.employee_id)
        recipients.discard(request.user.id)
        Notification.objects.bulk_create([Notification(recipient_id=user_id, sender=request.user,
            title='Performance review submitted', message=f'A review for {review.employee.get_full_name()} has been submitted.', notification_type='INFO') for user_id in recipients])
        return Response({'detail': 'submitted'})

    @action(detail=True, methods=['post'])
    def approve(self, request, pk=None):
        review = self.get_object()
        review.approve(approver=request.user)
        return Response({'detail': 'approved'})

    @action(detail=True, methods=['post'])
    def reject(self, request, pk=None):
        review = self.get_object()
        reason = request.data.get('reason')
        review.reject(reason)
        return Response({'detail': 'rejected'})


class FeedbackViewSet(viewsets.ModelViewSet):
    queryset = Feedback.objects.select_related('author').all()
    serializer_class = FeedbackSerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        user = self.request.user
        if user.is_staff or user.is_superuser:
            return Feedback.objects.all()
        return Feedback.objects.filter(models.Q(author=user) | models.Q(review__employee=user) | models.Q(goal__owner=user))

    def perform_create(self, serializer):
        serializer.save(author=self.request.user)


class PerformancePredictionView(APIView):
    """Predict a score for supplied sample inputs."""

    permission_classes = [IsHROrAdmin]

    def post(self, request):
        if not settings.USE_STUB:
            raise PermissionDenied('Performance predictions are available only in the sample workspace.')
        inputs = PerformancePredictionInputSerializer(data=request.data)
        inputs.is_valid(raise_exception=True)
        result = predict([inputs.validated_data])[0]
        return Response(PerformancePredictionOutputSerializer(result).data)


@api_view(['GET', 'POST'])
@permission_classes([IsHROrAdmin])
def sample_performance_indicators(request):
    if request.method == 'GET':
        return Response({'enabled': settings.USE_STUB})
    if not settings.USE_STUB:
        raise PermissionDenied('Performance predictions are available only in the sample workspace.')

    stub_directory = (settings.BASE_DIR / 'stub').resolve()
    source = (settings.BASE_DIR / settings.STUB_DATA_LINK).resolve()
    try:
        if not source.is_relative_to(stub_directory):
            raise PredictionUnavailable()
        data = json.loads(source.read_text(encoding='utf-8'))
    except (OSError, ValueError) as exc:
        raise PredictionUnavailable('Sample performance inputs are unavailable.') from exc

    profiles = data.get('performance_model_inputs', {})
    sample_staff = [*data.get('employees', []), *data.get('managers', [])]
    employee_ids = {entry['email'].lower(): entry['employee_id'] for entry in sample_staff}
    matched = []
    for employee in Employee.objects.filter(status='ACTIVE', user__email__in=profiles).select_related('user', 'department'):
        email = employee.user.email.lower()
        if employee.employee_id != employee_ids.get(email):
            continue
        inputs = PerformancePredictionInputSerializer(data=profiles[email])
        if not inputs.is_valid():
            raise PredictionUnavailable('A sample performance profile has invalid inputs.')
        matched.append((employee, inputs.validated_data))

    results = predict([inputs for _, inputs in matched]) if matched else []
    indicators = []
    for (employee, _), result in zip(matched, results):
        score = result['predicted_performance_score']
        needs_review = score < FOLLOW_UP_SCORE
        indicators.append({
            'employee_id': employee.pk,
            'employee_code': employee.employee_id,
            'name': employee.user.get_full_name() or employee.employee_id,
            'department': employee.department.name if employee.department_id else '',
            'score': score,
            'needs_review': needs_review,
            'label': 'Poor performance' if needs_review else result['performance_level'].capitalize(),
        })
    return Response({'threshold': FOLLOW_UP_SCORE, 'high_threshold': HIGH_SCORE, 'employees': indicators})
