from rest_framework import serializers
from .models import Goal, Review, Feedback


class GoalSerializer(serializers.ModelSerializer):
    progress_percent = serializers.SerializerMethodField()
    owner_name = serializers.CharField(source='owner.get_full_name', read_only=True)

    class Meta:
        model = Goal
        fields = '__all__'
        read_only_fields = ('created_at', 'updated_at')

    def get_progress_percent(self, obj):
        return obj.progress_percent()


class ReviewSerializer(serializers.ModelSerializer):
    employee_name = serializers.CharField(source='employee.get_full_name', read_only=True)
    reviewer_name = serializers.CharField(source='reviewer.get_full_name', read_only=True)

    class Meta:
        model = Review
        fields = '__all__'
        read_only_fields = ('submitted_at', 'processed_at', 'created_at', 'updated_at')


class FeedbackSerializer(serializers.ModelSerializer):
    author_name = serializers.CharField(source='author.get_full_name', read_only=True)

    class Meta:
        model = Feedback
        fields = '__all__'
        read_only_fields = ('created_at',)


# ML Model Prediction Serializers
class PerformancePredictionInputSerializer(serializers.Serializer):
    """
    Input serializer for performance prediction model.
    Expects features for ML model inference.
    """
    experience = serializers.FloatField(min_value=0, max_value=100, required=True, help_text="Years of experience (0-25)")
    skill_level = serializers.FloatField(min_value=1, max_value=5, required=True, help_text="Skill level (1-5)")
    training_hours = serializers.IntegerField(min_value=0, max_value=500, required=True, help_text="Training hours (0-500)")
    project_delivery_rate = serializers.FloatField(min_value=10, max_value=100, required=True, help_text="Delivery rate (10-100%)")
    code_quality_score = serializers.FloatField(min_value=20, max_value=100, required=True, help_text="Quality score (20-100)")
    team_collaboration = serializers.FloatField(min_value=1, max_value=5, required=True, help_text="Collaboration (1-5)")
    manager_rating = serializers.FloatField(min_value=1, max_value=5, required=True, help_text="Manager rating (1-5)")
    attendance_rate = serializers.FloatField(min_value=60, max_value=100, required=True, help_text="Attendance (60-100%)")
    innovation_score = serializers.IntegerField(min_value=0, max_value=20, required=True, help_text="Innovation ideas (0-20)")
    customer_satisfaction = serializers.FloatField(min_value=1, max_value=5, required=True, help_text="Satisfaction (1-5)")


class PerformancePredictionOutputSerializer(serializers.Serializer):
    """
    Output serializer for performance prediction model.
    Returns predicted performance score and feature importance.
    """
    predicted_performance_score = serializers.FloatField(help_text="Predicted performance score (1-5)")
    prediction_confidence = serializers.FloatField(allow_null=True, help_text="Reserved for calibrated model confidence")
    performance_level = serializers.CharField(help_text="Performance level category")
    top_features = serializers.ListField(
        child=serializers.DictField(),
        help_text="Top 5 contributing features"
    )
    model_info = serializers.DictField(help_text="Model metadata")
