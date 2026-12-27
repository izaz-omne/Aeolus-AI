---
name: seal-forecast
description: Check or repair the evening forecast that is sealed before its day begins. Use when a day's file is missing or the user says "push the sealed forecast".
---

- `.github/workflows/seal.yml` writes the forecast of tomorrow each evening and commits one file. Look there first.
- By hand, only before midnight in Dhaka: check that the file of the day exists, commit only that file, push, and look at
  `GET /api/v1/demand/sealed`.
- **After midnight it is too late.** Never make, change or delete the file of a day that has begun. A missing day stays missing.
- Bad days stay in the table like good days.
