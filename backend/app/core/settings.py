from pydantic_settings import BaseSettings
from typing import List


class Settings(BaseSettings):
    SECRET_KEY: str = ""
    LOG_LEVEL: str = "INFO"
    CORS_ORIGINS: List[str] = ["http://localhost:5180", "http://127.0.0.1:5180"]

    model_config = {"env_file": ".env", "env_file_encoding": "utf-8"}


settings = Settings()
