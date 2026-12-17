from rest_framework import serializers, status
from rest_framework.parsers import FormParser, MultiPartParser, JSONParser
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework.permissions import IsAuthenticated

from core.permissions import IsHROrAdmin
from .models import WebsiteSettings
import re


class WebsiteSettingsSerializer(serializers.ModelSerializer):
    class Meta:
        model = WebsiteSettings
        fields = ('name', 'logo', 'primary_color', 'background_color', 'surface_color', 'text_color', 'font_family', 'button_style')

    def validate(self, attrs):
        for key in ('primary_color', 'background_color', 'surface_color', 'text_color'):
            if key in attrs and not re.fullmatch(r'#[0-9a-fA-F]{6}', attrs[key]):
                raise serializers.ValidationError({key: 'Use a six-digit hex color, for example #4f46e5.'})
        current = self.instance or WebsiteSettings()
        def luminance(color):
            channels = [int(color[i:i + 2], 16) / 255 for i in (1, 3, 5)]
            linear = [v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4 for v in channels]
            return 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2]
        text = luminance(attrs.get('text_color', current.text_color))
        for key in ('background_color', 'surface_color'):
            background = luminance(attrs.get(key, getattr(current, key)))
            contrast = (max(text, background) + 0.05) / (min(text, background) + 0.05)
            if contrast < 4.5:
                raise serializers.ValidationError({key: 'Choose a background that contrasts with the text color for readability.'})
        return attrs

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
            settings = WebsiteSettings()
        return Response(WebsiteSettingsSerializer(settings, context={'request': request}).data)

    def patch(self, request):
        settings, _ = WebsiteSettings.objects.get_or_create(pk=1)
        serializer = WebsiteSettingsSerializer(settings, data=request.data, partial=True, context={'request': request})
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response(serializer.data, status=status.HTTP_200_OK)
