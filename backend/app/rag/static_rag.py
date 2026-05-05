"""
Static RAG – ChromaDB collection pre-populated with stable, non-client-specific
payment domain knowledge: rail specifications, ISO 20022 standards, regulatory
frameworks, settlement models, and error patterns.

This collection is populated once at startup and never mutated at runtime.
"""
from __future__ import annotations

import logging
from pathlib import Path
from typing import Optional

import chromadb
from chromadb.utils.embedding_functions import DefaultEmbeddingFunction

logger = logging.getLogger(__name__)

COLLECTION_NAME = "payments_qe_static"

# ---------------------------------------------------------------------------
# Knowledge chunks – empty by default. Upload documents via the Knowledge Base.
# ---------------------------------------------------------------------------
_STATIC_CHUNKS: list[dict] = [
    # Add chunks here or upload documents via the Knowledge Base UI.
]  # fmt: skip

# ---------------------------------------------------------------------------
# ChromaDB client and collection – lazily initialized
# ---------------------------------------------------------------------------
_client: Optional[chromadb.PersistentClient] = None
_collection = None
_chroma_path: Optional[Path] = None


def _get_collection(chroma_base_path: Path):
    global _client, _collection, _chroma_path
    if _collection is not None:
        return _collection

    _chroma_path = chroma_base_path / "static"
    _chroma_path.mkdir(parents=True, exist_ok=True)

    _client = chromadb.PersistentClient(path=str(_chroma_path))
    ef = DefaultEmbeddingFunction()
    _collection = _client.get_or_create_collection(
        name=COLLECTION_NAME,
        embedding_function=ef,
        metadata={"description": "Payments Rail QE Static Knowledge Base"},
    )

    # Always upsert seed chunks — idempotent because IDs are deterministic.
    # This ensures new or updated chunks are stored on every restart without
    # requiring a manual wipe of the ChromaDB directory.
    logger.info("Upserting %d Static RAG seed chunks", len(_STATIC_CHUNKS))
    _collection.upsert(
        ids=[c["id"] for c in _STATIC_CHUNKS],
        documents=[c["text"] for c in _STATIC_CHUNKS],
        metadatas=[c["metadata"] for c in _STATIC_CHUNKS],
    )
    logger.info("Static RAG collection now has %d documents.", _collection.count())

    return _collection


def initialize(chroma_base_path: Path) -> None:
    """Call at application startup to pre-warm the collection."""
    _get_collection(chroma_base_path)


def query(
    prompt: str,
    n_results: int = 4,
    max_per_source: int = 4,
    chroma_base_path: Optional[Path] = None,
) -> list[str]:
    """
    Query the Static RAG collection.

    Returns the top-`max_per_source` most relevant chunks for each unique
    source (keyed by `source_file` metadata for uploaded docs, or `rail` for
    seed chunks).  `n_results` controls how many candidates are fetched from
    ChromaDB before grouping; set it high enough to cover multiple sources.
    Falls back to an empty list on any error so the agent still runs.
    """
    try:
        if chroma_base_path is None:
            from app.core.paths import CHROMA_PATH
            chroma_base_path = CHROMA_PATH
        collection = _get_collection(chroma_base_path)
        fetch = min(max(n_results, 60), collection.count())
        results = collection.query(
            query_texts=[prompt],
            n_results=fetch,
            include=["documents", "metadatas"],
        )
        documents: list[str] = results.get("documents", [[]])[0]
        metadatas: list[dict] = results.get("metadatas", [[]])[0]

        # Group by source: prefer 'source_file', fall back to 'rail', then 'id'
        seen: dict[str, list[str]] = {}
        for doc, meta in zip(documents, metadatas):
            source = (
                meta.get("source_file")
                or meta.get("rail")
                or "_unknown"
            )
            bucket = seen.setdefault(source, [])
            if len(bucket) < max_per_source:
                bucket.append(doc)

        # Flatten: interleave sources so context is diverse
        flat: list[str] = []
        for bucket in seen.values():
            flat.extend(bucket)
        return flat
    except Exception:
        logger.exception("Static RAG query failed; returning empty context")
        return []
