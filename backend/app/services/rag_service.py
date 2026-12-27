"""RAG documentation ingestion, Gemini embedding client, and document search.

The chat search (`retrieve_chat_context`) joins three lists of text pieces with reciprocal rank
fusion, `1 / (60 + place)`:

    meaning    cosine similarity in pgvector
    keywords   PostgreSQL full-text search, also when Gemini cannot be reached
    concepts   a small graph: pieces that share the question's concepts, or a neighbour's

Each piece is embedded together with one sentence that says where it belongs (`rag_context.json`).
Pieces that say nearly the same are dropped. If nothing fits well, a small model may word the
question once more (`self_check`); if still nothing fits, no document is given to the chat.

Embeddings use Google's free-tier ``gemini-embedding-001`` model truncated to 768
dimensions via REST (`httpx`) to keep the runtime image under Render's 512 MB RAM budget.
Truncated Matryoshka vectors are L2-normalized before storage and cosine search.
"""

import hashlib
import json
import logging
import math
import re
from collections import defaultdict
from collections.abc import Callable, Sequence
from dataclasses import dataclass
from functools import lru_cache
from pathlib import Path
from typing import Any

import httpx
from sqlalchemy import delete, func, select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.errors import AppError, FieldValidationError
from app.models.doc_chunk import EMBEDDING_DIM, DocChunk
from app.schemas.docs import DocSearchHitOut

logger = logging.getLogger(__name__)

EMBEDDING_MODEL = "gemini-embedding-001"
GEMINI_EMBED_URL = (
    f"https://generativelanguage.googleapis.com/v1beta/models/{EMBEDDING_MODEL}:embedContent"
)
GEMINI_BATCH_EMBED_URL = (
    f"https://generativelanguage.googleapis.com/v1beta/models/{EMBEDDING_MODEL}:batchEmbedContents"
)
DEFAULT_RAG_DOCS_DIR = Path(__file__).resolve().parents[2] / "rag_docs"
DEFAULT_TOP_K = 4
RETRYABLE_STATUS_CODES = {429, 500, 502, 503, 504}
REQUEST_TIMEOUT_S = 30.0
CONTEXT_PATH = Path(__file__).resolve().parents[1] / "data" / "rag_context.json"
FUSION_K = 60
SAME_TEXT_FROM = 0.985  # cosine between two pieces: above this they say the same
WEAK_BELOW = 0.60  # best cosine below this: the self-check looks again
CONCEPTS: dict[str, str] = {
    "wind speed": r"wind speed|m/s|mean wind",
    "weibull": r"weibull",
    "capacity factor": r"capacity factor|\bcf\b",
    "energy yield": r"\baep\b|energy yield|annual energy|gwh|mwh",
    "ai correction": r"correction|log-linear|training farm|extrapolat",
    "wake": r"\bwakes?\b|between turbines|spacing",
    "turbine": r"turbine class|rotor|hub height|rated power|\blayout",
    "storm": r"cyclone|storm",
    "sea": r"offshore|depth|\bsea\b|bay of bengal",
    "coast": r"coastal|cox'?s bazar|kutubdia|teknaf|sandwip",
    "inland": r"inland|mainland",
    "money": r"\blcoe\b|\bnpv\b|\birr\b|tariff|capex|financial",
    "bank study": r"bankable|screening|wind mast|met mast",
    "demand": r"demand|peak|load|power cut|outage",
    "flexible use": r"shift|flexib|charging|cooling|irrigation",
    "data": r"era5|reanalysis|dataset|data source",
}


class RagUnavailableError(AppError):
    status_code = 503
    code = "RAG_UNAVAILABLE"


@dataclass(frozen=True)
class IngestSummary:
    """Result summary for `ingest_docs` and the `ingest-docs` CLI."""

    files_processed: int
    chunks_ingested: int
    sources: list[str]


