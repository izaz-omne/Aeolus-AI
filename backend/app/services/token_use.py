"""Counts the tokens that one chat question costs, from the numbers Groq sends with each answer.

One question can need several AI calls: choose the specialist, check for tricks, reword a search,
and one call per round of tools. All of them add to the same count.
"""

import logging
from contextvars import ContextVar
from dataclasses import dataclass
from typing import Any

logger = logging.getLogger(__name__)


@dataclass
class Tally:
    calls: int = 0
    read: int = 0  # tokens the AI had to read
    written: int = 0  # tokens the AI wrote, thinking included
    reused: int = 0  # of `read`: the start of a prompt that Groq still had in memory

    def as_dict(self) -> dict[str, int]:
        return {
            "calls": self.calls,
            "read": self.read,
            "written": self.written,
            "reused": self.reused,
        }


_now: ContextVar[Tally | None] = ContextVar("tokens_of_this_question", default=None)


def start() -> Tally:
    tally = Tally()
    _now.set(tally)
    return tally


def add(kind: str, usage: Any) -> None:
    """`usage` is the block Groq sends with an answer; anything else is ignored."""
    tally, read = _now.get(), getattr(usage, "prompt_tokens", None)
    if not isinstance(read, int):
        return
    written = getattr(usage, "completion_tokens", None)
    written = written if isinstance(written, int) else 0
    reused = getattr(getattr(usage, "prompt_tokens_details", None), "cached_tokens", None)
    reused = reused if isinstance(reused, int) else 0
    logger.info(
        "AI call",
        extra={"kind": kind, "tokens_read": read, "tokens_written": written, "reused": reused},
    )
    if tally is not None:
        tally.calls += 1
        tally.read += read
        tally.written += written
        tally.reused += reused
