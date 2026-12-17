import os
from pathlib import Path
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    openai_api_key: str = ""
    openai_model: str = "gpt-4o-mini"
    data_dir: str = "./data"
    chroma_dir: str = "./data/vector_db"
    max_upload_mb: int = 25

    model_config = SettingsConfigDict(env_file=".env", extra="ignore")


settings = Settings()
ROOT_DIR = Path(__file__).resolve().parent.parent
DATA_DIR = (ROOT_DIR / settings.data_dir).resolve() if not os.path.isabs(settings.data_dir) else Path(settings.data_dir)
CHROMA_DIR = (ROOT_DIR / settings.chroma_dir).resolve() if not os.path.isabs(settings.chroma_dir) else Path(settings.chroma_dir)
DATA_DIR.mkdir(parents=True, exist_ok=True)
