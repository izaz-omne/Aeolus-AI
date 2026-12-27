---
name: check-before-push
description: Run all checks of Aeolus AI before a commit goes to main - page tests, server tests in four parts, style, secrets. Use before every push.
---

1. `git fetch`, then look at `git log HEAD..origin/main`. GitHub adds one sealed forecast each evening, so main may be ahead.
2. In `frontend/`: `npm test`.
3. In `backend/`: `docker compose exec api python -m ruff check app scripts tests`
4. Server tests in four parts at once. Each part needs its own database, because every test empties it:
   set `TEST_DATABASE_URL` to `.../aeolus_p1_test`, `_p2_test`, and so on. The name must end in `_test`. The part with
   `test_demand*`, `test_meter` and `test_sealed` computes a whole year and takes longest.
5. Look at `git diff --cached` for keys, e-mail addresses and names. None may be in it.
6. Push only when the user asked for it. Afterwards: "Proof" and "Deploy API" must be green on GitHub, and `/health` must answer.
