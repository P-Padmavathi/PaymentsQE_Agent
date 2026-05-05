from typing import Optional
from pydantic import BaseModel, Field
from datetime import datetime, timezone


def utcnow() -> str:
    return datetime.now(timezone.utc).isoformat()


class RunInput(BaseModel):
    prompt: str
    label: Optional[str] = None


class RunExecution(BaseModel):
    startedAt: Optional[str] = None
    endedAt: Optional[str] = None
    durationMs: Optional[int] = None


class Run(BaseModel):
    id: str
    label: Optional[str] = None
    createdAt: str = Field(default_factory=utcnow)
    updatedAt: str = Field(default_factory=utcnow)
    status: str = "queued"  # queued | running | completed | failed | awaiting_approval
    input: RunInput
    providerConfigId: Optional[str] = None
    parentRunId: Optional[str] = None
    output: Optional[str] = None
    execution: Optional[RunExecution] = None
    error: Optional[str] = None
    # Two-step modular agent fields
    step: Optional[int] = None                    # 1 = User Story, 2 = Test Scenarios
    approvedUserStory: Optional[str] = None       # Possibly-edited US approved by QA lead
    step2RunId: Optional[str] = None              # ID of the Step 2 run spawned from this run
