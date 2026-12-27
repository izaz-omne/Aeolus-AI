# 001 Losses in the main number

**Written:** 27 December 2026. **State:** not started.

## Why

The energy and money on the dashboard leave out losses between turbines, in cables and during repairs. The advisor's report shows the
losses between turbines as a second number. Two numbers for one plant can confuse, and the money looks a little too good.

## What a user gets

1. As a planner I see one energy number after all losses, and can open the list of losses.
2. As an investor I see cost, return and loan cover (DSCR) counted from that number.
3. As a judge or engineer I can still see the number without losses, so that old results stay checkable.

## Rules

- FR-1: losses between turbines come from `app/physics/wake.py` with the real turbine positions.
- FR-2: cables and repairs are assumptions with a source, shown and changeable.
- FR-3: the number without losses stays in the answer of the API.
- FR-4: published results (Cox's Bazar comparison, the grid's year) are computed again, and both versions are shown.

## Done when

- The Cox's Bazar plant is compared again, and the result is written down, also if it is worse.
- An independent wind engineer has read the method.

## Open questions

- [NEEDS CLARIFICATION] Which source for repairs at sea in a cyclone region?
- [NEEDS CLARIFICATION] Do we have hourly wind directions for a real wind rose? Now all directions count the same.
