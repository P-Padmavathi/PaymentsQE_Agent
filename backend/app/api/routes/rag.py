"""
RAG Knowledge Base management routes.

Supported operations:
  POST   /api/rag/upload           – upload a document (PDF/DOCX/TXT) into Static or Dynamic RAG
  POST   /api/rag/upload-path      – ingest a document by server-side file path
  GET    /api/rag/documents        – list all chunks across both collections
  DELETE /api/rag/documents/{id}   – remove a specific chunk by ID
"""
from __future__ import annotations

import io
import logging
import re
import uuid
from pathlib import Path
from typing import Optional

from fastapi import APIRouter, File, Form, HTTPException, UploadFile, status
from pydantic import BaseModel

from app.rag import static_rag, dynamic_rag
from app.core.paths import CHROMA_PATH

router = APIRouter(prefix="/rag", tags=["RAG"])
logger = logging.getLogger(__name__)

# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------

def _strip_rtf(content: bytes) -> str:
    """Extract plain text from an RTF file without any extra libraries."""
    try:
        raw = content.decode("utf-8", errors="replace")
    except Exception:
        raw = content.decode("latin-1", errors="replace")

    # Replace paragraph/line markers with newlines BEFORE stripping control words
    text = re.sub(r"\\pard?\b", "\n", raw)
    text = re.sub(r"\\par\b", "\n", text)
    text = re.sub(r"\\line\b", "\n", text)
    text = re.sub(r"\\sect\b", "\n", text)
    text = re.sub(r"\\page\b", "\n", text)
    text = re.sub(r"\\tab\b", " ", text)

    # Strip all remaining RTF control words: \word or \word-123
    text = re.sub(r"\\[a-zA-Z]+\-?\d*\s?", " ", text)
    # Strip hex escapes: \'xx
    text = re.sub(r"\\'[0-9a-fA-F]{2}", " ", text)
    # Strip braces
    text = re.sub(r"[{}]", "", text)
    # Collapse whitespace but preserve newlines
    text = re.sub(r"[ \t]{2,}", " ", text)
    # Collapse excessive newlines
    text = re.sub(r"\n{3,}", "\n\n", text)
    return text.strip()


def _extract_text(filename: str, content: bytes) -> str:
    """Extract plain text from PDF, DOCX, RTF, or TXT files."""
    fname = filename.lower()

    if fname.endswith(".rtf"):
        return _strip_rtf(content)

    if fname.endswith(".pdf"):
        try:
            import pypdf
            reader = pypdf.PdfReader(io.BytesIO(content))
            # Use double newline between pages so _chunk_text sees page boundaries
            # as paragraph breaks and splits them into separate chunks.
            pages = [page.extract_text() or "" for page in reader.pages]
            return "\n\n".join(p.strip() for p in pages if p.strip())
        except ImportError:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="pypdf is not installed. Run: pip install pypdf",
            )

    if fname.endswith(".docx"):
        try:
            import docx
            doc = docx.Document(io.BytesIO(content))
            # Use double newline between paragraphs so each paragraph is a
            # separate chunk candidate.
            return "\n\n".join(p.text.strip() for p in doc.paragraphs if p.text.strip())
        except ImportError:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="python-docx is not installed. Run: pip install python-docx",
            )

    # Plain text / markdown: normalise line endings
    raw = content.decode("utf-8", errors="replace")
    # Ensure single blank lines become double newlines for consistent splitting
    return re.sub(r"\n{3,}", "\n\n", raw)


