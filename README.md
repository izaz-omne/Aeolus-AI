# AeolusAI (submission package)

- `RUNBOOK.md` - **start here**: exact local test steps, deploy steps (Neon + Render + Vercel), post-deploy checks.
- `backend/` - FastAPI API, 5 MCP servers, Delta lakehouse, Neo4j layer, agents, ML (`ml/`). See `backend/README.md`, `backend/docs/NEW_MODULES.md`.
- `frontend/` - static site (Vercel). New screens: report viewer -> "Analytics lab" and "AI agents".
- Repo: https://github.com/izaz-omne/Aeolus-AI/tree/dev

Not included: your real `.env`, the `data/` folder, API keys. Copy `backend/.env.example` to `backend/.env`.
