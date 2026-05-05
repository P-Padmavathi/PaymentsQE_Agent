from typing import Optional
from pydantic import BaseModel, Field
from datetime import datetime, timezone


def utcnow() -> str:
    return datetime.now(timezone.utc).isoformat()


class ProviderConfig(BaseModel):
    id: str
    provider: str
    label: str
    model: str
    baseUrl: Optional[str] = None
    apiKeyEncrypted: str
    apiKeyMasked: str
    createdAt: str = Field(default_factory=utcnow)
    updatedAt: str = Field(default_factory=utcnow)
    isActive: bool = True
