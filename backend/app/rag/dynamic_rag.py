"""
Dynamic RAG – ChromaDB collection for institution- and client-specific payment
rules that vary by organization, product, contract, or configuration.

This collection is mutable: new entries can be added at runtime. Each chunk
must carry ownership, effective date, environment, and version metadata.

Per the Dynamic RAG specification: Static RAG always takes precedence over
Dynamic RAG in case of conflict.
"""
from __future__ import annotations

import logging
from pathlib import Path
from typing import Optional

import chromadb
from chromadb.utils.embedding_functions import DefaultEmbeddingFunction

logger = logging.getLogger(__name__)

COLLECTION_NAME = "payments_qe_dynamic"

# ---------------------------------------------------------------------------
# Seed knowledge chunks – institution-specific rules loaded at startup.
# In production these would be loaded from a versioned configuration store.
# ---------------------------------------------------------------------------
_DYNAMIC_SEED_CHUNKS: list[dict] = [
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

    _chroma_path = chroma_base_path / "dynamic"
    _chroma_path.mkdir(parents=True, exist_ok=True)

    _client = chromadb.PersistentClient(path=str(_chroma_path))
    ef = DefaultEmbeddingFunction()
    _collection = _client.get_or_create_collection(
        name=COLLECTION_NAME,
        embedding_function=ef,
        metadata={"description": "Payments Rail QE Dynamic Client-Specific Knowledge Base"},
    )

    # Always upsert seed chunks — idempotent because IDs are deterministic.
    # This ensures new or updated seed rules are reflected on every restart.
    logger.info("Upserting %d Dynamic RAG seed chunks", len(_DYNAMIC_SEED_CHUNKS))
    _collection.upsert(
        ids=[c["id"] for c in _DYNAMIC_SEED_CHUNKS],
        documents=[c["text"] for c in _DYNAMIC_SEED_CHUNKS],
        metadatas=[c["metadata"] for c in _DYNAMIC_SEED_CHUNKS],
    )
    logger.info("Dynamic RAG collection now has %d documents.", _collection.count())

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
    Query the Dynamic RAG collection.

    Returns the top-`max_per_source` most relevant chunks for each unique
    source (keyed by `source_file` for uploaded docs, or
    `institution`+`product` for seed chunks).  `n_results` controls how many
    candidates are fetched from ChromaDB before grouping.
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

        # Group by source: prefer 'source_file', fall back to institution+product
        seen: dict[str, list[str]] = {}
        for doc, meta in zip(documents, metadatas):
            source = (
                meta.get("source_file")
                or f"{meta.get('institution', 'DEFAULT')}::{meta.get('product', 'ALL')}"
            )
            bucket = seen.setdefault(source, [])
            if len(bucket) < max_per_source:
                bucket.append(doc)

        flat: list[str] = []
        for bucket in seen.values():
            flat.extend(bucket)
        return flat
    except Exception:
        logger.exception("Dynamic RAG query failed; returning empty context")
        return []


def add_entry(
    entry_id: str,
    text: str,
    institution: str,
    product: str,
    rule_category: str,
    effective_date: str,
    environment: str = "PROD",
    version: str = "1.0",
    chroma_base_path: Optional[Path] = None,
) -> None:
    """
    Add or update a Dynamic RAG entry at runtime.
    If entry_id already exists it is replaced (upsert).
    """
    if chroma_base_path is None:
        from app.core.paths import CHROMA_PATH
        chroma_base_path = CHROMA_PATH
    collection = _get_collection(chroma_base_path)
    collection.upsert(
        ids=[entry_id],
        documents=[text],
        metadatas=[{
            "institution": institution,
            "product": product,
            "rule_category": rule_category,
            "effective_date": effective_date,
            "environment": environment,
            "version": version,
        }],
    )
    logger.info("Dynamic RAG entry upserted: %s", entry_id)
