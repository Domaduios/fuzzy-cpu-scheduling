import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import sessionmaker
from app.main import app
from app.database.db import Base, get_db, make_engine
from app.core.config import settings


@pytest.fixture()
def client(tmp_path, monkeypatch):
    eng = make_engine(f"sqlite:///{tmp_path/'t.db'}")
    from app.models import models  # noqa
    Base.metadata.create_all(eng)
    Session = sessionmaker(bind=eng, expire_on_commit=False)
    def override():
        db = Session()
        try: yield db
        finally: db.close()
    app.dependency_overrides[get_db] = override
    monkeypatch.setattr(settings, "reports_dir", str(tmp_path / "reports"))
    monkeypatch.setattr(settings, "figures_dir", str(tmp_path / "figs"))
    yield TestClient(app)
    app.dependency_overrides.clear()


P = {"pid": "A1", "arrival": 0, "burst": 5, "importance": 4}

def test_health(client): assert client.get("/api/health").json() == {"status": "ok"}

def test_crud(client):
    r = client.post("/api/processes", json=P); assert r.status_code == 201; i = r.json()["id"]
    assert client.post("/api/processes", json=P).status_code == 409
    assert client.put(f"/api/processes/{i}", json={**P, "burst": 9}).json()["burst"] == 9
    assert client.get(f"/api/processes/{i}").status_code == 200
    assert client.delete(f"/api/processes/{i}").status_code == 204
    assert client.get(f"/api/processes/{i}").status_code == 404
    assert client.delete("/api/processes/999").status_code == 404

@pytest.mark.parametrize("bad", [{"burst": 0}, {"burst": -1}, {"arrival": -1}, {"importance": 11}, {"importance": -1}, {"pid": "bad id!"}])
def test_validation(client, bad): assert client.post("/api/processes", json={**P, **bad}).status_code == 422

def test_csv_import(client):
    ok = b"pid,arrival,burst,importance\nX1,0,3,5\nX2,1,2,9\n"
    assert len(client.post("/api/processes/import-csv", files={"file": ("a.csv", ok)}).json()) == 2
    assert client.post("/api/processes/import-csv", files={"file": ("a.csv", b"pid,arrival\nX,1\n")}).status_code == 422
    assert client.post("/api/processes/import-csv", files={"file": ("a.csv", b"pid,arrival,burst,importance\nZ,0,0,5\n")}).status_code == 422
    assert client.post("/api/processes/import-csv", files={"file": ("a.csv", b"x" * 300_000)}).status_code == 413

def test_empty_simulation_rejected(client):
    assert client.post("/api/simulations/run", json={"algorithm": "fuzzy"}).status_code == 422

def test_simulation_flow(client):
    assert len(client.post("/api/processes/load-sample").json()) == 12
    r = client.post("/api/simulations/run", json={"algorithm": "fuzzy", "dataset": "current", "name": "t"})
    assert r.status_code == 201; sid = r.json()["id"]
    res = client.get(f"/api/simulations/{sid}/results").json()
    assert len(res["results"]) == 12 and res["metrics"]["cpu_utilization"] < 100
    cmp_ = client.get(f"/api/simulations/{sid}/comparison").json(); assert set(cmp_["metrics"]) == {"fuzzy", "priority", "fcfs"}
    assert len(client.get("/api/simulations").json()) == 1
    assert client.get(f"/api/simulations/{sid}/export.csv").text.startswith("algorithm,pid")
    assert client.get(f"/api/simulations/{sid}/export.json").json()["id"] == sid
    pdf = client.get(f"/api/simulations/{sid}/report.pdf"); assert pdf.status_code == 200 and pdf.content[:4] == b"%PDF"
    assert client.get(f"/api/simulations/{sid}/report.docx").status_code == 200
    s = client.get("/api/dashboard/summary").json(); assert s["simulations"] == 1 and s["total_processes"] == 12
    client.delete("/api/processes")  # deleting processes must not touch saved runs
    assert client.get(f"/api/simulations/{sid}").status_code == 200
    assert client.delete(f"/api/simulations/{sid}").status_code == 204
    assert client.get(f"/api/simulations/{sid}").status_code == 404

def test_missing_ids(client):
    for u in ["", "/results", "/comparison", "/export.csv", "/export.json", "/report.pdf"]:
        assert client.get(f"/api/simulations/999{u}").status_code == 404

def test_fuzzy_endpoints(client):
    assert len(client.get("/api/fuzzy/rules").json()) == 9
    c = client.get("/api/fuzzy/config").json(); assert c["editable"] is False and "curve" in c["membership_functions"]["waiting"]
    assert 0 <= client.post("/api/fuzzy/infer", json={"waiting": 50, "importance": 5}).json()["score"] <= 100
    assert client.post("/api/fuzzy/infer", json={"waiting": 500, "importance": 5}).status_code == 422
