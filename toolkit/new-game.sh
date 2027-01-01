#!/usr/bin/env bash
# Starts a new game project from Claude Code Game Studios v1.3.0 (MIT).
# Usage: toolkit/new-game.sh <new-folder>
set -euo pipefail
dir="${1:?Usage: toolkit/new-game.sh <new-folder>}"
sha=abc0de79d6ceb0b5d7aa693945849b3937afbe6a
[ -e "$dir" ] && { echo "$dir already exists."; exit 1; }
git -c advice.detachedHead=false clone --quiet --branch v1.3.0 --depth 1 https://github.com/Donchitos/Claude-Code-Game-Studios.git "$dir"
[ "$(git -C "$dir" rev-parse HEAD)" = "$sha" ] || { echo "The v1.3.0 tag moved. Stop and review it."; exit 1; }
git -C "$dir" switch --quiet -c main
echo "Ready. Run: cd \"$dir\" && claude, then type: make me a game"
echo "If you use the web starter, run 'npm audit fix' before you start its dev server."
