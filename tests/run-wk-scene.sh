#!/bin/sh
# Run a standalone WK scene probe with the same local model provider as the app.
set -eu
probe=${1:?supply a tests/*-wk.swift path}
shift
cat "$(dirname "$0")/../companion/mac/ModelResource.swift" "$probe" | swift - "$@"
