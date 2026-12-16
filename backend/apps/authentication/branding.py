from rest_framework import serializers, status
from rest_framework.parsers import FormParser, MultiPartParser, JSONParser
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework.permissions import IsAuthenticated

from core.permissions import IsHROrAdmin
from .models import WebsiteSettings


class WebsiteSettingsSerializer(serializers.ModelSerializer):
    class Meta:
        model = WebsiteSettings
        fields = ('name', 'logo')

    def validate_logo(self, value):
        if value and value.size > 2 * 1024 * 1024:
            raise serializers.ValidationError('Logo must be 2 MB or smaller.')
        return value


class WebsiteSettingsView(APIView):
    permission_classes = [IsHROrAdmin]
    parser_classes = [MultiPartParser, FormParser, JSONParser]

    def get_permissions(self):
        return [IsAuthenticated()] if self.request.method == 'GET' else [IsHROrAdmin()]

    def get(self, request):
        settings = WebsiteSettings.objects.filter(pk=1).first()
        if settings is None:
            return Response({'name': 'HRMS', 'logo': None})
        return Response(WebsiteSettingsSerializer(settings, context={'request': request}).data)

    def patch(self, request):
        settings, _ = WebsiteSettings.objects.get_or_create(pk=1)
        serializer = WebsiteSettingsSerializer(settings, data=request.data, partial=True, context={'request': request})
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response(serializer.data, status=status.HTTP_200_OK)
