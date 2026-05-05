from typing import Optional
from pydantic import BaseModel


class CreateProviderRequest(BaseModel):
    provider: str
    label: str
    model: str
    baseUrl: Optional[str] = None
    apiKey: str


class UpdateProviderRequest(BaseModel):
    label: Optional[str] = None
    model: Optional[str] = None
    baseUrl: Optional[str] = None
    apiKey: Optional[str] = None


class ProviderResponse(BaseModel):
    id: str
    provider: str
    label: str
    model: str
    baseUrl: Optional[str] = None
    apiKeyMasked: str
    createdAt: str
    updatedAt: str
    isActive: bool


class ValidateProviderResponse(BaseModel):
    ok: bool
    message: str
