#!/usr/bin/env bash
# Installs the Aetheris toolkit items that must run on your own computer.
# Needs: Node.js 22+, uv (https://docs.astral.sh/uv/), and Claude Code.
# Usage: toolkit/install-local.sh [--with-home-assistant]
set -euo pipefail
need() { command -v "$1" >/dev/null 2>&1 || { echo "Missing: $1. $2"; exit 1; }; }
need npm "Install Node.js 22 or newer."
need uv "Install uv from https://docs.astral.sh/uv/"
need claude "Install Claude Code first."

echo "1/4 SkillSpector (scans skills before you install them)"
uv tool install --python 3.13 "git+https://github.com/NVIDIA/skillspector.git@7a8c3264ea5d240b564176ea1024aad6e1f00950"
echo "2/4 Graphify (maps a codebase)"
uv tool install "graphifyy==0.9.140"
echo "3/4 Agent Desktop (lets an agent use desktop apps)"
npm install -g agent-desktop@1.4.1
echo "4/4 Aetheris plugin list"
claude plugin marketplace add militarygradeinsulation-hue/Code-Red
for p in hallmark diagram-design graphify; do claude plugin install "$p@aetheris-toolkit"; done

if [ "${1:-}" = "--with-home-assistant" ]; then
  : "${HOMEASSISTANT_URL:?Set HOMEASSISTANT_URL first}"
  : "${HOMEASSISTANT_TOKEN:?Set HOMEASSISTANT_TOKEN first}"
  claude mcp add home-assistant --env HOMEASSISTANT_URL="$HOMEASSISTANT_URL" \
    --env HOMEASSISTANT_TOKEN="$HOMEASSISTANT_TOKEN" -- uvx ha-mcp@latest
fi
echo "Done. Mac users: run 'agent-desktop permissions --guide'."
echo "Start T3 Code with: npx t3@0.1.18"
