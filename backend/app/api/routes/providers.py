import logging
from fastapi import APIRouter, HTTPException, status
from app.schemas.provider_schemas import (
    CreateProviderRequest,
    UpdateProviderRequest,
    ProviderResponse,
    ValidateProviderResponse,
)
from app.repositories import provider_repository
from app.services import llm_service
from app.models.provider import ProviderConfig

router = APIRouter(prefix="/providers", tags=["Providers"])
logger = logging.getLogger(__name__)


def _to_response(config: ProviderConfig) -> ProviderResponse:
    return ProviderResponse(
        id=config.id,
        provider=config.provider,
        label=config.label,
        model=config.model,
        baseUrl=config.baseUrl,
        apiKeyMasked=config.apiKeyMasked,
        createdAt=config.createdAt,
        updatedAt=config.updatedAt,
        isActive=config.isActive,
    )


@router.get("", response_model=list[ProviderResponse])
async def list_providers() -> list[ProviderResponse]:
    return [_to_response(p) for p in provider_repository.list_providers()]


@router.post("", response_model=ProviderResponse, status_code=status.HTTP_201_CREATED)
async def create_provider(req: CreateProviderRequest) -> ProviderResponse:
    config = provider_repository.create_provider(
        provider=req.provider,
        label=req.label,
        model=req.model,
        api_key=req.apiKey,
        base_url=req.baseUrl,
    )
    return _to_response(config)


@router.put("/{provider_id}", response_model=ProviderResponse)
async def update_provider(provider_id: str, req: UpdateProviderRequest) -> ProviderResponse:
    config = provider_repository.update_provider(
        provider_id=provider_id,
        label=req.label,
        model=req.model,
        base_url=req.baseUrl,
        api_key=req.apiKey,
    )
    if not config:
        raise HTTPException(status_code=404, detail=_not_found(provider_id))
    return _to_response(config)


@router.delete("/{provider_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_provider(provider_id: str) -> None:
    removed = provider_repository.delete_provider(provider_id)
    if not removed:
        raise HTTPException(status_code=404, detail=_not_found(provider_id))


@router.post("/{provider_id}/validate", response_model=ValidateProviderResponse)
async def validate_provider(provider_id: str) -> ValidateProviderResponse:
    config = provider_repository.get_provider(provider_id)
    if not config:
        raise HTTPException(status_code=404, detail=_not_found(provider_id))
    api_key = provider_repository.get_decrypted_api_key(provider_id)
    if not api_key:
        return ValidateProviderResponse(ok=False, message="API key not found or could not be decrypted.")
    ok = await llm_service.validate_provider(config.provider, api_key, config.model, config.baseUrl)
    return ValidateProviderResponse(
        ok=ok,
        message="Connection successful." if ok else "Validation failed — check API key and model.",
    )


def _not_found(provider_id: str) -> dict:
    return {"code": "PROVIDER_NOT_FOUND", "message": f"Provider '{provider_id}' not found."}