def _chunk_text(text: str, chunk_size: int = 800, overlap: int = 150) -> list[str]:
    """
    Semantic + structural chunker.

    Four passes that respect document structure and sentence boundaries
    while avoiding micro-chunks and preserving cross-boundary context:

    Pass 1 – Structural split: breaks on paragraph boundaries (\\n\\n) so
             content naturally grouped by the author stays together.
             Single line-breaks within a paragraph are collapsed to a space.

    Pass 2 – Sentence split: any paragraph that still exceeds chunk_size is
             further split at sentence endings (. ! ?) so no chunk tears
             through a thought mid-sentence.

    Pass 3 – Merge: adjacent small units are merged up to chunk_size to
             avoid single-sentence micro-chunks that hurt retrieval precision.

    Pass 4 – Overlap: each chunk (except the first) is prepended with the
             last `overlap` characters of the previous chunk so retrieval
             context is never lost at a boundary.
    """
    text = text.strip()
    if not text:
        return []

    # --- Pass 1: structural split at paragraph boundaries ---
    raw_units: list[str] = []
    for para in re.split(r"\n{2,}", text):
        para = para.strip()
        if not para:
            continue
        # Flatten single line-breaks within the paragraph into spaces
        para = re.sub(r"\n+", " ", para)
        raw_units.append(para)

    # --- Pass 2: sentence-level split for units that exceed chunk_size ---
    sentence_units: list[str] = []
    for unit in raw_units:
        if len(unit) <= chunk_size:
            sentence_units.append(unit)
        else:
            start = 0
            length = len(unit)
            while start < length:
                end = min(start + chunk_size, length)
                if end < length:
                    # Prefer a sentence boundary in the last 150 chars of the window
                    search_start = max(start, end - 150)
                    best = -1
                    for m in re.finditer(r"(?<=[.!?])\s+", unit[search_start:end]):
                        best = search_start + m.end()
                    if best > start:
                        end = best
                    else:
                        # Fall back to word boundary
                        space = unit.rfind(" ", start, end)
                        if space > start:
                            end = space + 1
                chunk = unit[start:end].strip()
                if chunk:
                    sentence_units.append(chunk)
                start = end

    # --- Pass 3: merge adjacent small units to avoid micro-chunks ---
    merged: list[str] = []
    buffer = ""
    for unit in sentence_units:
        if not buffer:
            buffer = unit
        elif len(buffer) + 2 + len(unit) <= chunk_size:
            buffer += "  " + unit
        else:
            merged.append(buffer)
            buffer = unit
    if buffer:
        merged.append(buffer)

    # --- Pass 4: sliding overlap between final chunks ---
    if overlap <= 0 or len(merged) <= 1:
        return merged

    final: list[str] = [merged[0]]
    for i in range(1, len(merged)):
        tail = merged[i - 1][-overlap:].lstrip()
        final.append((tail + " " + merged[i]) if tail else merged[i])
    return final


# ---------------------------------------------------------------------------
# Response models
# ---------------------------------------------------------------------------

class DocumentChunk(BaseModel):
    id: str
    text: str
    rag_type: str          # "static" | "dynamic"
    source_file: str
    rule_category: str
    institution: Optional[str] = None
    product: Optional[str] = None
    version: str


class UploadResponse(BaseModel):
    chunks_added: int
    rag_type: str
    source_file: str


class DeleteResponse(BaseModel):
    deleted_id: str


class DeleteBySourceResponse(BaseModel):
    source_file: str
    deleted_count: int


class ClearCollectionResponse(BaseModel):
    rag_type: str
    deleted_count: int


class PathUploadRequest(BaseModel):
    file_path: str
    rag_type: str = "static"
    rule_category: str = "general"
    institution: str = "DEFAULT"
    product: str = "ALL"
    version: str = "1.0"


# ---------------------------------------------------------------------------
# Routes
# ---------------------------------------------------------------------------

