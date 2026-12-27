# Running the service: watching, alarms, backup, failures

Checked on 27 December 2026. Aeolus AI is connected to no power plant, meter or switch: if it stops, the grid runs as usual.

## What we aim for

These are targets, not results. The result is the list of runs of "Watch the live site" on GitHub.

| What | Target | Watched by |
|---|---|---|
| Website and API answer | 99 of 100 checks | `.github/workflows/watch.yml`, set to every 30 minutes; GitHub starts it less often |
| A plan for one day | Under 2 seconds once the server is awake | The same run prints the time |
| All nine safety drills pass | Always | The same run |
| Tomorrow's forecast is sealed before midnight | Every evening | `.github/workflows/seal.yml`, three tries |

**When the server is away,** `/docs` and the Grid Planner show the saved copy in `frontend/data/saved` and say so. Make it again after each
new version of the text: `node tools/save-copy.mjs https://aeolus-planner-api.onrender.com` in `frontend/`. It leaves out the team.

The free server sleeps after 15 quiet minutes, then the first answer takes about a minute. That is a limit of the free plan and not
counted as a failure.

## Who is told

A failed run sends an e-mail through GitHub to the person who last changed the schedule. For everybody else: Watch > Custom >
Actions on the repository page.

## What is written down

One JSON line for each request: time, path, status, duration and a request number (`backend/app/core/logging.py`). The same number
is in the answer (`X-Request-ID`), so a complaint can be found in the log. `/docs` shows the median and the slowest answers since the
last start. `/health` checks the database and the cache, `/health/components` the optional parts.

## When something fails

| Sign | First step | Then |
|---|---|---|
| Website down, API fine | Vercel > Deployments > Instant Rollback | Find the change, test it locally, publish again |
| API down after a new version | Render > Deploys > Rollback | Read the log of the failed start |
| `db` is not ok | Neon > check the project; the free plan pauses it and wakes it by itself | Restore, see below |
| "Today, live" shows no numbers | The operator's site or both weather sources are down. Replays still work | Wait; nothing is guessed |
| Language model busy | The next model takes over by itself | Numbers do not need it |
| Strange data | The plan is held until an operator releases it | Compare with the operator's own page |
| Somebody else has a key | Replace it at the provider and on Render, then change the admin password: that closes all sessions | Look at the decision log for entries nobody made |

Write down afterwards: when it began, who saw it, what was done, what changes so that it does not come back.

## Backup and restore

- **Code:** GitHub, and every computer that works on it.
- **Database online:** Neon can go back to an earlier point in time; how far depends on its plan.
- **Copy of our own:** `docker compose exec -T db sh -c 'pg_dump -Fc -U $POSTGRES_USER $POSTGRES_DB' > copy.dump` in Git Bash. It holds
  accounts, so it never goes into this repository.

**Restore drill, 26 December 2026.** A copy of the local database was loaded into a new, empty database beside the real one, and a
second API was started on it. All 49 tables had the same number of rows, and the pages and the planner answered within a minute. The
online database on Neon was not part of this drill.

## Security

| Protection | Where |
|---|---|
| Passwords with Argon2id, access for 30 minutes, a reused token closes all sessions | `backend/app/core/security.py`, `auth_service.py` |
| Each user sees only their own sites | `backend/tests/test_sites_api.py` |
| No other website can show our pages in a frame; browsers may not guess file types | `vercel.json`, `SAFE_HEADERS` in `backend/app/main.py` |
| Known holes in libraries are looked up on every push | Job "Known security holes in libraries" in `proof.yml` |
| Limits per visitor | `backend/app/core/rate_limit.py` |

**Not done:** an outside security test, a full list of allowed scripts (the pages still load libraries from unpkg and jsdelivr),
a second person with access to every service, and a certificate such as ISO 27001.
