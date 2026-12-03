# Loreless Realms
Roll the dice. Break reality.

Version 0.1 is a mobile-first shared-device prototype, not a connected AI game. No accounts, billing, dependencies or API keys are needed. Run `python -m http.server 8000` in this directory and open http://localhost:8000, or publish these files to a static host such as GitHub Pages. ES modules need HTTP hosting.

## Working features
Campaign configuration, 1–6 local players, character creation, tavern opening, free-text action input, mechanical placeholder turn resolution, cryptographically randomized dice, inventory display, party stats, local save and JSON export. Personality, difficulty, rules and freedom settings are recorded but not yet enforced. Inventory artwork uses emoji placeholders. Export import is not yet implemented.

## Architecture and next milestones
- `engine.js`: serializable campaign state and pure-ish game transitions, separate from UI. 
- `app.js`: browser rendering and local persistence.
- Next: authoritative server with authenticated campaign membership, invitation tokens, revisioned state and idempotent action submission; WebSocket or polling synchronization. Never trust client-provided dice or character state on the server.
- AI provider interface: server-side adapter for local Ollama or optional remote provider; structured proposals for narration, checks, item creation and quest updates. Validate proposals before applying them, with authoritative dice and bounded state changes. Do not put API keys in browser code. Local AI must run on a capable host; GitHub Pages does not run AI or multiplayer servers.
- Persistent campaign summaries, NPC records, and event log; optional cached local item art and built-in icons.
- Free self-hosted mode with no gameplay credits; public hosted inference cannot be guaranteed unlimited at zero cost.

## Deployment
Configure Pages to deploy main / root if desired. Keep other game repositories untouched. No external service is currently configured.