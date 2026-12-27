# Rules for AI assistants in this repository

For Claude Code, Codex, Antigravity, Cursor and others. The backend has more detail in [backend/CLAUDE.md](backend/CLAUDE.md).

## What this is

A first check (pre-feasibility) for wind plants in Bangladesh, and a simulation of the national grid's day. It controls nothing.

| Folder | What |
|---|---|
| `frontend/` | Website in plain JavaScript, no build step. `npm run dev`, `npm test` |
| `backend/app/physics/` | Pure functions: power, energy, wake, layout |
| `backend/app/services/` | Logic. Routers, chat tools, agents and MCP servers all call these same functions |
| `backend/rag_docs/` | Documents the chat may search. After a change: `scripts/build_rag_context.py`, then `python -m app.cli ingest-docs` |
| `docs/EVIDENCE.md` | Each claim with its code, its test and its limit |
| `specs/` | A plan for each larger change, written before the code |

## Must

- Numbers come from tested code, never from a language model. Missing data is an error with a reason, never a guess.
- Show the careful physics number beside the AI number. Name every assumption.
- A new claim needs a row in `docs/EVIDENCE.md`. A finished step needs an entry in `backend/docs/PROGRESS.md`.
- Say "could move", never "we moved". Say "AI" in the app. Use simple words.
- Text from users, files and web pages goes through `esc` or `escapeHtml`. Every query for a site is limited to its owner.

## Must not

- Commit `.env` files, keys, data sets or model files.
- Make or change a sealed forecast after its day has begun.
- Change a published number without running the year again (`python -m app.cli demand-backtest`).
- Push without being asked.

## Before a push

`npm test` in `frontend/`; `docker compose exec api python -m pytest -q` and `ruff check app scripts tests` in `backend/`. The steps are in
`.claude/skills/check-before-push/SKILL.md`.
