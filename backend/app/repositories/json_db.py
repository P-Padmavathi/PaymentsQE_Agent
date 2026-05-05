import json
import logging
import threading
from pathlib import Path
from typing import Callable

logger = logging.getLogger(__name__)

_EMPTY_DB: dict = {
    "runs": [],
    "providerConfigs": [],
}


class JsonDB:
    def __init__(self, db_path: Path) -> None:
        self._path = db_path
        self._lock = threading.RLock()

    def _read_raw(self) -> dict:
        if not self._path.exists():
            return {k: list(v) for k, v in _EMPTY_DB.items()}
        try:
            return json.loads(self._path.read_text(encoding="utf-8"))
        except (json.JSONDecodeError, OSError) as exc:
            logger.warning("db.json parse error, resetting: %s", exc)
            return {k: list(v) for k, v in _EMPTY_DB.items()}

    def _write_raw(self, data: dict) -> None:
        self._path.parent.mkdir(parents=True, exist_ok=True)
        self._path.write_text(json.dumps(data, indent=2, ensure_ascii=False), encoding="utf-8")

    def read(self) -> dict:
        with self._lock:
            return self._read_raw()

    def transaction(self, fn: Callable[[dict], None]) -> None:
        with self._lock:
            data = self._read_raw()
            fn(data)
            self._write_raw(data)

    def get_collection(self, collection: str) -> list:
        return self.read().get(collection, [])

    def find_one(self, collection: str, id: str) -> dict | None:
        return next((item for item in self.get_collection(collection) if item.get("id") == id), None)

    def upsert(self, collection: str, item: dict) -> None:
        def _tx(data: dict) -> None:
            col: list = data.setdefault(collection, [])
            idx = next((i for i, x in enumerate(col) if x.get("id") == item["id"]), None)
            if idx is not None:
                col[idx] = item
            else:
                col.append(item)
        self.transaction(_tx)

    def delete(self, collection: str, id: str) -> bool:
        removed = False

        def _tx(data: dict) -> None:
            nonlocal removed
            col: list = data.get(collection, [])
            new_col = [x for x in col if x.get("id") != id]
            removed = len(new_col) < len(col)
            data[collection] = new_col

        self.transaction(_tx)
        return removed

    def patch(self, collection: str, id: str, patch: dict) -> dict | None:
        result: dict | None = None

        def _tx(data: dict) -> None:
            nonlocal result
            col: list = data.get(collection, [])
            for item in col:
                if item.get("id") == id:
                    item.update(patch)
                    result = item
                    break

        self.transaction(_tx)
        return result
