# What 100 million dollars a year would need

A scenario, not a forecast. Repeat it: `python scripts/scale_case.py` in `backend/`. **Nobody has paid us yet**, and no customer has
agreed to any price. So today this is a model of a business (level R1 of "hypothetical" to R7), and only talks and paid pilots can change that.

## The sum

| Part | Volume | Price | A year |
|---|---|---|---|
| Large companies | 2,500 | 1,500 dollars a month | 45.0 million |
| Teams | 15,000 | 199 dollars a month | 35.8 million |
| Studies of a region | 5,500 a year | 3,500 dollars | 19.3 million |
| **Together** | **17,500 accounts** | | **100.1 million** |

Bangladesh cannot carry this: at our prices its site checks bring 2,000 to 42,000 dollars. The one market report we found expects 730
million dollars a year for such software worldwide in 2032. This case would take one seventh of it.

## How long it would take

Our plan for year one is 19 accounts. An account then pays 1,789 dollars a year on average, in the final mix 4,618.

| Path | Accounts grow, each year | Accounts in year 5 | Subscriptions in year 5 | 17,500 accounts after |
|---|---|---|---|---|
| Careful | 2 times | 304 | 0.5 to 1.4 million dollars | 10.8 years |
| Middle | 3 times | 1,539 | 2.8 to 7.1 million dollars | 7.2 years |
| Hopeful | 4 times | 4,864 | 8.7 to 22.5 million dollars | 5.9 years |

The growth rates are assumptions to show the range. None of the three reaches 100 million dollars in five years.

## What one customer may cost

- Serving a team costs about 29 of its 199 dollars a month (our estimate), so 85 % is left. With half of each study's price as cost, the
  whole case keeps 79 % before salaries, sales and development.
- If the money must be back within a year, winning one account may cost **3,945 dollars** at most in the final mix. In year one the
  same sum gives about 1,500 dollars. We have not measured what it really costs.

## Can the technology carry it?

| Question | Number | Kind |
|---|---|---|
| Requests a day with 17,500 accounts | about 415,000 | Estimate: 25 checks a month with 20 requests each, and one plan a day |
| In the busiest hour | about 23 a second | Estimate: a fifth of the day in one hour |
| One laptop | about 69 a second | From a small test: 200 virtual plants, 20 at the same time, 0.29 seconds in the middle |
| Free server today | about 5 a second | From a small test: 60 plans, 20 at the same time, at most 4 seconds |

So the calculations are not the bottleneck; the free server is, at about a fifth of this load. The API keeps no session, so more copies can run side by side.
First the limits per visitor must be counted in one shared place; today each copy counts for itself. A load test at this size has not been done.

## What would really limit it

1. **Trust.** Developers and banks need our estimates checked against real masts. We have one real plant, checked after it was built.
2. **People.** With 200 accounts for each supporter, 17,500 accounts need 88 people.
3. **Each country anew.** Depth, storms, borders, grid log and rules must be learned for every coast.
4. **Law.** Meter data belongs to the customer; some countries want it stored at home.

## Milestones that would prove us wrong early

| When | What must be true | If not |
|---|---|---|
| January 2027 | 40 talks; at least 10 say they compare several sites and pay for studies | The buyer is wrong: ask consultants instead |
| April 2027 | One paid pilot | The price or the proof is not enough |
| November 2027 | 15 to 20 paying accounts in 2 countries | Stay a tool for studies, not a subscription |
| End of 2028 | About 57 accounts, and estimates checked on 20 to 30 places | The middle path is out of reach |
