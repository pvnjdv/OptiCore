from django.conf import settings
from django.core.files.storage import FileSystemStorage
from django.utils.deconstruct import deconstructible


@deconstructible
class PrivateTaskStorage(FileSystemStorage):
    def __init__(self):
        folder = 'stub' if settings.USE_STUB else 'private_uploads'
        super().__init__(location=settings.BASE_DIR / folder / 'task_attachments', base_url=None)

    def url(self, name):
        raise ValueError('Task attachments are available only through the authenticated API.')
