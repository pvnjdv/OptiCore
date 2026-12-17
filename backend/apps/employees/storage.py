from django.conf import settings
from django.core.files.storage import FileSystemStorage
from django.core.files.base import File
from django.utils._os import safe_join
from django.utils.deconstruct import deconstructible


@deconstructible
class PrivateDocumentStorage(FileSystemStorage):
    def __init__(self):
        folder = 'stub' if settings.USE_STUB else 'private_uploads'
        super().__init__(location=settings.BASE_DIR / folder / 'employee_documents', base_url=None)

    def url(self, name):
        raise ValueError('Employee documents are available only through the authenticated API.')

    def _open(self, name, mode='rb'):
        try:
            return super()._open(name, mode)
        except FileNotFoundError:
            # Existing installations may have documents in the old media directory.
            return File(open(safe_join(settings.MEDIA_ROOT, name), mode))
