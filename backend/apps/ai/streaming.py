"""Stream public activity and reply text, then confirm the saved result."""
import json
import logging

from django.core.serializers.json import DjangoJSONEncoder
from django.http import StreamingHttpResponse

from .ai_service import AIService, AssistantConfigurationError
from .network import track_activity

logger = logging.getLogger(__name__)


def event(kind, **payload):
    return json.dumps({'type': kind, **payload}, cls=DjangoJSONEncoder) + '\n'


def stream_response(query, user, history, save, target=None):
    def generate():
        stages = []
        operation = 'Agent conversation' if target else 'Personal assistant'
        try:
            with track_activity(target or user, operation, requester=user if target else None):
                saved = None
                for kind, value in AIService().stream_reply(query, user, history, target):
                    if kind == 'stage':
                        if not stages or stages[-1] != value:
                            stages.append(value)
                            yield event('stage', label=value)
                    elif kind == 'delta':
                        yield event('delta', text=value)
                    elif kind == 'result':
                        saved = save(value, stages)
                if saved is None:
                    raise AssistantConfigurationError('The response was interrupted. Please try again.')
            yield event('done', result=saved)
        except AssistantConfigurationError as error:
            yield event('error', detail=str(error))
        except Exception:
            logger.warning('Assistant stream failed')
            yield event('error', detail='The response was interrupted. Please try again.')

    response = StreamingHttpResponse(generate(), content_type='application/x-ndjson; charset=utf-8')
    response['Cache-Control'] = 'no-cache, no-transform'
    response['X-Accel-Buffering'] = 'no'
    return response
