from contextlib import asynccontextmanager
from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.core.logging import configure_logging
from app.core.paths import ensure_dirs
from app.core.settings import settings
from app.api.routes import health, providers, runs, rag

configure_logging()


@asynccontextmanager
async def lifespan(app: FastAPI):
    ensure_dirs()
    yield


app = FastAPI(
    title="Payments Rail QE Agent API",
    version="1.0.0",
    description="FastAPI backend for the Payments Rail QE Agent – Static & Dynamic RAG + LLM-powered QE artefact generation.",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.exception_handler(Exception)
async def unhandled_exception_handler(request: Request, exc: Exception) -> JSONResponse:
    import logging
    logging.getLogger(__name__).exception("Unhandled error: %s", exc)
    return JSONResponse(
        status_code=500,
        content={"code": "INTERNAL_SERVER_ERROR", "message": str(exc), "details": {}},
    )


app.include_router(health.router, prefix="/api")
app.include_router(providers.router, prefix="/api")
app.include_router(runs.router, prefix="/api")
app.include_router(rag.router, prefix="/api")


if __name__ == "__main__":
    import uvicorn
    uvicorn.run("main:app", host="0.0.0.0", port=8020, reload=True)
