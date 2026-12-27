# Put the new version online

Checked on 26 December 2026.

| Part | Where | State |
|---|---|---|
| Database | Neon, project `aeolus-planner`, Singapore, Postgres 18 | Filled with a copy of the local database. It is not connected to Git: the API on `main` uses it through `DATABASE_URL` |
| Cache | Render Key Value `aeolus-planner-cache` | Runs |
| API | Render service `aeolus-planner-api`: https://aeolus-planner-api.onrender.com | Runs |
| Website | Vercel, https://aeolusai.vercel.app (project `aeolus-ai`, in the account of the repository's owner) | Builds `feat/demand-planner-judging`; `.github/workflows/website-branch.yml` copies every push on `main` to it |

The old API `aeolus-api` was not changed.

## 1. API: publish a new version

Everything online comes from the branch `main` (since 26 December 2026; `main-bkp` keeps what `main` was before).
The service builds the folder `backend` of the public repository. It does not notice a push by itself.
By hand: open the service on Render > **Manual Deploy** > **Deploy latest commit**.
Automatic: save the service's **Deploy Hook** (Render > Settings) as the repository secret `RENDER_DEPLOY_HOOK`; then
`.github/workflows/deploy-api.yml` calls it after each push to `main` that changes `backend/`.
Good: https://aeolus-planner-api.onrender.com/health says `"status":"ok"`.

Settings: `DATABASE_URL` (Neon, the address without `-pooler`), `REDIS_URL`, `JWT_SECRET`, `GROQ_API_KEY`,
`GEMINI_API_KEY`, `ENVIRONMENT=production`, `PORT=8000`, `CORS_ORIGINS` (address of the website, no slash at the end).
Do not set `INSTALL_AGENTS`: it needs more memory.

### Tomorrow's forecast

`.github/workflows/seal.yml` writes it every evening (8:17 pm in Dhaka, more tries at 9:37 and 11:07 pm), adds the file to `main` and starts
"Deploy API". It works without a laptop. So `main` gets one small commit a day: run `git pull` before you push. If the worker on a computer wrote
its own file for the same day, keep the one from GitHub and throw the local one away: the first public file counts.
To switch it off: Actions > Seal tomorrow > Disable workflow.

## 2. Website (Vercel)

1. `vercel.json` at the top of the repository tells Vercel to serve the folder `frontend`. Setting **Root Directory** to
   `frontend` in the project does the same; then `frontend/vercel.json` counts instead. Keep the rewrites and headers in both the same (a page test checks it).
2. Project Settings > Environments > Production > Branch Tracking: `main`. Only the owner of the Vercel project can change this. When it is done, delete
   `.github/workflows/website-branch.yml`.
3. Deploy that branch. Good: `/docs` and `/grid/` open and show numbers.

If it is a new Vercel project with another address, put that address in `CORS_ORIGINS` on Render.
`HOSTED_API_BASE` in `frontend/js/api.js` holds the address of the API.
To go back: Vercel's Instant Rollback returns to the previous deployment.

## 3. Copy later changes of the local database

The hosted database is separate from the local one. Edit the team, photos and texts online: `/admin`, sign in with
the same email and password as on the computer, then **Publish**. New documents for the assistant: `python -m app.cli ingest-docs`
with `DATABASE_URL` set to the Neon address.

Render's firewall refuses a save when the text looks like an attack, for example a line that starts with
`python -m app`. Write the full command instead: `docker compose exec api python -m app...`.

## On the day

- The free server sleeps after 15 quiet minutes and needs about a minute to wake. Open `/docs` 3 minutes before you present
  and keep it open: the page asks for new numbers every minute, which keeps the server awake.
- Render's paid plan ($7 a month when checked) does not sleep.
- Keep the version on this computer running as a backup.

## What was tested before

The production image, limited to Render's free size (0.1 CPU, 512 MB), on a throwaway database at the hosted version:

| Check | Result |
|---|---|
| Old database upgrades, accounts kept | Yes |
| Start-up | 62 seconds |
| Memory after 60 plans | 343 of 512 MB |
| 60 plans, 20 at once | Slowest 4.0 seconds |
| First opening of `/docs` | 8.4 seconds, then about 2 |
