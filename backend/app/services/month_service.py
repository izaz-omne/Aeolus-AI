"""The country's electricity use in the next six months, written down before they begin.

Two views of each month are averaged: the same month of the last two years brought to today's
level, and a small AI model (linear, with the season and the yearly growth). Both were chosen on
2024 and 2025; 2026 was then used once. `python -m app.cli seal-months` reads the operator's log
for finished months, forecasts the next six and writes a file that is never opened again.
"""

import json
from datetime import UTC, date, datetime, timedelta
from functools import lru_cache
from pathlib import Path
from typing import Any

import httpx
import numpy as np

from app.core.errors import AppError
from app.services import demand_service as d
from app.services import sealed_service

LOG = d.DATA / "month_log.json"
FOLDER = d.DATA / "sealed" / "months"
AHEAD = 6
DAYS_LEAST = 15  # fewer complete days do not make a month
GROWTH_MONTHS = 6
HALF_LIFE, PENALTY = 24, 1.0  # months until an old month counts half; how strict the AI is held
BAND_PROMISE, BAND_MONTHS = 0.8, 12  # the band looks at the misses of the last year
TEST_YEAR = 2026
KINDS = ("peakMw", "meanMw")  # highest hour of a usual day; average of all hours

Months = dict[int, tuple[float, float]]  # {year * 12 + month - 1: one value for each kind}


def number(year: int, month: int) -> int:
    return year * 12 + month - 1


def name(n: int) -> str:
    return f"{n // 12}-{n % 12 + 1:02d}"


def _read() -> dict[str, Any]:
    return json.loads(LOG.read_text(encoding="utf-8"))


@lru_cache(maxsize=1)
def months() -> Months:
    rows = _read()["months"]
    return {number(*map(int, k.split("-"))): tuple(v[1:]) for k, v in rows.items()}


def _level(known: Months, now: int, back: int, kind: int) -> float | None:
    """How much more is used today than `back` months ago, from the last half-year."""
    then = [(n, n - back) for n in range(now - GROWTH_MONTHS + 1, now + 1)]
    grown = [known[a][kind] / known[b][kind] for a, b in then if a in known and b in known]
    return float(np.mean(grown)) if grown else None


def _years_before(known: Months, now: int, month: int, kind: int) -> float:
    levels = {b: _level(known, now, b, kind) for b in (12, 24) if month - b in known}
    return float(np.mean([known[month - b][kind] * v for b, v in levels.items() if v is not None]))


def _signs(n: int) -> list[float]:
    turn = 2 * np.pi * (n % 12) / 12
    return [n / 12, *(g(j * turn) for j in (1, 2, 3) for g in (np.sin, np.cos))]


def _ai(known: Months, now: int, month: int, kind: int) -> float:
    ids = sorted(known)
    x, y = np.array([_signs(n) for n in ids]), np.log([known[n][kind] for n in ids])
    w = 0.5 ** ((now - np.array(ids)) / HALF_LIFE)
    mid, wide = x.mean(axis=0), x.std(axis=0)
    wide = np.where(wide == 0, 1.0, wide)
    z = (x - mid) / wide
    zm, ym = w @ z / w.sum(), w @ y / w.sum()
    side = (z - zm) * w[:, None]
    slope = np.linalg.solve(side.T @ (z - zm) + PENALTY * np.eye(z.shape[1]), side.T @ (y - ym))

    def say(n: int) -> float:
        return float(ym + ((np.array(_signs(n)) - mid) / wide - zm) @ slope)

    late = [np.log(known[n][kind]) - say(n) for n in range(now - 2, now + 1) if n in known]
    return float(np.exp(say(month) + np.mean(late) / 2))  # half of the latest gap stays


def forecast(log: Months, now: int, month: int, kind: int) -> float:
    """`now` is the last month that is known; nothing after it is looked at."""
    known = {n: v for n, v in log.items() if n <= now}
    return (_years_before(known, now, month, kind) + _ai(known, now, month, kind)) / 2


@lru_cache(maxsize=1)
def _misses() -> dict[tuple[int, int, int], float]:
    """{(kind, month, months ahead): real / forecast - 1} for each month since 2024."""
    log = months()
    return {
        (k, m, h): log[m][k] / forecast(log, m - h, m, k) - 1
        for k in range(len(KINDS))
        for m in sorted(log)
        if m >= number(2024, 1)
        for h in range(1, AHEAD + 1)
        if m - h in log
    }


def band(kind: int, now: int, last: int = BAND_MONTHS) -> float:
    """Half the width, from the misses that were known in the month `now`."""
    past = np.sort(
        [abs(v) for (k, m, _), v in _misses().items() if k == kind and now - last < m <= now]
    )
    at = int(np.ceil(BAND_PROMISE * (len(past) + 1)))
    return float(past[min(at, len(past)) - 1])


def test() -> dict[str, Any]:
    """The one test on 2026, for the highest hour of a usual day."""
    log, year = months(), range(number(TEST_YEAR, 1), number(TEST_YEAR, 12) + 1)
    cases = [(m, h) for m in year if m in log for h in range(1, AHEAD + 1)]
    fixed = band(0, number(TEST_YEAR - 1, 12))

    def miss(guess: Any) -> float:
        return round(100 * float(np.mean([abs(guess(m, h) / log[m][0] - 1) for m, h in cases])), 1)

    off = {c: abs(_misses()[(0, *c)]) for c in cases}
    said = {c: forecast(log, c[0] - c[1], c[0], 0) for c in cases}
    return {
        "year": TEST_YEAR,
        "cases": len(cases),
        "months": len({m for m, _ in cases}),
        "missPct": miss(lambda m, h: said[(m, h)]),
        "nextMonthMissPct": round(
            100 * float(np.mean([abs(v / log[m][0] - 1) for (m, h), v in said.items() if h == 1])),
            1,
        ),
        "lastYearMissPct": miss(lambda m, h: log[m - 12][0]),
        "lastMonthMissPct": miss(lambda m, h: log[m - h][0]),
        "bandPromisePct": round(100 * BAND_PROMISE),
        "firstBandHeldPct": round(100 * float(np.mean([v <= fixed for v in off.values()]))),
        "bandHeldPct": round(
            100 * float(np.mean([v <= band(0, m - h) for (m, h), v in off.items()]))
        ),
    }


