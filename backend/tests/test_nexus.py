"""NEXUS-7 server tests. Provider calls are MOCKED here - these are NOT real-LLM integration tests."""
from fastapi.testclient import TestClient

from app.api import nexus
from app.core.config import settings
from app.main import app

client = TestClient(app)


def _unconfigure(monkeypatch):
    monkeypatch.setattr(settings, "gemini_api_key", "")
    monkeypatch.setattr(settings, "nexus_ai_provider", "gemini")


def test_status_unconfigured_hides_model_and_never_leaks_key(monkeypatch):
    _unconfigure(monkeypatch)
    r = client.get("/api/nexus/status")
    assert r.status_code == 200
    assert r.json() == {"configured": False, "provider": "gemini", "model": None}


def test_chat_503_when_not_configured(monkeypatch):
    _unconfigure(monkeypatch)
    r = client.post("/api/nexus/chat", json={"mode": "chat", "messages": [{"role": "user", "content": "hi"}]})
    assert r.status_code == 503
    assert r.json()["detail"] == "ai_not_configured"


def test_status_never_returns_key(monkeypatch):
    monkeypatch.setattr(settings, "gemini_api_key", "SECRET-KEY-VALUE")
    body = client.get("/api/nexus/status").json()
    assert body["configured"] is True
    assert "SECRET-KEY-VALUE" not in str(body)


def test_chat_with_mocked_provider(monkeypatch):
    monkeypatch.setattr(settings, "gemini_api_key", "x")
    seen = {}

    def fake(system, messages, json_mode):
        seen.update(system=system, messages=messages, json_mode=json_mode)
        return "mock answer"

    monkeypatch.setattr(nexus, "call_provider", fake)
    r = client.post("/api/nexus/chat", json={"mode": "chat", "language": "en",
                                              "messages": [{"role": "user", "content": "explain alpha"}],
                                              "context": {"page": "aco", "params": {"alpha": 1}}})
    assert r.status_code == 200 and r.json()["text"] == "mock answer"
    assert seen["json_mode"] is False
    assert '"alpha": 1' in seen["messages"][0]["content"]  # real context reaches the prompt
    assert "NEXUS-7" in seen["system"]


def test_proactive_can_choose_silence_and_parse_json(monkeypatch):
    monkeypatch.setattr(settings, "gemini_api_key", "x")
    monkeypatch.setattr(nexus, "call_provider", lambda *a, **k: '{"speak": false, "message": "", "mood": "waiting"}')
    r = client.post("/api/nexus/chat", json={"mode": "proactive", "context": {}, "signals": [{"type": "idle"}]}).json()
    assert r["speak"] is False and r["text"] == ""
    monkeypatch.setattr(nexus, "call_provider", lambda *a, **k: 'noise {"speak": true, "message": "Hey!", "mood": "bogus"} tail')
    r = client.post("/api/nexus/chat", json={"mode": "proactive", "context": {}, "signals": []}).json()
    assert r["speak"] is True and r["text"] == "Hey!" and r["mood"] == "curious"


def test_provider_failure_is_502_not_fake_answer(monkeypatch):
    monkeypatch.setattr(settings, "gemini_api_key", "x")

    def boom(*a, **k):
        raise ValueError("bad")

    monkeypatch.setattr(nexus, "call_provider", boom)
    r = client.post("/api/nexus/chat", json={"mode": "chat", "messages": [{"role": "user", "content": "hi"}]})
    assert r.status_code == 502 and r.json()["detail"] == "ai_provider_error"


def test_oversized_context_rejected(monkeypatch):
    monkeypatch.setattr(settings, "gemini_api_key", "x")
    r = client.post("/api/nexus/chat", json={"mode": "chat", "context": {"blob": "a" * 15000}})
    assert r.status_code == 413


def test_pet_decision_schema_sanitized(monkeypatch):
    monkeypatch.setattr(settings, "gemini_api_key", "x")
    monkeypatch.setattr(
        nexus,
        "call_provider",
        lambda *a, **k: '{"decision":"act","gesture":"dance","movement":"roam","emotion":"playful","message":"Let us optimize!","speak":true,"sound":"dance","duration_ms":3000}',
    )
    r = client.post("/api/nexus/chat", json={"mode": "pet_decision", "context": {"page": "aco"}, "signals": [{"type": "idle"}]})
    assert r.status_code == 200
    d = r.json()
    assert d["decision"] == "act" and d["gesture"] == "dance" and d["movement"] == "roam" and d["sound"] == "dance"

    monkeypatch.setattr(
        nexus,
        "call_provider",
        lambda *a, **k: '{"decision":"act","gesture":"eval()","movement":"hack","emotion":"evil","sound":"boom","message":"Hi","speak":true,"duration_ms":99999}',
    )
    r2 = client.post("/api/nexus/chat", json={"mode": "pet_decision", "context": {}, "signals": []}).json()
    assert r2["gesture"] == "idle" and r2["movement"] == "stay" and r2["sound"] == "none" and r2["duration_ms"] == 8000
