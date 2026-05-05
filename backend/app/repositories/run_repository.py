import uuid
from datetime import datetime, timezone
from typing import Optional
from app.repositories.json_db import JsonDB
from app.models.run import Run, RunInput, RunExecution
from app.core.paths import DB_PATH

_COLLECTION = "runs"
_db = JsonDB(DB_PATH)


def _utcnow() -> str:
    return datetime.now(timezone.utc).isoformat()


def _to_model(record: dict) -> Run:
    return Run(**record)


def list_runs(limit: int = 100) -> list[Run]:
    records = _db.get_collection(_COLLECTION)
    sorted_records = sorted(records, key=lambda r: r.get("createdAt", ""), reverse=True)
    return [_to_model(r) for r in sorted_records[:limit]]


def get_run(run_id: str) -> Optional[Run]:
    record = _db.find_one(_COLLECTION, run_id)
    return _to_model(record) if record else None


def create_run(
    prompt: str,
    label: Optional[str] = None,
    provider_config_id: Optional[str] = None,
    parent_run_id: Optional[str] = None,
    step: Optional[int] = None,
) -> Run:
    ts = datetime.now(timezone.utc).strftime("%Y%m%d_%H%M%S")
    run_id = f"run_{ts}_{uuid.uuid4().hex[:6]}"

    run = Run(
        id=run_id,
        label=label,
        status="queued",
        input=RunInput(prompt=prompt, label=label),
        providerConfigId=provider_config_id,
        parentRunId=parent_run_id,
        step=step,
    )
    _db.upsert(_COLLECTION, run.model_dump())
    return run


def set_running(run_id: str) -> None:
    _db.patch(_COLLECTION, run_id, {
        "status": "running",
        "updatedAt": _utcnow(),
        "execution": {
            "startedAt": _utcnow(),
            "endedAt": None,
            "durationMs": None,
        },
    })


def set_completed(run_id: str, output: str, duration_ms: int) -> None:
    existing = _db.find_one(_COLLECTION, run_id) or {}
    exec_block = existing.get("execution") or {}
    _db.patch(_COLLECTION, run_id, {
        "status": "completed",
        "updatedAt": _utcnow(),
        "output": output,
        "execution": {
            "startedAt": exec_block.get("startedAt"),
            "endedAt": _utcnow(),
            "durationMs": duration_ms,
        },
        "error": None,
    })


def set_failed(run_id: str, error: str) -> None:
    existing = _db.find_one(_COLLECTION, run_id) or {}
    exec_block = existing.get("execution") or {}
    _db.patch(_COLLECTION, run_id, {
        "status": "failed",
        "updatedAt": _utcnow(),
        "execution": {
            "startedAt": exec_block.get("startedAt"),
            "endedAt": _utcnow(),
            "durationMs": None,
        },
        "error": error,
    })


def set_awaiting_approval(run_id: str, user_story_output: str, duration_ms: int) -> None:
    """Mark a Step-1 run as awaiting QA lead approval before Step-2 is triggered."""
    existing = _db.find_one(_COLLECTION, run_id) or {}
    exec_block = existing.get("execution") or {}
    _db.patch(_COLLECTION, run_id, {
        "status": "awaiting_approval",
        "updatedAt": _utcnow(),
        "output": user_story_output,
        "execution": {
            "startedAt": exec_block.get("startedAt"),
            "endedAt": _utcnow(),
            "durationMs": duration_ms,
        },
        "error": None,
    })


def approve_run(run_id: str, approved_user_story: str, step2_run_id: str) -> None:
    """Record the approved (possibly edited) User Story and link to the Step-2 run."""
    _db.patch(_COLLECTION, run_id, {
        "status": "approved",
        "updatedAt": _utcnow(),
        "approvedUserStory": approved_user_story,
        "step2RunId": step2_run_id,
    })
    # Also store on the Step-2 run so the frontend can read it directly from rootRun.
    _db.patch(_COLLECTION, step2_run_id, {
        "updatedAt": _utcnow(),
        "approvedUserStory": approved_user_story,
    })

