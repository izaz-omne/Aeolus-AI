---
name: change-docs-page
description: Change text on the live /docs page of Aeolus AI (slides and technical pages). Use when a sentence on /docs must change.
---

The live text is in the database, not in the repository. The file is only the start for an empty database. Change both.

1. Change the sentence in `backend/app/data/showcase_default.json`. Do not format the file again.
2. Make the same change live in the editor of the page, or with a script that uses `showcase_service.replace_draft` and `publish`.
   The script must stop when somebody has unpublished edits, or when more would change than planned.
3. Live numbers are written as `{{g.bothPeak}}` or `{{w.aiPct}}`. Never type such a number by hand.
4. Run `tests/test_showcase.py`, `tests/test_wording.py` and the page tests.
5. Open the page. Check the version, the changed section and that photos are still there.
6. Make the saved copy again, for times when the server is away: `node tools/save-copy.mjs https://aeolus-planner-api.onrender.com` in `frontend/`.