def make(now: datetime) -> dict[str, Any]:
    log, here = months(), now.astimezone(d.DHAKA).date()
    last = max(log)
    if last != number(here.year, here.month):
        raise AppError("The log does not reach this month yet.", code="LOG_TOO_OLD")
    rows = []
    for month in range(last + 1, last + 1 + AHEAD):
        peak, mean = (forecast(log, last, month, k) for k in range(2))
        first = date(month // 12, month % 12 + 1, 1)
        days = ((first + timedelta(days=32)).replace(day=1) - first).days
        b = band(0, last)
        rows.append(
            {
                "month": name(month),
                "peakMw": round(peak),
                "lowMw": round(peak * (1 - b)),
                "highMw": round(peak * (1 + b)),
                "energyGwh": round(mean * 24 * days / 1000),
                "lastYearPeakMw": round(log[month - 12][0]),
            }
        )
    body = {
        "madeAt": now.astimezone(UTC).isoformat(timespec="seconds"),
        "knownUntil": _read()["readUntil"],
        "bandPct": round(100 * band(0, last), 1),
        "months": rows,
    }
    return body | {"sha256": sealed_service._digest(body)}


def _full_days(rows: dict[datetime, list[float]], year: int, month: int) -> dict[date, list[float]]:
    by_day: dict[date, list[float]] = {}
    for t, v in rows.items():
        if (t.year, t.month) == (year, month):
            by_day.setdefault(t.date(), []).append(sum(v))
    return {day: h for day, h in by_day.items() if len(h) >= 21}


def _last_full_day(rows: dict[datetime, list[float]], year: int, month: int) -> date:
    return max(_full_days(rows, year, month))


def _of_month(rows: dict[datetime, list[float]], year: int, month: int) -> list[float] | None:
    full = list(_full_days(rows, year, month).values())
    if len(full) < DAYS_LEAST:
        return None
    peak, mean = np.mean([max(h) for h in full]), np.mean([np.mean(h) for h in full])
    return [len(full), round(float(peak), 1), round(float(mean), 1)]


def update_log(now: datetime) -> None:
    """Reads this month and the one before from the operator's page and saves their averages."""
    here, saved = now.astimezone(d.DHAKA).date(), _read()
    n = number(here.year, here.month)
    url = d.assumptions()["gridLogUrl"]
    agent = {"User-Agent": "Mozilla/5.0 (compatible; research reader)"}
    with httpx.Client(timeout=20.0, headers=agent, verify=d._tls()) as c:
        for m in (n - 1, n):
            year, month, seen = m // 12, m % 12 + 1, {}
            for page in range(1, 40):
                r = c.get(url, params={"search": f"{month:02d}-{year}", "page": page})
                r.raise_for_status()
                rows = d.parse_page(r.text)
                seen |= {t: v for t, v in rows.items() if t not in seen}
                if "<td" not in r.text:
                    break
            row = _of_month(seen, year, month)
            if row is not None:
                saved["months"][name(m)] = row
                saved["readUntil"] = _last_full_day(seen, year, month).isoformat()
    LOG.write_text(json.dumps(saved, indent=1) + "\n", encoding="utf-8")
    months.cache_clear()
    _misses.cache_clear()


def seal(now: datetime | None = None) -> dict[str, Any]:
    now = now or datetime.now(UTC)
    content = make(now)
    FOLDER.mkdir(parents=True, exist_ok=True)
    path = FOLDER / f"{content['months'][0]['month']}.json"
    try:
        sealed_service._write(path, content, "x")
    except FileExistsError as exc:
        raise AppError("The next months are already sealed.", code="ALREADY_SEALED") from exc
    return content


def _files() -> list[Path]:
    return sorted(FOLDER.glob("20??-??.json")) if FOLDER.is_dir() else []


@lru_cache(maxsize=1)
def outlook() -> dict[str, Any]:
    """Every sealed outlook, newest first, marked by the months that are over by now."""
    log, out = months(), []
    until = date.fromisoformat(_read()["readUntil"])
    for path in _files():
        content = json.loads(path.read_text(encoding="utf-8"))
        given = content.pop("sha256", None)
        made = datetime.fromisoformat(content["madeAt"]).astimezone(d.DHAKA).date()
        for row in content["months"]:
            n = number(*map(int, row["month"].split("-")))
            over = n in log and n < number(until.year, until.month)
            row["realPeakMw"] = round(log[n][0]) if over else None
        out.append(
            content
            | {
                "sha256": given,
                "unchanged": given == sealed_service._digest(
                    content | {"months": [
                        {k: v for k, v in r.items() if k != "realPeakMw"} for r in content["months"]
                    ]}
                ),
                "beforeTheMonths": made.isoformat()[:7] < content["months"][0]["month"],
            }
        )  # fmt: skip
    past = sorted(log)[-12:]
    return {
        "sealed": out[::-1],
        "past": [{"month": name(n), "peakMw": round(log[n][0])} for n in past],
        "test": test(),
        "logFrom": name(min(log)),
    }