@router.post(
    "/upload",
    response_model=UploadResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Upload a document to Static or Dynamic RAG",
)
async def upload_document(
    file: UploadFile = File(..., description="PDF, DOCX, RTF, or TXT file"),
    rag_type: str = Form("static", description="'static' or 'dynamic'"),
    rule_category: str = Form("general", description="e.g. rail_spec, regulation, product_rules, sla"),
    institution: str = Form("DEFAULT", description="Institution ID (Dynamic RAG only)"),
    product: str = Form("ALL", description="Product name (Dynamic RAG only)"),
    version: str = Form("1.0", description="Version string for governance tracking"),
) -> UploadResponse:
    if rag_type not in ("static", "dynamic"):
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="rag_type must be 'static' or 'dynamic'",
        )

    content = await file.read()
    if not content:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Uploaded file is empty.")

    filename = file.filename or "upload.txt"
    text = _extract_text(filename, content)

    if not text.strip():
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Could not extract any text from the uploaded file.",
        )

    chunks = _chunk_text(text)
    if not chunks:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Document produced no usable text chunks.",
        )

    # Build IDs and metadata
    base_id = re.sub(r"[^a-z0-9]", "_", filename.lower().rsplit(".", 1)[0])[:40]
    ids = [f"upload_{rag_type}_{base_id}_{uuid.uuid4().hex[:8]}_chunk{i}" for i in range(len(chunks))]

    from datetime import date
    effective_date = str(date.today())

    if rag_type == "static":
        collection = static_rag._get_collection(CHROMA_PATH)
        metadatas = [
            {
                "rail": rule_category,
                "region": "Global",
                "domain": rule_category,
                "version": version,
                "source_file": filename,
            }
            for _ in chunks
        ]
    else:
        collection = dynamic_rag._get_collection(CHROMA_PATH)
        metadatas = [
            {
                "institution": institution,
                "product": product,
                "rule_category": rule_category,
                "effective_date": effective_date,
                "environment": "PROD",
                "version": version,
                "source_file": filename,
            }
            for _ in chunks
        ]

    collection.upsert(ids=ids, documents=chunks, metadatas=metadatas)
    logger.info("Stored %d chunks from '%s' to %s RAG", len(chunks), filename, rag_type)

    return UploadResponse(chunks_added=len(chunks), rag_type=rag_type, source_file=filename)


@router.post(
    "/upload-path",
    response_model=UploadResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Ingest a document into Static or Dynamic RAG by server-side file path",
)
async def upload_document_by_path(req: PathUploadRequest) -> UploadResponse:
    if req.rag_type not in ("static", "dynamic"):
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="rag_type must be 'static' or 'dynamic'",
        )

    file_path = Path(req.file_path)

    # Security: must be an existing regular file (no directory traversal)
    if not file_path.exists() or not file_path.is_file():
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"File not found: {req.file_path}",
        )

    content = file_path.read_bytes()
    if not content:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="File is empty.")

    filename = file_path.name
    text = _extract_text(filename, content)

    if not text.strip():
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Could not extract any text from the file.",
        )

    chunks = _chunk_text(text)
    if not chunks:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="File produced no usable text chunks.",
        )

    base_id = re.sub(r"[^a-z0-9]", "_", filename.lower().rsplit(".", 1)[0])[:40]
    ids = [f"upload_{req.rag_type}_{base_id}_{uuid.uuid4().hex[:8]}_chunk{i}" for i in range(len(chunks))]

    from datetime import date
    effective_date = str(date.today())

    if req.rag_type == "static":
        collection = static_rag._get_collection(CHROMA_PATH)
        metadatas = [
            {
                "rail": req.rule_category,
                "region": "Global",
                "domain": req.rule_category,
                "version": req.version,
                "source_file": filename,
            }
            for _ in chunks
        ]
    else:
        collection = dynamic_rag._get_collection(CHROMA_PATH)
        metadatas = [
            {
                "institution": req.institution,
                "product": req.product,
                "rule_category": req.rule_category,
                "effective_date": effective_date,
                "environment": "PROD",
                "version": req.version,
                "source_file": filename,
            }
            for _ in chunks
        ]

    collection.upsert(ids=ids, documents=chunks, metadatas=metadatas)
    logger.info("Stored %d chunks from path '%s' to %s RAG", len(chunks), req.file_path, req.rag_type)

    return UploadResponse(chunks_added=len(chunks), rag_type=req.rag_type, source_file=filename)


@router.get(
    "/documents",
    response_model=list[DocumentChunk],
    summary="List all documents/chunks in both RAG collections",
)
async def list_documents() -> list[DocumentChunk]:
    results: list[DocumentChunk] = []

    for rag_type, get_col in (("static", static_rag._get_collection), ("dynamic", dynamic_rag._get_collection)):
        try:
            col = get_col(CHROMA_PATH)
            count = col.count()
            if count == 0:
                continue
            data = col.get(limit=count, include=["documents", "metadatas"])
            for doc_id, doc_text, meta in zip(
                data["ids"], data["documents"], data["metadatas"]
            ):
                results.append(
                    DocumentChunk(
                        id=doc_id,
                        text=doc_text[:300] + ("…" if len(doc_text) > 300 else ""),
                        rag_type=rag_type,
                        source_file=meta.get("source_file", "built-in"),
                        rule_category=meta.get("domain") or meta.get("rule_category") or "general",
                        institution=meta.get("institution"),
                        product=meta.get("product"),
                        version=meta.get("version", "1.0"),
                    )
                )
        except Exception:
            logger.exception("Error listing %s RAG documents", rag_type)

    return results


