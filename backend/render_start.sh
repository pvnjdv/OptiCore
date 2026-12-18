#!/bin/sh
set -eu

export DJANGO_SETTINGS_MODULE="${DJANGO_SETTINGS_MODULE:-hrms.settings.base}"
export DEBUG="${DEBUG:-False}"
exec python -m gunicorn hrms.wsgi:application --bind "0.0.0.0:${PORT:-10000}" \
  --worker-class gthread --threads 4 --timeout 310