def _require_gemini_key() -> str:
    key = get_settings().gemini_api_key
    if key is None:
        raise RagUnavailableError("RAG embeddings are not configured (GEMINI_API_KEY is empty).")
    return key.get_secret_value()


@lru_cache(maxsize=1)
def _contexts() -> dict[str, str]:
    if not CONTEXT_PATH.is_file():
        return {}
    return json.loads(CONTEXT_PATH.read_text(encoding="utf-8"))


def chunk_key(source: str, content: str) -> str:
    return hashlib.sha256(f"{source}\n{content}".encode()).hexdigest()[:16]


def with_context(source: str, content: str) -> str:
    """The piece with its one sentence of context, as it is embedded and searched."""
    context = _contexts().get(chunk_key(source, content))
    return f"{context}\n\n{content}" if context else content


def concepts_in(text: str) -> frozenset[str]:
    low = text.lower()
    return frozenset(name for name, pattern in CONCEPTS.items() if re.search(pattern, low))


def normalize_embedding(values: Sequence[float]) -> list[float]:
    """Validate 768-d embedding values and return an L2-normalized list of floats."""
    if len(values) != EMBEDDING_DIM:
        raise RagUnavailableError(
            f"Gemini embedding returned {len(values)} dimensions; expected {EMBEDDING_DIM}.",
            status_code=502,
        )
    floats: list[float] = []
    sq_sum = 0.0
    for val in values:
        f = float(val)
        if not math.isfinite(f):
            raise RagUnavailableError(
                "Gemini embedding returned a non-finite coordinate.",
                status_code=502,
            )
        floats.append(f)
        sq_sum += f * f
    norm = math.sqrt(sq_sum)
    if norm <= 0.0:
        raise RagUnavailableError("Gemini embedding returned a zero vector.", status_code=502)
    return [f / norm for f in floats]


def _post_gemini(
    url: str,
    payload: dict[str, Any],
    *,
    client: httpx.Client | None = None,
) -> dict[str, Any]:
    api_key = _require_gemini_key()
    headers = {
        "Content-Type": "application/json",
        "x-goog-api-key": api_key,
    }
    try:
        if client is not None:
            response = client.post(url, json=payload, headers=headers, timeout=REQUEST_TIMEOUT_S)
        else:
            with httpx.Client(timeout=REQUEST_TIMEOUT_S) as owned_client:
                response = owned_client.post(url, json=payload, headers=headers)
    except httpx.RequestError as exc:
        raise RagUnavailableError(f"Could not reach Gemini embeddings API: {exc}") from exc

    if response.status_code != 200:
        status = 503 if response.status_code in RETRYABLE_STATUS_CODES else 502
        raise RagUnavailableError(
            f"Gemini embeddings error {response.status_code}.",
            status_code=status,
        )
    try:
        data = response.json()
    except ValueError as exc:
        raise RagUnavailableError(
            "Gemini embeddings returned invalid JSON.", status_code=502
        ) from exc
    if not isinstance(data, dict):
        raise RagUnavailableError(
            "Gemini embeddings returned unexpected payload type.",
            status_code=502,
        )
    return data


def embed_text(
    text: str,
    *,
    task_type: str = "RETRIEVAL_QUERY",
    client: httpx.Client | None = None,
) -> list[float]:
    """Embed a single query/document string via Gemini `gemini-embedding-001` at 768 dims."""
    payload = {
        "model": f"models/{EMBEDDING_MODEL}",
        "content": {"parts": [{"text": text}]},
        "taskType": task_type,
        "outputDimensionality": EMBEDDING_DIM,
    }
    data = _post_gemini(GEMINI_EMBED_URL, payload, client=client)
    embedding = data.get("embedding")
    if not isinstance(embedding, dict) or not isinstance(embedding.get("values"), list):
        raise RagUnavailableError(
            "Gemini embedContent response missing embedding.values.",
            status_code=502,
        )
    return normalize_embedding(embedding["values"])


