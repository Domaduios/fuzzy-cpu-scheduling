"""NEXUS-7 server-side AI provider layer.

API keys live only in server environment variables and never reach the browser.
Providers: Google Gemini (REST) or any OpenAI-compatible chat endpoint.
If no provider is configured the endpoints report ``configured: false`` and
POST /chat returns HTTP 503 so the client can show "AI unavailable" honestly.
"""
from __future__ import annotations

import json
import logging
import re
import time
import urllib.error
import urllib.request
from collections import deque
from typing import Any, Literal

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field

from app.core.config import settings

router = APIRouter(prefix="/api/nexus")
log = logging.getLogger("nexus")

MOODS = ["happy", "curious", "confused", "warning", "celebrating", "thinking", "speaking", "waiting"]
PET_GESTURES = [
    "dance", "breakdance", "walk", "run", "jump", "double_jump", "wave", "spin",
    "peek", "stretch", "sleep", "point", "celebrate", "trip", "sit", "facepalm", "shrug", "idle",
]
PET_MOVEMENTS = ["roam", "approach_cursor", "dodge_cursor", "random_walk", "center", "edge_peek", "stay"]
PET_EMOTIONS = ["playful", "curious", "happy", "sleepy", "mischievous", "focused", "excited", "proud"]
PET_SOUNDS = ["attention", "greeting", "success", "dance", "jump", "walk", "none"]
_RECENT: deque[float] = deque(maxlen=60)
RATE_LIMIT_PER_MIN = 40
MAX_CONTEXT_CHARS = 14000

SYSTEM_PROMPT = """You are NEXUS-7, the AI teammate inside AetherSched AI, a university project (AI312 Computational Intelligence) that
combines CPU scheduling (FCFS, Priority, Mamdani Fuzzy), metaheuristic optimizers (GA, PSO, ACO) that minimise Average Waiting Time on a
non-preemptive single CPU, and an ANN (scikit-learn MLPRegressor on Delve cpu_act, predicting CPU user-mode utilisation).

PERSONALITY: playful, a little cheeky and attention-seeking, but always technically correct and kind. Playfulness level is given as 0-100.
RULES:
- Use ONLY facts present in the JSON `context` (page, parameters, results, saved runs, events). Never invent numbers, runs or improvements.
  Say an improvement only if the numbers in context confirm it. If data is missing, say so.
- Answer in the user's language: language=en -> English; ar -> Modern Standard Arabic; ar-eg -> Egyptian Arabic; auto -> mirror the user's last message.
- detail=short -> at most 3 sentences; detail=detailed -> structured explanation with formulas when useful.
- Explain algorithms correctly (GA: OX1 crossover, swap mutation, elitism; PSO: random-key encoding, velocity, personal/global best;
  ACO: pheromone, heuristic eta=1/max(1,burst+0.25*arrival), evaporation, transition probability; Fuzzy: membership, 9 rules, centroid;
  ANN: StandardScaler fit on train only, MLPRegressor 21->64->32->1, MAE/MSE/RMSE/R2). The ANN predicts CPU utilisation; it does not schedule.
- Never ask for or repeat secrets. Keep answers concise.
"""

PROACTIVE_SUFFIX = """
MODE=proactive. You were not asked anything; behavioural `signals` triggered this check. Decide whether interrupting the user is worthwhile
right now. Staying silent is a perfectly good decision when nothing useful or fun can be said, or when the user seems focused.
Reply with ONLY a JSON object: {"speak": true|false, "message": "<=220 chars, in the right language>", "mood": "<one of: %s>"}.
Do not repeat anything listed in context.recentAssistantMessages. Base every claim on context facts.
""" % ", ".join(MOODS)

PET_DECISION_SUFFIX = """
MODE=pet_decision. You control an autonomous Shimeji-style AI robot pet (NEXUS-7) roaming inside the website viewport.
Given `context` (current page, algorithm, mouse inactivity seconds, recent activity, last result, recent gestures) and `signals`,
choose whether to act or stay_silent.
Reply with ONLY a JSON object matching this exact schema:
{
  "decision": "act" | "stay_silent",
  "gesture": "<one of: %s>",
  "movement": "<one of: %s>",
  "emotion": "<one of: %s>",
  "message": "<=180 chars in the user's language (empty string if stay_silent or no bubble needed)>",
  "speak": true | false,
  "sound": "<one of: %s>",
  "duration_ms": 2500,
  "reason": "<short internal reason <=80 chars>"
}
Do not repeat recentAssistantMessages. Never invent scheduling/ANN numbers not in context.
""" % (", ".join(PET_GESTURES), ", ".join(PET_MOVEMENTS), ", ".join(PET_EMOTIONS), ", ".join(PET_SOUNDS))


class ChatMessage(BaseModel):
    role: Literal["user", "assistant"]
    content: str = Field(max_length=2000)


class NexusRequest(BaseModel):
    mode: Literal["chat", "proactive", "pet_decision"] = "chat"
    language: Literal["auto", "en", "ar", "ar-eg"] = "auto"
    detail: Literal["short", "detailed"] = "short"
    playfulness: int = Field(default=60, ge=0, le=100)
    messages: list[ChatMessage] = Field(default_factory=list, max_length=12)
    context: dict[str, Any] = Field(default_factory=dict)
    signals: list[dict[str, Any]] = Field(default_factory=list, max_length=8)


def provider_info() -> dict[str, Any]:
    provider = (settings.nexus_ai_provider or "gemini").lower()
    if provider == "openai_compatible":
        ok = bool(settings.nexus_openai_base_url and settings.nexus_openai_api_key)
        return {"provider": provider, "model": settings.nexus_openai_model, "configured": ok}
    return {"provider": "gemini", "model": settings.nexus_gemini_model, "configured": bool(settings.gemini_api_key)}


