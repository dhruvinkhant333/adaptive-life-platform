# AI Context and Agent Setup

These files keep ALP guidance consistent across ChatGPT, Antigravity, Codex and other repository-aware agents.

- ALP_AI_CONTEXT.md: concise product and architecture briefing.
- CHATGPT_SETUP.md: one-time global Custom Instructions and ALP Project setup.
- CHATGPT_PROJECT_INSTRUCTIONS.md: paste into the dedicated ALP Project.
- ALP_GLOBAL_AGENT_BRIDGE.md: safe conditional pointer for Antigravity/Codex workstation rules.
- ../product/DAILY_PRODUCTIVITY_EXPERIENCE.md: authorized product direction and incremental roadmap.

## Agent compatibility

- **Antigravity:** loads repository AGENTS.md and workspace .agents/rules/*.md; skills in .agents/skills/ are discoverable in new workspace sessions.
- **Codex:** reads root AGENTS.md; the install script can add a conditional global pointer under ~/.codex/AGENTS.md.
- **ChatGPT:** global Custom Instructions can identify ALP across chats; a dedicated ChatGPT Project is the recommended way to carry full ALP source files and instructions into every ALP chat.

The setup script only changes the current user's global agent-instruction files, not the repository or application data:

    bash scripts/install-ai-context.sh --all

Use --antigravity or --codex to install only one. Existing global files are backed up before the managed ALP block is appended or updated. No settings are silently changed.
