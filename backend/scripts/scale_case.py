"""The 100 million dollar case as a sum that anybody can repeat: python scripts/scale_case.py

It is a scenario, not a forecast. Prices, first-year numbers and the final mix come from
`app/data/demand_assumptions.json` (our assumptions; no customer has agreed to them). Everything
else that is assumed stands in ASSUMED, with the reason. Change a number and run it again.
"""

import json
import math
from pathlib import Path
from typing import Any

FILE = Path(__file__).resolve().parents[1] / "app" / "data" / "demand_assumptions.json"
TARGET_USD = 100_000_000
ASSUMED: dict[str, Any] = {
    "studyCostShare": 0.5,  # a regional study is people's work; half of its price is a guess
    "growthPerYear": {"Careful": 2, "Middle": 3, "Hopeful": 4},  # accounts, times per year, net
    "requestsPerCheck": 20,  # clicks and what-if cases around one site check
    "workdaysPerMonth": 22,
    "peakHourShare": 0.2,  # a fifth of the day's work in the busiest hour
    "accountsPerSupporter": 200,
}
# Measured by us, see backend/docs/PROGRESS.md and docs/HOSTING.md
MEASURED = {"laptopAtOnce": 20, "laptopMedianSeconds": 0.29, "freePlans": 60, "freeSlowest": 4.0}


def compute(business: dict[str, Any]) -> dict[str, Any]:
    big = business["usd100m"]
    enterprise = big["enterprise"]["count"] * big["enterprise"]["usdPerMonth"] * 12
    teams = big["business"]["count"] * big["business"]["usdPerMonth"] * 12
    studies = big["studies"]["count"] * big["studies"]["usd"]
    accounts = big["enterprise"]["count"] + big["business"]["count"]
    subscriptions = enterprise + teams

    cost_share = business["businessPlanCostUsdPerMonth"] / big["business"]["usdPerMonth"]
    gross = subscriptions * (1 - cost_share) + studies * (1 - ASSUMED["studyCostShare"])
    per_account = subscriptions / accounts
    first = business["firstYear"]
    first_per_account = first["subscriptionsUsdPerMonth"] * 12 / first["accounts"]

    paths = {}
    for name, times in ASSUMED["growthPerYear"].items():
        in_year_5 = min(accounts, first["accounts"] * times**4)
        paths[name] = {
            "timesPerYear": times,
            "accountsYear5": in_year_5,
            "usdYear5": [round(in_year_5 * first_per_account), round(in_year_5 * per_account)],
            "yearsToTarget": round(1 + math.log(accounts / first["accounts"]) / math.log(times), 1),
        }

    checks = next(p["checks"] for p in business["plans"] if p["name"] == "Business")
    a_day = accounts * (checks * ASSUMED["requestsPerCheck"] / ASSUMED["workdaysPerMonth"] + 1)
    return {
        "revenueUsd": enterprise + teams + studies,
        "enterpriseUsd": enterprise,
        "teamsUsd": teams,
        "studiesUsd": studies,
        "accounts": accounts,
        "accountsIfOnlyTeams": math.ceil(TARGET_USD / (big["business"]["usdPerMonth"] * 12)),
        "usdPerAccountYear": round(per_account),
        "usdPerAccountFirstYear": round(first_per_account),
        "servingCostShare": round(cost_share, 3),
        "grossMarginPct": round(100 * gross / (enterprise + teams + studies)),
        # the most one new customer may cost, if the money must be back within 12 months
        "mostUsdToWinOne": round(per_account * (1 - cost_share)),
        "paths": paths,
        "requestsPerDay": round(a_day),
        "requestsPerSecondBusiestHour": round(a_day * ASSUMED["peakHourShare"] / 3600, 1),
        "laptopPerSecond": round(MEASURED["laptopAtOnce"] / MEASURED["laptopMedianSeconds"]),
        "freeServerPerSecond": round(MEASURED["freePlans"] / 3 / MEASURED["freeSlowest"]),
        "supporters": math.ceil(accounts / ASSUMED["accountsPerSupporter"]),
    }


def main() -> None:
    business = json.loads(FILE.read_text(encoding="utf-8"))["business"]
    print(json.dumps({"case": compute(business), "assumed": ASSUMED}, indent=2))


if __name__ == "__main__":
    main()
