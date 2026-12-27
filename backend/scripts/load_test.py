"""Load test on this computer: many visitors at the same time, each with an address of its own.

    docker compose exec api python scripts/load_test.py

Starts a second copy of the API on port 8011 and stops it afterwards. With a name behind it
(`load_test.py small:8000 1 3 10`) it asks a container of that name in the same Docker network, for
that many visitors. It refuses names with a dot: a load test against a public server would only
disturb real visitors. Prints one line of JSON for each step. No language model is asked and
nothing is saved.
"""

import asyncio
import json
import os
import random
import statistics
import subprocess
import sys
import time

import httpx

BASE = "http://127.0.0.1:8011"
STEPS = (10, 25, 50, 100)  # visitors at the same time
SECONDS = 10


async def visitor(n: int, end: float, seen: list[tuple[str, int, float]]) -> None:
    rng = random.Random(n)
    days = [f"2026-{m:02d}-{d:02d}" for m in (3, 5, 6, 9) for d in (22, 23, 24)]
    # Render's proxy tells the address like this; here each visitor gets its own
    headers = {"CF-Connecting-IP": f"10.0.{n // 250}.{n % 250 + 1}"}
    async with httpx.AsyncClient(base_url=BASE, timeout=30, headers=headers) as c:
        while time.monotonic() < end:
            pick = rng.random()
            start = time.perf_counter()
            try:
                if pick < 0.5:
                    kind, body = "day plan", {"day": rng.choice(days), "windMw": 1000}
                    r = await c.post("/api/v1/demand/plan", json=body)
                elif pick < 0.7:
                    kind, r = "months ahead", await c.get("/api/v1/demand/months")
                elif pick < 0.9:
                    kind, r = "sealed days", await c.get("/api/v1/demand/days")
                else:
                    body = {"lat": 21.375, "lon": 91.825, "count": 30, "model": "g36"}
                    body |= {"capexBdtPerMw": 350_000_000, "tariffBdtPerMwh": 14_700}
                    kind = "wind plant"
                    r = await c.post("/api/v1/site-design/plant", json=body)
                code = r.status_code
            except httpx.HTTPError:
                code = 0
            seen.append((kind, code, 1000 * (time.perf_counter() - start)))
            await asyncio.sleep(rng.uniform(0.5, 1.5))  # people look before they press again


async def step(visitors: int) -> dict:
    seen: list[tuple[str, int, float]] = []
    end = time.monotonic() + SECONDS
    await asyncio.gather(*(visitor(n, end, seen) for n in range(visitors)))
    out = {"visitors": visitors, "questions": len(seen), "perSecond": round(len(seen) / SECONDS, 1)}
    out["failed"] = sum(code == 0 or code >= 500 for _, code, _ in seen)
    out["refused"] = sum(400 <= code < 500 for _, code, _ in seen)
    times = sorted(ms for _, code, ms in seen if code == 200)
    if times:
        out["medianMs"] = round(statistics.median(times))
        out["p95Ms"] = round(times[int(0.95 * (len(times) - 1))])
    return out


def measure(steps: tuple[int, ...]) -> None:
    for _ in range(240):
        try:
            if httpx.get(f"{BASE}/health", timeout=5).status_code == 200:
                break
        except httpx.HTTPError:
            time.sleep(0.5)
    else:
        raise SystemExit("The server did not start.")
    asyncio.run(step(2))  # the first answers fill the caches
    for visitors in steps:
        print(json.dumps(asyncio.run(step(visitors))), flush=True)
    # One address that asks far too often must be slowed down, not answered
    with httpx.Client(base_url=BASE, headers={"CF-Connecting-IP": "10.9.9.9"}, timeout=30) as c:
        codes = [c.get("/api/v1/demand/months").status_code for _ in range(140)]
    print(json.dumps({"oneAddress": 140, "slowedDown": codes.count(429)}))


def main() -> int:
    global BASE
    if len(sys.argv) > 1:
        if "." in sys.argv[1] or "/" in sys.argv[1]:
            raise SystemExit("Only a container of the local Docker network, never a public server.")
        BASE = f"http://{sys.argv[1]}"
        measure(tuple(map(int, sys.argv[2:])) or STEPS)
        return 0
    env = os.environ | {"RENDER": "true", "GROQ_API_KEY": "", "GEMINI_API_KEY": ""}
    command = [sys.executable, "-m", "uvicorn", "app.main:app", "--port", "8011"]
    quiet = subprocess.DEVNULL
    server = subprocess.Popen(command, env=env, stdout=quiet, stderr=quiet)
    try:
        measure(STEPS)
    finally:
        server.terminate()
        server.wait(10)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