def embed_documents(
    texts: Sequence[str],
    *,
    batch_size: int = 50,
    client: httpx.Client | None = None,
) -> list[list[float]]:
    """Embed multiple document chunks in batches via `batchEmbedContents`."""
    if not texts:
        return []
    if batch_size < 1:
        raise ValueError("batch_size must be at least 1")

    vectors: list[list[float]] = []
    for start in range(0, len(texts), batch_size):
        batch = texts[start : start + batch_size]
        payload = {
            "requests": [
                {
                    "model": f"models/{EMBEDDING_MODEL}",
                    "content": {"parts": [{"text": text}]},
                    "taskType": "RETRIEVAL_DOCUMENT",
                    "outputDimensionality": EMBEDDING_DIM,
                }
                for text in batch
            ]
        }
        data = _post_gemini(GEMINI_BATCH_EMBED_URL, payload, client=client)
        raw_embeddings = data.get("embeddings")
        if not isinstance(raw_embeddings, list) or len(raw_embeddings) != len(batch):
            raise RagUnavailableError(
                "Gemini batchEmbedContents response count mismatch.",
                status_code=502,
            )
        for item in raw_embeddings:
            if not isinstance(item, dict) or not isinstance(item.get("values"), list):
                raise RagUnavailableError(
                    "Gemini batchEmbedContents item missing values.",
                    status_code=502,
                )
            vectors.append(normalize_embedding(item["values"]))
    return vectors