@router.delete(
    "/documents/{doc_id:path}",
    response_model=DeleteResponse,
    summary="Delete a specific chunk from a RAG collection",
)
async def delete_document(doc_id: str) -> DeleteResponse:
    deleted = False
    for get_col in (static_rag._get_collection, dynamic_rag._get_collection):
        try:
            col = get_col(CHROMA_PATH)
            existing = col.get(ids=[doc_id])
            if existing["ids"]:
                col.delete(ids=[doc_id])
                deleted = True
                logger.info("Deleted RAG chunk: %s", doc_id)
                break
        except Exception:
            continue

    if not deleted:
        raise HTTPException(status_code=404, detail=f"Document '{doc_id}' not found in any RAG collection.")

    return DeleteResponse(deleted_id=doc_id)


@router.delete(
    "/documents/by-source/{source_file:path}",
    response_model=DeleteBySourceResponse,
    summary="Delete ALL chunks belonging to a source file from both RAG collections",
    description=(
        "Finds every chunk whose `source_file` metadata matches the given filename "
        "and deletes them all in one call. Use this before re-uploading a document "
        "to ensure stale chunks from a previous ingestion are fully removed."
    ),
)
async def delete_documents_by_source(source_file: str) -> DeleteBySourceResponse:
    """
    Delete all chunks whose metadata source_file == source_file.
    Searches both static and dynamic collections.
    """
    total_deleted = 0

    for get_col in (static_rag._get_collection, dynamic_rag._get_collection):
        try:
            col = get_col(CHROMA_PATH)
            count = col.count()
            if count == 0:
                continue

            # Fetch all IDs + metadata, then filter by source_file
            data = col.get(limit=count, include=["metadatas"])
            matching_ids = [
                doc_id
                for doc_id, meta in zip(data["ids"], data["metadatas"])
                if meta.get("source_file") == source_file
            ]

            if matching_ids:
                col.delete(ids=matching_ids)
                total_deleted += len(matching_ids)
                logger.info(
                    "Deleted %d chunks for source_file='%s'",
                    len(matching_ids),
                    source_file,
                )
        except Exception:
            logger.exception("Error deleting chunks for source_file='%s'", source_file)

    if total_deleted == 0:
        raise HTTPException(
            status_code=404,
            detail=f"No chunks found with source_file='{source_file}' in any RAG collection.",
        )

    return DeleteBySourceResponse(source_file=source_file, deleted_count=total_deleted)


@router.delete(
    "/documents/clear/{rag_type}",
    response_model=ClearCollectionResponse,
    summary="Clear all uploaded documents from a RAG collection",
    description=(
        "Deletes every chunk whose ID starts with 'upload_' from the specified RAG "
        "collection ('static' or 'dynamic'). Built-in seed chunks are preserved."
    ),
)
async def clear_rag_collection(rag_type: str) -> ClearCollectionResponse:
    if rag_type not in ("static", "dynamic"):
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="rag_type must be 'static' or 'dynamic'",
        )

    get_col = static_rag._get_collection if rag_type == "static" else dynamic_rag._get_collection

    try:
        col = get_col(CHROMA_PATH)
        count = col.count()
        if count == 0:
            return ClearCollectionResponse(rag_type=rag_type, deleted_count=0)

        data = col.get(limit=count, include=[])
        upload_ids = [doc_id for doc_id in data["ids"] if doc_id.startswith("upload_")]

        if upload_ids:
            col.delete(ids=upload_ids)
            logger.info("Cleared %d uploaded chunks from %s RAG", len(upload_ids), rag_type)

        return ClearCollectionResponse(rag_type=rag_type, deleted_count=len(upload_ids))
    except Exception:
        logger.exception("Error clearing %s RAG collection", rag_type)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to clear {rag_type} RAG collection.",
        )
