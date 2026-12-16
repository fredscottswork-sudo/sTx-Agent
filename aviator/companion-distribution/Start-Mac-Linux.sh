#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
command -v node >/dev/null || { echo 'Install Node.js 22 or newer first.'; exit 1; }
npm ci --omit=dev
npm run browser:install
echo 'Open http://127.0.0.1:4318 in your browser. Leave this terminal open.'
npm start
