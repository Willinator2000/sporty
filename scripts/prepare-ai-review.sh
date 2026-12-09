#!/usr/bin/env bash
set -euo pipefail

if [[ $# != 2 || ! "$1" =~ ^[a-z0-9][a-z0-9-]*$ || "$2" != /* ]]; then
  printf 'Usage: %s <task-slug> <absolute-new-destination>\n' "$0" >&2
  exit 2
fi

task="$1"
destination="$2"
repo=$(git -C "$(dirname "$0")" rev-parse --show-toplevel)
branch=$(git -C "$repo" symbolic-ref --short HEAD)

case "$destination/" in
  "$repo/"*) printf 'Place agent copies outside the main checkout.\n' >&2; exit 2 ;;
esac
if [[ -e "$destination" || -L "$destination" ]]; then
  printf 'The destination already exists. Choose a new directory.\n' >&2
  exit 2
fi

umask 077
mkdir -p "$(dirname "$destination")"
parent=$(cd "$(dirname "$destination")" && pwd -P)
case "$parent/" in
  "$repo/"*) printf 'Place agent copies outside the main checkout.\n' >&2; exit 2 ;;
esac
mkdir "$destination"

for agent in gemini claude; do
  checkout="$destination/$agent"
  git clone --quiet --single-branch --no-tags --no-hardlinks --branch "$branch" "$repo" "$checkout"
  git -C "$checkout" remote remove origin
  git -C "$checkout" switch --quiet -c "ai/$agent-$task"
done

printf 'Base: %s\nGemini: %s/gemini\nClaude: %s/claude\n' \
  "$(git -C "$destination/gemini" rev-parse HEAD)" "$destination" "$destination"
