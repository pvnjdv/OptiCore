from django.core.management.base import BaseCommand

from apps.automations.engine import process_runs


class Command(BaseCommand):
    help = 'Queue due OptiCore workflows and process pending automation jobs.'

    def add_arguments(self, parser):
        parser.add_argument('--limit', type=int, default=25)

    def handle(self, *args, **options):
        queued = process_runs(limit=max(1, min(options['limit'], 100)))
        self.stdout.write(f'Automation tick complete. {queued} jobs still queued.')
