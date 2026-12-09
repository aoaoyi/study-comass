#!/usr/bin/env sh
# Opens Study Compass in its own app window (Edge / Chrome if installed).
cd "$(dirname "$0")" && exec python3 server.py --app "$@"
