from fastapi import APIRouter
from pydantic import BaseModel
from app.core.paths import DB_PATH

router = APIRouter(tags=["Health"])


class HealthResponse(BaseModel):
    status: str
    db_found: bool


@router.get("/health", response_model=HealthResponse)
async def health() -> HealthResponse:
    return HealthResponse(status="ok", db_found=DB_PATH.exists())
