# Plan for 001

1. Wind rose: count the hours for 12 directions from the hourly ERA5 files, save them in `study_grid`, and use them in `wake_loss`.
2. Loss list: add `losses` to `financial_assumptions.json` with a source for each.
3. `yield_service` returns `gross_aep_mwh` and `net_aep_mwh`. Money uses net.
4. The dashboard, PDF and MCP tools show net first and gross below it.
5. Run the Cox's Bazar comparison and the grid's year again; keep the old files.

Risk: every published number changes. So this is one release with a dated note, not many small ones.
