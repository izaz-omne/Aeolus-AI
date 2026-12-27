"""How many AI tokens do ten usual questions cost? Asks the real AI, so it needs GROQ_API_KEY.

    python scripts/token_report.py before.json           # ask all questions, save the counts
    python scripts/token_report.py after.json 3 7        # only questions 3 and 7

It makes its own user with two sites in the local database and deletes them at the end.
"""

import asyncio
import json
import sys
import time
import uuid
from pathlib import Path

from app.core.config import get_settings
from app.db.session import get_sessionmaker
from app.models.user import User
from app.schemas.chat import ChatIn, ChatMessage
from app.schemas.sites import SiteCreate
from app.services import chat_service, site_service

EARLIER = [
    ChatMessage(role="user", content="How much energy does this site make?"),
    ChatMessage(
        role="assistant",
        content="The careful physics number and the AI number are both on the Yield tab.",
    ),
]
QUESTIONS: list[tuple[str, bool, bool]] = [  # question, about the open site?, earlier messages?
    ("What is the annual energy yield of this site?", True, False),
    ("Compare my two sites. Which one makes more energy?", False, False),
    ("What does this plant cost and what is the payback time?", True, False),
    (
        "Suggest the best place for a 100 MW wind farm near Cox's Bazar. Do not save it.",
        False,
        False,
    ),
    ("How does Aeolus AI correct the wind data, and how accurate is it?", False, False),
    ("How much could moving demand on 23 September cut the evening peak?", False, False),
    ("Open the map in 3D.", False, False),
    ("Hello, what can you do?", False, False),
    ("And with 20 turbines instead?", True, True),
    ("Which places in Bangladesh have the strongest wind?", False, False),
]


async def ask(user: User, site_id: uuid.UUID | None, text: str, earlier: bool) -> dict:
    body = ChatIn(
        messages=[*(EARLIER if earlier else []), ChatMessage(role="user", content=text)],
        site_id=site_id,
    )
    out: dict = {"question": text, "agents": [], "steps": [], "answer": "", "waited": 0}
    begin = time.monotonic()
    with get_sessionmaker()() as db:
        stream = await chat_service.open_chat_sse_stream(db, user, body)
        async for frame in stream:
            raw = frame.removeprefix("data: ").strip()
            if raw == "[DONE]":
                break
            e = json.loads(raw)
            kind = e.get("event")
            if kind == "plan":
                out["agents"], out["by"] = [a["id"] for a in e["agents"]], e["routed_by"]
            elif kind == "step_start":
                out["steps"].append(e["label"])
            elif kind == "waiting":
                out["waited"] += e["seconds"]
            elif kind == "tokens":
                out["tokens"] = {k: e[k] for k in ("calls", "read", "written", "reused")}
            elif e.get("type") == "token":
                out["answer"] += e["text"]
            elif e.get("type") == "error":
                out["error"] = e["text"]
    out["seconds"] = round(time.monotonic() - begin - out["waited"], 1)
    return out


async def run(user: User, site_id: uuid.UUID, wanted: list[int]) -> list[dict]:
    rows = []
    for n in wanted:
        text, about_site, earlier = QUESTIONS[n - 1]
        row = await ask(user, site_id if about_site else None, text, earlier)
        rows.append({"n": n, **row})
        t = row.get("tokens", {})
        print(
            f"{n:2} {t.get('calls', 0)} calls  read {t.get('read', 0):6}  written "
            f"{t.get('written', 0):5}  {row['seconds']:5} s  {'+'.join(row['agents'])} "
            f"({row.get('by')}) {len(row['steps'])} tools {row.get('error', '')[:60]}",
            flush=True,
        )
        await asyncio.sleep(4)  # the free plan allows only so many tokens a minute
    return rows


def main() -> None:
    if get_settings().environment == "production":
        raise SystemExit("Only for a local database.")
    target = Path(sys.argv[1])
    wanted = [int(a) for a in sys.argv[2:]] or list(range(1, len(QUESTIONS) + 1))
    with get_sessionmaker()() as db:
        user = User(email=f"tokens-{uuid.uuid4().hex[:8]}@example.com", password_hash="-")
        db.add(user)
        db.commit()
        db.refresh(user)
        try:
            site = site_service.create_site(
                db, user, SiteCreate(name="Token test A", lat=21.45, lon=91.95, count=12)
            )
            site_service.create_site(
                db, user, SiteCreate(name="Token test B", lat=21.75, lon=90.2, count=12)
            )
            rows = asyncio.run(run(user, site.id, wanted))
        finally:
            db.rollback()
            db.delete(db.get(User, user.id))
            db.commit()
    good = [r["tokens"] for r in rows if "tokens" in r]
    print("sum", {k: sum(t[k] for t in good) for k in ("calls", "read", "written", "reused")})
    target.write_text(json.dumps(rows, ensure_ascii=False, indent=1), encoding="utf-8")


if __name__ == "__main__":
    main()
