from sqlalchemy import create_engine, inspect, text
from sqlalchemy.orm import DeclarativeBase, sessionmaker
from app.core.config import settings


class Base(DeclarativeBase):
    pass


def make_engine(url: str):
    return create_engine(url, connect_args={"check_same_thread": False} if url.startswith("sqlite") else {})


engine = make_engine(settings.database_url)
SessionLocal = sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)


def init_db(eng=None):
    from app.models import models  # noqa: F401  (register tables)
    target = eng or engine
    Base.metadata.create_all(target)
    inspector = inspect(target)
    if "optimization_runs" in inspector.get_table_names():
        cols = {c["name"] for c in inspector.get_columns("optimization_runs")}
        with target.begin() as conn:
            if "algorithm" not in cols:
                conn.execute(text("ALTER TABLE optimization_runs ADD COLUMN algorithm VARCHAR(20) DEFAULT 'ga' NOT NULL"))
            if "runtime_ms" not in cols:
                conn.execute(text("ALTER TABLE optimization_runs ADD COLUMN runtime_ms FLOAT DEFAULT 0.0 NOT NULL"))


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
