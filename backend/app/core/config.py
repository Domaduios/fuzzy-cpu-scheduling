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


settings = Settings()
