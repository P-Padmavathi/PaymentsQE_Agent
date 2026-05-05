import logging
from fastapi import APIRouter, BackgroundTasks, HTTPException, Query
from app.schemas.run_schemas import (
    CreateRunRequest,
    ExtendRunRequest,
    ReplyRunRequest,
    ApproveRunRequest,
    RefineStep1Request,
    RunResponse,
    RunStatusResponse,
    RunInputResponse,
    RunExecutionResponse,
)
from app.repositories import run_repository
from app.services import run_service
from app.models.run import Run

router = APIRouter(prefix="/runs", tags=["Runs"])
logger = logging.getLogger(__name__)


def _to_response(run: Run) -> RunResponse:
    return RunResponse(
        id=run.id,
        label=run.label,
        createdAt=run.createdAt,
        updatedAt=run.updatedAt,
        status=run.status,
        input=RunInputResponse(prompt=run.input.prompt, label=run.input.label),
        providerConfigId=run.providerConfigId,
        parentRunId=run.parentRunId,
        output=run.output,
        execution=RunExecutionResponse(**run.execution.model_dump()) if run.execution else None,
        error=run.error,
        step=run.step,
        approvedUserStory=run.approvedUserStory,
        step2RunId=run.step2RunId,
    )


@router.get("", response_model=list[RunResponse])
async def list_runs(
    limit: int = Query(default=50, ge=1, le=200),
) -> list[RunResponse]:
    runs = run_repository.list_runs(limit=limit)
    return [_to_response(r) for r in runs]


@router.post("", response_model=RunResponse, status_code=201)
async def create_run(
    req: CreateRunRequest,
    background_tasks: BackgroundTasks,
) -> RunResponse:
    run = run_service.create_run(req)
    background_tasks.add_task(run_service.execute_run, run.id)
    logger.info("Queued run %s with prompt: %s", run.id, run.input.prompt[:50])
    return _to_response(run)


@router.post("/step1", response_model=RunResponse, status_code=201)
async def create_step1_run(
    req: CreateRunRequest,
    background_tasks: BackgroundTasks,
) -> RunResponse:
    """Modular Step-1: generate User Story only. Run stops at awaiting_approval for QA review."""
    run = run_service.create_step1_run(req)
    background_tasks.add_task(run_service.execute_run, run.id)
    logger.info("Queued Step-1 run %s", run.id)
    return _to_response(run)


@router.post("/{run_id}/approve", response_model=RunResponse, status_code=201)
async def approve_run(
    run_id: str,
    req: ApproveRunRequest,
    background_tasks: BackgroundTasks,
) -> RunResponse:
    """QA lead approves (and optionally edits) the Step-1 User Story. Triggers Step-2 run."""
    step1 = run_repository.get_run(run_id)
    if not step1:
        raise HTTPException(status_code=404, detail=_not_found(run_id))
    if step1.status != "awaiting_approval":
        raise HTTPException(
            status_code=422,
            detail={"code": "NOT_AWAITING_APPROVAL", "message": f"Run '{run_id}' is not awaiting approval (status: {step1.status})."},
        )
    step2 = run_service.approve_and_create_step2(step1, req.approved_user_story, req.label, req.output_format)
    background_tasks.add_task(run_service.execute_run, step2.id)
    logger.info("Approved Step-1 run %s → queued Step-2 run %s", run_id, step2.id)
    return _to_response(step2)
    return _to_response(run)


@router.post("/{run_id}/refine-step1", response_model=RunResponse, status_code=201)
async def refine_step1_run(
    run_id: str,
    req: RefineStep1Request,
    background_tasks: BackgroundTasks,
) -> RunResponse:
    """QA lead requests AI refinement of a Step-1 User Story before approving."""
    step1 = run_repository.get_run(run_id)
    if not step1:
        raise HTTPException(status_code=404, detail=_not_found(run_id))
    if step1.status != "awaiting_approval":
        raise HTTPException(
            status_code=422,
            detail={"code": "NOT_AWAITING_APPROVAL", "message": f"Run '{run_id}' is not awaiting approval (status: {step1.status})."},
        )
    refine_run = run_service.create_refine_step1_run(step1, req.refinement, req.label)
    background_tasks.add_task(run_service.execute_run, refine_run.id)
    logger.info("Queued Step-1 refinement run %s (parent %s)", refine_run.id, run_id)
    return _to_response(refine_run)


@router.get("/{run_id}", response_model=RunResponse)
async def get_run(run_id: str) -> RunResponse:
    run = run_repository.get_run(run_id)
    if not run:
        raise HTTPException(status_code=404, detail=_not_found(run_id))
    return _to_response(run)


@router.get("/{run_id}/status", response_model=RunStatusResponse)
async def get_run_status(run_id: str) -> RunStatusResponse:
    run = run_repository.get_run(run_id)
    if not run:
        raise HTTPException(status_code=404, detail=_not_found(run_id))
    return RunStatusResponse(id=run.id, status=run.status)


def _not_found(run_id: str) -> dict:
    return {"code": "RUN_NOT_FOUND", "message": f"Run '{run_id}' not found."}


@router.post("/{run_id}/reply", response_model=RunResponse, status_code=201)
async def reply_run(
    run_id: str,
    req: ReplyRunRequest,
    background_tasks: BackgroundTasks,
) -> RunResponse:
    """Create a child run representing a user follow-up / refinement in the conversation thread."""
    parent = run_repository.get_run(run_id)
    if not parent:
        raise HTTPException(status_code=404, detail=_not_found(run_id))
    if parent.status != "completed":
        raise HTTPException(
            status_code=422,
            detail={"code": "RUN_NOT_COMPLETED", "message": "Parent run must be completed before replying."},
        )
    child = run_service.create_reply_run(parent, req.refinement, req.label)
    background_tasks.add_task(run_service.execute_run, child.id)
    logger.info("Queued reply run %s (parent %s)", child.id, run_id)
    return _to_response(child)


@router.get("/{run_id}/thread", response_model=list[RunResponse])
async def get_thread(run_id: str) -> list[RunResponse]:
    """Return the full conversation thread starting from the root run down to run_id."""
    run = run_repository.get_run(run_id)
    if not run:
        raise HTTPException(status_code=404, detail=_not_found(run_id))

    # Walk up to root
    chain: list[Run] = []
    current = run
    while current:
        chain.append(current)
        if current.parentRunId:
            current = run_repository.get_run(current.parentRunId)
        else:
            break
    chain.reverse()  # root first
    return [_to_response(r) for r in chain]


@router.post("/{run_id}/extend", response_model=RunResponse, status_code=201)
async def extend_run(
    run_id: str,
    req: ExtendRunRequest,
    background_tasks: BackgroundTasks,
) -> RunResponse:
    """Create a child run that generates `extra_count` additional scenarios
    for an already-completed parent run."""
    parent = run_repository.get_run(run_id)
    if not parent:
        raise HTTPException(status_code=404, detail=_not_found(run_id))
    if parent.status != "completed":
        raise HTTPException(
            status_code=422,
            detail={"code": "RUN_NOT_COMPLETED", "message": "Parent run must be completed before extending."},
        )
    child = run_service.create_extend_run(parent, req.extra_count)
    background_tasks.add_task(run_service.execute_run, child.id)
    logger.info("Queued extend run %s (parent %s, extra_count %d)", child.id, run_id, req.extra_count)
    return _to_response(child)
