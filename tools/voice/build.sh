#!/bin/bash
# Collects all spoken lines into $1 (JSON).
cd "$(dirname "$0")/../.." && T=$(mktemp -d) && npx vite build --ssr tools/voice/lines.ts --outDir "$T" --minify false --logLevel error && cp package.json "$T/" && OUT="$1" node "$T"/lines.*js; rm -rf "$T"
