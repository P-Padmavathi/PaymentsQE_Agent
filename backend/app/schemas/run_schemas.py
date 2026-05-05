from typing import Optional
from pydantic import BaseModel, Field


class CreateRunRequest(BaseModel):
    prompt: str
    label: Optional[str] = None
    parent_run_id: Optional[str] = None


class ExtendRunRequest(BaseModel):
    extra_count: int = Field(default=5, ge=1, le=50, description="Number of additional scenarios to generate")


class ReplyRunRequest(BaseModel):
    refinement: str = Field(description="Follow-up instruction to refine or extend the conversation")
    label: Optional[str] = None


class ApproveRunRequest(BaseModel):
    approved_user_story: str = Field(description="User Story text — may be edited by QA lead before approval")
    label: Optional[str] = None
    output_format: str = Field(default="standard", description="Test scenario output format: 'standard' or 'bdd'")


class RefineStep1Request(BaseModel):
    refinement: str = Field(description="Instruction on how to revise the generated User Story")
    label: Optional[str] = None


class RunInputResponse(BaseModel):
    prompt: str
    label: Optional[str] = None


class RunExecutionResponse(BaseModel):
    startedAt: Optional[str] = None
    endedAt: Optional[str] = None
    durationMs: Optional[int] = None


class RunResponse(BaseModel):
    id: str
    label: Optional[str] = None
    createdAt: str
    updatedAt: str
    status: str
    input: RunInputResponse
    providerConfigId: Optional[str] = None
    parentRunId: Optional[str] = None
    output: Optional[str] = None
    execution: Optional[RunExecutionResponse] = None
    error: Optional[str] = None
    step: Optional[int] = None
    approvedUserStory: Optional[str] = None
    step2RunId: Optional[str] = None


class RunStatusResponse(BaseModel):
    id: str
    status: str
