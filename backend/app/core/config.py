from pathlib import Path
from pydantic_settings import BaseSettings, SettingsConfigDict

BASE_DIR = Path(__file__).resolve().parents[2]


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")
    database_url: str = f"sqlite:///{BASE_DIR / 'data' / 'fuzzy_cpu.db'}"
    cors_origins: str = "http://localhost:5173,http://127.0.0.1:5173"
    reports_dir: str = str(BASE_DIR / "reports")
    figures_dir: str = str(BASE_DIR.parent / "artifacts" / "figures")
    student_name: str = "[INSERT STUDENT NAME]"
    student_id: str = "[INSERT STUDENT ID]"
    max_csv_bytes: int = 200_000
    max_csv_rows: int = 500
    # NEXUS-7 AI provider (server-side only; all optional). See README "NEXUS-7 AI".
    nexus_ai_provider: str = "gemini"            # gemini | openai_compatible
    gemini_api_key: str = ""
    nexus_gemini_model: str = "gemini-3.5-flash-lite"
    nexus_openai_base_url: str = ""
    nexus_openai_api_key: str = ""
    nexus_openai_model: str = ""


settings = Settings()
