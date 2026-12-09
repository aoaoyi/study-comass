#!/usr/bin/env sh
cd "$(dirname "$0")" && git pull --ff-only && echo "Updated. Restart Study Compass to use the new version."
