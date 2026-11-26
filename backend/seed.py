"""Initialise the SQLite DB and load the labelled SAMPLE dataset: python seed.py"""
from app.database.db import init_db, SessionLocal
from app.models.models import ProcessModel
from app.services.data import SAMPLE_PROCESSES

init_db()
with SessionLocal() as db:
    db.query(ProcessModel).delete()
    db.add_all(ProcessModel(pid=a, arrival=b, burst=c, importance=d, is_sample=True) for a, b, c, d in SAMPLE_PROCESSES)
    db.commit()
print(f"Seeded {len(SAMPLE_PROCESSES)} sample processes.")