def _split_oversized_block(block: str, max_chars: int, overlap_chars: int) -> list[str]:
    pieces: list[str] = []
    start = 0
    length = len(block)
    while start < length:
        end = min(length, start + max_chars)
        if end < length:
            split_at = block.rfind(" ", start + max_chars // 2, end)
            if split_at > start:
                end = split_at
        piece = block[start:end].strip()
        if piece:
            pieces.append(piece)
        if end >= length:
            break
        next_start = max(start + 1, end - overlap_chars)
        start = next_start
    return pieces


def chunk_markdown(
    text: str,
    *,
    max_chars: int = 900,
    overlap_chars: int = 120,
) -> list[str]:
    """Split markdown text into retrieval-friendly chunks along section/paragraph boundaries."""
    if max_chars <= 0:
        raise ValueError("max_chars must be positive")
    if overlap_chars < 0 or overlap_chars >= max_chars:
        raise ValueError("overlap_chars must satisfy 0 <= overlap_chars < max_chars")

    normalized = text.replace("\r\n", "\n").strip()
    if not normalized:
        return []

    sections: list[str] = []
    current_lines: list[str] = []
    for line in normalized.split("\n"):
        if line.startswith("#") and current_lines:
            section = "\n".join(current_lines).strip()
            if section:
                sections.append(section)
            current_lines = [line]
        else:
            current_lines.append(line)
    if current_lines:
        section = "\n".join(current_lines).strip()
        if section:
            sections.append(section)

    chunks: list[str] = []
    buffer = ""
    for section in sections:
        paragraphs = [p.strip() for p in section.split("\n\n") if p.strip()]
        for para in paragraphs:
            if len(para) > max_chars:
                if buffer:
                    chunks.append(buffer)
                    buffer = ""
                chunks.extend(_split_oversized_block(para, max_chars, overlap_chars))
                continue

            candidate = f"{buffer}\n\n{para}" if buffer else para
            if len(candidate) <= max_chars:
                buffer = candidate
            else:
                chunks.append(buffer)
                buffer = para
    if buffer:
        chunks.append(buffer)
    return chunks


def ingest_docs(
    db: Session,
    *,
    docs_dir: Path | None = None,
    embed_fn: Callable[[Sequence[str]], list[list[float]]] | None = None,
) -> IngestSummary:
    """Chunk all `rag_docs/*.md` files, embed them, and replace `doc_chunks` rows idempotently."""
    target_dir = docs_dir if docs_dir is not None else DEFAULT_RAG_DOCS_DIR
    if not target_dir.is_dir():
        raise AppError(
            f"RAG docs directory not found: {target_dir}",
            code="RAG_DOCS_MISSING",
            status_code=500,
        )

    files = sorted(p for p in target_dir.glob("*.md") if p.is_file())
    if not files:
        raise AppError(
            f"No markdown files found in {target_dir}",
            code="RAG_DOCS_EMPTY",
            status_code=500,
        )

    pending: list[tuple[str, int, str]] = []
    sources: list[str] = []
    for path in files:
        chunks = chunk_markdown(path.read_text(encoding="utf-8"))
        if not chunks:
            continue
        sources.append(path.name)
        for idx, chunk in enumerate(chunks):
            pending.append((path.name, idx, chunk))

    if not pending:
        raise AppError(
            f"Markdown files in {target_dir} produced no text chunks.",
            code="RAG_DOCS_EMPTY",
            status_code=500,
        )

    embedder = embed_fn if embed_fn is not None else embed_documents
    vectors = embedder([with_context(source, text) for source, _, text in pending])
    if len(vectors) != len(pending):
        raise RagUnavailableError(
            f"Embedding count ({len(vectors)}) did not match chunk count ({len(pending)}).",
            status_code=502,
        )

    db.execute(delete(DocChunk))
    db.add_all(
        [
            DocChunk(
                source=source,
                chunk_index=chunk_index,
                content=content,
                embedding=normalize_embedding(vector),
            )
            for (source, chunk_index, content), vector in zip(pending, vectors, strict=True)
        ]
    )
    db.commit()

    return IngestSummary(
        files_processed=len(sources),
        chunks_ingested=len(pending),
        sources=sources,
    )


def search_docs(
    db: Session,
    query: str,
    *,
    limit: int = DEFAULT_TOP_K,
    embed_fn: Callable[[str], list[float]] | None = None,
) -> list[DocSearchHitOut]:
    """Embed `query` and return the top `limit` matching chunks ordered by cosine similarity."""
    cleaned = query.strip()
    if not cleaned:
        raise FieldValidationError("q", "Query must not be blank.", "value_error")
    if limit < 1:
        raise FieldValidationError("limit", "limit must be at least 1.", "value_error")

    embedder = embed_fn if embed_fn is not None else embed_text
    query_vec = normalize_embedding(embedder(cleaned))

    distance_expr = DocChunk.embedding.cosine_distance(query_vec).label("distance")
    stmt = (
        select(DocChunk.source, DocChunk.content, distance_expr)
        .order_by(distance_expr.asc(), DocChunk.source.asc(), DocChunk.chunk_index.asc())
        .limit(limit)
    )
    rows = db.execute(stmt).all()
    return [
        DocSearchHitOut(
            source=row.source,
            content=row.content,
            score=round(max(-1.0, min(1.0, 1.0 - float(row.distance))), 6),
        )
        for row in rows
    ]


def _fuse(lists: Sequence[Sequence[int]]) -> list[int]:
    """Reciprocal rank fusion of lists of row numbers, best first."""
    score: dict[int, float] = defaultdict(float)
    for ranked in lists:
        for place, i in enumerate(ranked, start=1):
            score[i] += 1.0 / (FUSION_K + place)
    return sorted(score, key=lambda i: (-score[i], i))


def _keyword_ranks(db: Session, query: str, rows: Sequence[DocChunk]) -> list[int]:
    """Rows with the question's words, by PostgreSQL's own full-text rank."""
    words = [w for w in re.findall(r"[a-z0-9]+", query.lower()) if len(w) > 2]
    if not words:
        return []
    ask = func.to_tsquery("english", " | ".join(dict.fromkeys(words)))
    texts = func.to_tsvector("english", DocChunk.content)
    stmt = select(DocChunk.id, func.ts_rank_cd(texts, ask).label("rank")).where(texts.op("@@")(ask))
    rank = {row.id: float(row.rank) for row in db.execute(stmt)}
    found = [i for i, r in enumerate(rows) if r.id in rank]
    return sorted(found, key=lambda i: (-rank[rows[i].id], i))


def _concept_ranks(query: str, rows: Sequence[DocChunk]) -> list[int]:
    """Walk the concept graph: pieces with the question's concepts, then their neighbours."""
    asked = concepts_in(query)
    if not asked:
        return []
    of = [concepts_in(with_context(r.source, r.content)) for r in rows]
    near = frozenset().union(*(c for c in of if asked <= c)) - asked
    score = [2 * len(asked & c) + 0.25 * len(near & c) if asked & c else 0.0 for c in of]
    return sorted((i for i, v in enumerate(score) if v > 0), key=lambda i: (-score[i], i))


def hybrid_search(
    db: Session,
    query: str,
    *,
    limit: int = DEFAULT_TOP_K,
    embed_fn: Callable[[str], list[float]] | None = None,
) -> tuple[list[DocSearchHitOut], float | None]:
    """The best pieces by meaning, keywords and concepts, and the best cosine (None: no Gemini)."""
    rows = list(db.scalars(select(DocChunk).order_by(DocChunk.source, DocChunk.chunk_index)))
    if not rows:
        return [], None
    cosine: list[float] | None = None
    try:
        ask = normalize_embedding((embed_fn or embed_text)(query))
        cosine = [_dot(ask, r.embedding) for r in rows]
    except RagUnavailableError as exc:
        logger.warning("Searching by keywords only: %s", exc.message)
    lists = [_keyword_ranks(db, query, rows), _concept_ranks(query, rows)]
    if cosine is not None:
        # Meaning counts twice: it is the only list that understands other words for the same.
        by_meaning = sorted(range(len(rows)), key=lambda i: (-cosine[i], i))[: 4 * limit]
        lists += [by_meaning, by_meaning]
    chosen: list[int] = []
    for i in _fuse(lists):
        if all(_dot(rows[i].embedding, rows[j].embedding) < SAME_TEXT_FROM for j in chosen):
            chosen.append(i)
        if len(chosen) == limit:
            break
    hits = [
        DocSearchHitOut(
            source=rows[i].source,
            content=rows[i].content,
            score=0.0 if cosine is None else round(max(-1.0, min(1.0, cosine[i])), 6),
        )
        for i in chosen
    ]
    return hits, None if cosine is None else max(cosine)


def _dot(a: Sequence[float], b: Sequence[float]) -> float:
    return float(sum(x * y for x, y in zip(a, b, strict=True)))


def retrieve_chat_context(
    db: Session,
    query: str,
    *,
    limit: int = DEFAULT_TOP_K,
    embed_fn: Callable[[str], list[float]] | None = None,
    reword_fn: Callable[[str], str | None] | None = None,
) -> list[DocSearchHitOut]:
    """Pieces for the chat. `[]` if there are none, never an error.

    `reword_fn` is the self-check: it is asked only if the first search fits badly, and only once.
    """
    cleaned = query.strip()
    if not cleaned:
        return []
    if embed_fn is None and get_settings().gemini_api_key is None:
        return []
    if db.scalar(select(DocChunk.id).limit(1)) is None:
        return []

    hits, best = hybrid_search(db, cleaned, limit=limit, embed_fn=embed_fn)
    if best is None or best >= WEAK_BELOW or reword_fn is None:
        return hits
    better = reword_fn(cleaned)
    if better:
        again, best_again = hybrid_search(db, better, limit=limit, embed_fn=embed_fn)
        if best_again is not None and best_again > best:
            hits, best = again, best_again
    logger.info("rag self-check", extra={"reworded": bool(better), "best": round(best, 3)})
    return hits if best >= WEAK_BELOW else []