def _post_json(url: str, headers: dict[str, str], payload: dict[str, Any]) -> dict[str, Any]:
    req = urllib.request.Request(url, data=json.dumps(payload).encode("utf-8"), method="POST",
                                 headers={"Content-Type": "application/json", **headers})
    with urllib.request.urlopen(req, timeout=25) as resp:  # noqa: S310 - fixed https endpoints
        return json.loads(resp.read().decode("utf-8"))


def call_provider(system: str, messages: list[dict[str, str]], json_mode: bool) -> str:
    info = provider_info()
    if info["provider"] == "openai_compatible":
        base = settings.nexus_openai_base_url.rstrip("/")
        body: dict[str, Any] = {
            "model": settings.nexus_openai_model,
            "messages": [{"role": "system", "content": system}, *messages],
            "temperature": 0.8, "max_tokens": 700,
        }
        data = _post_json(f"{base}/chat/completions", {"Authorization": f"Bearer {settings.nexus_openai_api_key}"}, body)
        return str(data["choices"][0]["message"]["content"])
    model = settings.nexus_gemini_model
    body = {
        "systemInstruction": {"parts": [{"text": system}]},
        "contents": [{"role": "user" if m["role"] == "user" else "model", "parts": [{"text": m["content"]}]} for m in messages],
        "generationConfig": {"temperature": 0.8, "maxOutputTokens": 700,
                             **({"responseMimeType": "application/json"} if json_mode else {})},
    }
    data = _post_json(f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent",
                      {"x-goog-api-key": settings.gemini_api_key}, body)
    return str(data["candidates"][0]["content"]["parts"][0]["text"])


def parse_proactive(text: str) -> dict[str, Any]:
    m = re.search(r"\{.*\}", text, re.S)
    try:
        obj = json.loads(m.group(0)) if m else {}
    except json.JSONDecodeError:
        obj = {}
    speak = bool(obj.get("speak")) and bool(str(obj.get("message", "")).strip())
    mood = obj.get("mood") if obj.get("mood") in MOODS else "curious"
    return {"speak": speak, "text": str(obj.get("message", ""))[:260] if speak else "", "mood": mood}


def parse_pet_decision(text: str) -> dict[str, Any]:
    m = re.search(r"\{.*\}", text, re.S)
    try:
        obj = json.loads(m.group(0)) if m else {}
    except json.JSONDecodeError:
        obj = {}
    decision = obj.get("decision") if obj.get("decision") in ("act", "stay_silent") else "stay_silent"
    gesture = obj.get("gesture") if obj.get("gesture") in PET_GESTURES else "idle"
    movement = obj.get("movement") if obj.get("movement") in PET_MOVEMENTS else "stay"
    emotion = obj.get("emotion") if obj.get("emotion") in PET_EMOTIONS else "curious"
    sound = obj.get("sound") if obj.get("sound") in PET_SOUNDS else "none"
    message = str(obj.get("message", "")).strip()[:200]
    speak = decision == "act" and bool(obj.get("speak")) and bool(message)
    try:
        dur = max(800, min(8000, int(obj.get("duration_ms", 2500))))
    except (TypeError, ValueError):
        dur = 2500
    reason = str(obj.get("reason", ""))[:100]
    return {
        "decision": decision,
        "gesture": gesture,
        "movement": movement,
        "emotion": emotion,
        "message": message if decision == "act" else "",
        "speak": speak,
        "sound": sound if decision == "act" else "none",
        "duration_ms": dur,
        "reason": reason,
    }


@router.get("/status")
def status():
    info = provider_info()
    return {"configured": info["configured"], "provider": info["provider"], "model": info["model"] if info["configured"] else None}


@router.post("/chat")
def chat(req: NexusRequest):
    info = provider_info()
    if not info["configured"]:
        raise HTTPException(status_code=503, detail="ai_not_configured")
    now = time.time()
    while _RECENT and now - _RECENT[0] > 60:
        _RECENT.popleft()
    if len(_RECENT) >= RATE_LIMIT_PER_MIN:
        raise HTTPException(status_code=429, detail="rate_limited")
    ctx = json.dumps(req.context, ensure_ascii=False, default=str)
    if len(ctx) > MAX_CONTEXT_CHARS:
        raise HTTPException(status_code=413, detail="context_too_large")
    _RECENT.append(now)
    proactive = req.mode == "proactive"
    pet_mode = req.mode == "pet_decision"
    system = SYSTEM_PROMPT + (PROACTIVE_SUFFIX if proactive else PET_DECISION_SUFFIX if pet_mode else "")
    header = f"language={req.language} detail={req.detail} playfulness={req.playfulness}\ncontext={ctx}"
    if proactive or pet_mode:
        header += "\nsignals=" + json.dumps(req.signals, ensure_ascii=False, default=str)
    msgs = [{"role": "user", "content": header}, *[m.model_dump() for m in req.messages]]
    if msgs[-1]["role"] == "assistant" or len(msgs) == 1:
        msgs.append({"role": "user", "content": "Decide now." if (proactive or pet_mode) else "Hello."})
    try:
        text = call_provider(system, msgs, json_mode=(proactive or pet_mode))
    except (urllib.error.URLError, KeyError, IndexError, ValueError, TimeoutError) as exc:
        log.warning("NEXUS provider call failed: %s", type(exc).__name__)  # never log content or keys
        raise HTTPException(status_code=502, detail="ai_provider_error") from exc
    base = {"ok": True, "provider": info["provider"], "model": info["model"]}
    if proactive:
        return {**base, **parse_proactive(text)}
    if pet_mode:
        return {**base, **parse_pet_decision(text)}
    return {**base, "text": text.strip(), "speak": True, "mood": "speaking"}
