from pathlib import Path

BACKEND_DIR = Path(__file__).parent.parent.parent.resolve()

DB_PATH = BACKEND_DIR / "db" / "db.json"

STORAGE_DIR = BACKEND_DIR / "storage"
RUNS_DIR = STORAGE_DIR / "runs"

CHROMA_PATH = BACKEND_DIR / "db" / "chroma"


def run_dir(run_id: str) -> Path:
    return RUNS_DIR / run_id


def ensure_dirs() -> None:
    for d in [DB_PATH.parent, STORAGE_DIR, RUNS_DIR, CHROMA_PATH]:
        d.mkdir(parents=True, exist_ok=True)
