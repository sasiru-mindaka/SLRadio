#!/usr/bin/env sh
# Builds dist/ from src/*.ts. No npm, no node_modules, no package.json —
# just the TypeScript compiler. Install it once with your package manager
# of choice, e.g.:
#   npm install -g typescript
# then just run this script.
set -e

cd "$(dirname "$0")"

if ! command -v tsc >/dev/null 2>&1; then
  echo "error: tsc (TypeScript compiler) not found on PATH." >&2
  echo "Install it once, e.g.: npm install -g typescript" >&2
  exit 1
fi

echo "Compiling src/*.ts -> dist/ ..."
tsc -p tsconfig.json

echo "Build complete: dist/"
