"""Write one sentence of context for each piece of the documents: app/data/rag_context.json.

Run it when `rag_docs/` changes, then load the documents again:

    docker compose exec api python scripts/build_rag_context.py
    docker compose exec api python -m app.cli ingest-docs

One question per document, so 10 questions in all. The model sees the whole document and all its
pieces and says where each piece belongs. A sentence with a number that is not in the document is
refused. Documents that did not change keep their sentences. Only the search reads these
sentences; they are never shown as an answer.
"""

import json
import re
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app.services import chat_service, rag_service  # noqa: E402

PROMPT = (
    "You get a document and its numbered pieces. For each piece write ONE sentence of at most 30 "
    "words that says which document and topic it belongs to, so that a search finds it. Use no "
    'number that is not in the document. Reply with JSON only: {"contexts": ["...", "..."]}, one '
    "entry per piece, in the same order."
)


def numbers(text: str) -> set[str]:
    return set(re.findall(r"\d+(?:[.,]\d+)*", text))


def main() -> None:
    client, out = chat_service.get_client(), {}
    path_out = rag_service.CONTEXT_PATH
    old = json.loads(path_out.read_text(encoding="utf-8")) if path_out.is_file() else {}
    for path in sorted(rag_service.DEFAULT_RAG_DOCS_DIR.glob("*.md")):
        text = path.read_text(encoding="utf-8")
        pieces = rag_service.chunk_markdown(text)
        keys = [rag_service.chunk_key(path.name, piece) for piece in pieces]
        if all(key in old for key in keys):
            out.update({key: old[key] for key in keys})
            continue
        listed = "\n\n".join(f"[{i}] {piece}" for i, piece in enumerate(pieces, start=1))
        for turn, model in enumerate(chat_service.get_models() * 2):
            try:
                answer = client.chat.completions.create(
                    model=model,
                    messages=[
                        {"role": "system", "content": PROMPT},
                        {"role": "user", "content": f"{path.name}\n\n{text}\n\nPIECES\n{listed}"},
                    ],
                    response_format={"type": "json_object"},
                    max_tokens=3000,
                    temperature=0.0,
                )
                found = json.loads(answer.choices[0].message.content)["contexts"]
                assert len(found) == len(pieces) and all(isinstance(s, str) for s in found)
                assert all(numbers(s) <= numbers(text) | numbers(path.name) for s in found)
                break
            except Exception as exc:  # the next model tries
                print(path.name, model, type(exc).__name__)
                if turn == 2:
                    time.sleep(20)  # the free limit counts per minute
        else:
            raise SystemExit(f"No usable sentences for {path.name}. Run it again.")
        out.update({key: text.strip() for key, text in zip(keys, found, strict=True)})
        path_out.write_text(
            json.dumps({**old, **out}, indent=1, ensure_ascii=False) + "\n",
            encoding="utf-8",
            newline="\n",
        )
        print(path.name, len(pieces), model)
    path_out.write_text(
        json.dumps(out, indent=1, ensure_ascii=False) + "\n", encoding="utf-8", newline="\n"
    )
    print(len(out), "sentences")


if __name__ == "__main__":
    main()
