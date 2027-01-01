# Aetheris toolkit

Free, open-source tools. `.claude-plugin/marketplace.json` locks each plugin to one reviewed commit, so an upstream change cannot reach an Aetheris repo by itself.

| Tool | License | Where it runs |
| --- | --- | --- |
| Hallmark | MIT | On in Command, Code Red, every-business-leaks, aetheristechnology |
| Diagram Design | MIT | On in the same four repos |
| Graphify | Apache-2.0 | On in the same four repos. Skill only, without its file-read hooks |
| Claude SEO | MIT | On in the two website repos, as `seo-audit-suite` |
| HyperFrames | Apache-2.0 | Already on in Command |
| Claude BugHunter | MIT | Listed as `bughunter`, off |
| Claude Trading Skills | MIT | Listed as `trading-skills-analysis` and `trading-skills-backtesting`, off |
| SkillSpector | Apache-2.0 | `toolkit/install-local.sh` |
| Agent Desktop | Apache-2.0 | `toolkit/install-local.sh` |
| T3 Code | MIT | `npx t3@0.1.18` |
| HA-MCP | MIT | `toolkit/install-local.sh --with-home-assistant`. Needs Home Assistant |
| Claude Code Game Studios | MIT | `toolkit/new-game.sh my-game`. For new games only |

## Rules

- Use BugHunter only on systems Aetheris owns or has written permission to test. It adds about 15,000 tokens to each session, so turn it off after use.
- Turn on a listed plugin with `claude plugin install bughunter@aetheris-toolkit`.
- To update a tool: read the upstream changes, run `skillspector scan <folder> --recursive --no-llm`, then change its `sha`.
- SkillSpector matches patterns and gives many false alarms. Read its findings. Do not use the score alone.
