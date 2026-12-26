#!/bin/sh
# Local CPU-only MicroDuck service. The service stays attached to this terminal.
set -eu
cd "$(dirname "$0")"
PY="${PYTHON:-python3}"
if [ ! -x .duck-env/bin/python ]; then
  "$PY" -m venv .duck-env
fi
engine="$PWD/.duck-env/bin/python"
"$engine" -m pip install -r duck_requirements.txt
"$engine" -B duck_setup.py
exec "$engine" -B server.py --duck-python "$engine"
