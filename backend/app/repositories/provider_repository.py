import uuid
from datetime import datetime, timezone
from typing import Optional
from app.repositories.json_db import JsonDB
from app.models.provider import ProviderConfig
from app.core.paths import DB_PATH
from app.core.security import encrypt_secret, decrypt_secret, mask_key

_COLLECTION = "providerConfigs"
_db = JsonDB(DB_PATH)


def _utcnow() -> str:
    return datetime.now(timezone.utc).isoformat()


def _to_model(record: dict) -> ProviderConfig:
    return ProviderConfig(**record)


def list_providers() -> list[ProviderConfig]:
    return [_to_model(r) for r in _db.get_collection(_COLLECTION)]


def get_provider(provider_id: str) -> Optional[ProviderConfig]:
    record = _db.find_one(_COLLECTION, provider_id)
    return _to_model(record) if record else None


def create_provider(
    provider: str,
    label: str,
    model: str,
    api_key: str,
    base_url: Optional[str] = None,
) -> ProviderConfig:
    now = _utcnow()
    config = ProviderConfig(
        id=f"provider_{provider}_{uuid.uuid4().hex[:8]}",
        provider=provider,
        label=label,
        model=model,
        baseUrl=base_url or None,
        apiKeyEncrypted=encrypt_secret(api_key),
        apiKeyMasked=mask_key(api_key),
        createdAt=now,
        updatedAt=now,
        isActive=True,
    )
    _db.upsert(_COLLECTION, config.model_dump())
    return config


def update_provider(
    provider_id: str,
    label: Optional[str] = None,
    model: Optional[str] = None,
    base_url: Optional[str] = None,
    api_key: Optional[str] = None,
) -> Optional[ProviderConfig]:
    record = _db.find_one(_COLLECTION, provider_id)
    if not record:
        return None

    patch: dict = {"updatedAt": _utcnow()}
    if label is not None:
        patch["label"] = label
    if model is not None:
        patch["model"] = model
    if base_url is not None:
        patch["baseUrl"] = base_url
    if api_key and api_key != "unchanged":
        patch["apiKeyEncrypted"] = encrypt_secret(api_key)
        patch["apiKeyMasked"] = mask_key(api_key)

    updated = _db.patch(_COLLECTION, provider_id, patch)
    return _to_model(updated) if updated else None


def delete_provider(provider_id: str) -> bool:
    return _db.delete(_COLLECTION, provider_id)


def get_decrypted_api_key(provider_id: str) -> Optional[str]:
    record = _db.find_one(_COLLECTION, provider_id)
    if not record or not record.get("apiKeyEncrypted"):
        return None
    return decrypt_secret(record["apiKeyEncrypted"])


def get_active_provider() -> Optional[ProviderConfig]:
    providers = list_providers()
    return next((p for p in providers if p.isActive), None)
