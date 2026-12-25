# Put the new version online

Checked on 25 December 2026. The live site (https://aeolusai.vercel.app) and API
(https://aeolus-api.onrender.com) work, but run the old version: `/docs`, `/grid/` and the demand planner are missing.

Do the steps in this order. The new API still has every route the live site uses, so nothing breaks between steps 3 and 4.

## 1. Push the code to a new branch

`feat/online-ready` holds everything. Never push to `dev`: that branch has the frontend at its top level and a
separate history, so this branch cannot be merged into it with a normal pull request.

```powershell
git push -u origin feat/online-ready
```

## 2. Save a copy of the database (Neon)

Neon > your project > Branches > create a branch from the main one, named `before-docs`.

The new version adds tables the first time it starts. After that, the **old** API version cannot start on this database.
To go back: point `DATABASE_URL` on Render at the `before-docs` branch, then roll the deploy back.

## 3. API (Render, service `aeolus-api`)

1. Settings > Build & Deploy. Set:

   | Setting | Value |
   |---|---|
   | Repository | `izaz-omne/Aeolus-AI` |
   | Branch | `feat/online-ready` |
   | Root Directory | `backend` |
   | Dockerfile Path | `./Dockerfile` (counted from the root directory) |

   Render's documentation does not say whether the repository of an existing service can be changed. If there is no edit
   button, make a new service in the same workspace. Copy all environment values, and put its address in
   `HOSTED_API_BASE` in `frontend/js/api.js`.
2. Environment: check that `GEMINI_API_KEY` is there (our notes from the first deploy do not list it). These must stay as they are:
   `DATABASE_URL`, `REDIS_URL`, `JWT_SECRET`, `GROQ_API_KEY`, `ENVIRONMENT=production`, `PORT=8000`,
   `CORS_ORIGINS=https://aeolusai.vercel.app`. Do not set `INSTALL_AGENTS`: it needs more memory.
3. Deploy. Good: the log ends with `Uvicorn running`, and https://aeolus-api.onrender.com/api/v1/demand/days shows a list of days.

The oldest account in the hosted database becomes the super admin, who can edit `/docs`.

## 4. Website (Vercel, project `aeolusai`)

1. Project Settings: set **Root Directory** to `frontend`. No build command.
2. Project Settings > Environments > Production > Branch Tracking: `feat/online-ready`.
3. Deploy that branch. Good: https://aeolusai.vercel.app/grid/ opens and shows numbers.

After this, pushes to `dev` no longer change the live site.
To go back: Vercel's Instant Rollback returns to the previous deployment.

## 5. Teach the hosted assistant the new document (optional)

Render's free plan has no shell, so run it here. Use the Neon connection string. Close this terminal afterwards.

```powershell
cd "<project folder>\backend"
```
```powershell
$env:DATABASE_URL = "PASTE_THE_NEON_ADDRESS"
```
```powershell
docker compose run --rm --no-deps -e DATABASE_URL api python -m app.cli ingest-docs
```
```powershell
Remove-Item Env:DATABASE_URL
```

## 6. Open the page and add the team

The hosted database is separate from the one on this computer, so the team, photos, text edits and dates must be entered again there.

1. https://aeolusai.vercel.app/docs > **Admin** > sign in with the oldest hosted account.
2. Add the team, press **Publish**, then **On for everyone**.
3. Open `/docs` in a private window and on a phone using mobile data.
4. Pick **Today, live** in the planner. This is the only part that could not be tested before hosting: it needs the grid
   operator's site to answer Render's servers. If it does not, the past days still work.

## On the day

- The free server sleeps after 15 quiet minutes and needs about a minute to wake. Open `/docs` 3 minutes before you present
  and keep it open: the page asks for new numbers every minute, which keeps the server awake.
- Render's paid plan ($7 a month when checked) does not sleep.
- Keep the version on this computer running as a backup.

## What was tested

The production image, limited to Render's free size (0.1 CPU, 512 MB), on a throwaway database at the hosted version:

| Check | Result |
|---|---|
| Old database upgrades, accounts kept | Yes |
| Start-up | 62 seconds |
| Memory after 60 plans | 343 of 512 MB |
| 60 plans, 20 at once | Slowest 4.0 seconds |
| First opening of `/docs` | 8.4 seconds, then about 2 |
