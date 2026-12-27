#!/bin/sh
set -eu
token=${STAGEFORM_HOST_TOKEN:-}
if [ "${#token}" -lt 32 ]; then
  echo 'Set STAGEFORM_HOST_TOKEN to a private value of at least 32 characters.' >&2
  exit 1
fi
exec "$@"
