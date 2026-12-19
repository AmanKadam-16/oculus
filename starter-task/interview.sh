#!/usr/bin/env bash
set -euo pipefail

if [[ $# -lt 1 ]]; then
  echo "Usage: ./interview.sh <session_id> [gemini|claude|codex|bash|--watch|--replay]" >&2
  exit 2
fi

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
BRIDGE_PATH="${SCRIPT_DIR}/../bridge/interview_bridge.py"
API_URL="${INTERVIEW_API_URL:-http://127.0.0.1:8080}"

exec python3 "${BRIDGE_PATH}" "$1" --server "${API_URL}" "${@:2}"
