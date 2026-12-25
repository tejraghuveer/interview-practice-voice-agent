"""Interview Practice Voice Agent — Sarvam Year-End Hackathon, Day 1.

Loop: Bulbul (TTS) asks the question -> Saaras codemix (STT) understands the
student's Telenglish/Hinglish answer -> Sarvam-105B Conversations returns
feedback JSON + a corrected 30-second answer.

Real API, two routes:
1. SARVAM_API_KEY in env/.env -> direct HTTPS calls to api.sarvam.ai.
2. No env key but the Secure Vault helper exists
   (~/workspace/custom-connectors/custom.sarvam/bin/sarvam_call.py, override
   with SARVAM_HELPER) -> call it as a subprocess; the key never touches
   this process or disk here.

Mock mode only when neither route exists, or a real call fails — always
labelled honestly in the response ("mock": true + note).
"""
import asyncio
import base64
import json
import os
import re
import sys
import tempfile

import httpx
from dotenv import load_dotenv
from fastapi import FastAPI, File, Form, UploadFile
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

load_dotenv()

API_KEY = os.getenv("SARVAM_API_KEY", "").strip()
HELPER = os.path.expanduser(os.getenv(
    "SARVAM_HELPER",
    "~/workspace/custom-connectors/custom.sarvam/bin/sarvam_call.py"))
TTS_MODEL = os.getenv("SARVAM_TTS_MODEL", "bulbul:v3")
TTS_SPEAKER = os.getenv("SARVAM_TTS_SPEAKER", "shubh")
STT_MODEL = os.getenv("SARVAM_STT_MODEL", "saaras:v4")
CHAT_MODEL = os.getenv("SARVAM_CHAT_MODEL", "sarvam-105b-conversations")

if API_KEY:
    MODE = "env-key"
elif os.path.isfile(HELPER):
    MODE = "vault-helper"
else:
    MODE = "mock"
MOCK = MODE == "mock"

BASE = os.path.dirname(os.path.abspath(__file__))
app = FastAPI(title="Interview Practice Voice Agent")

QUESTIONS = [
    "Tell me about yourself.",
    "Explain one project you built and your role in it.",
    "What is the difference between a list and a tuple in Python?",
    "Why do you want this internship?",
    "Explain REST APIs in simple words.",
]

FEEDBACK_SYSTEM = (
    "You are an interview coach for Indian B.Tech students. Given a question "
    "and the student's spoken answer transcript, return ONLY valid JSON: "
    '{"score": 0-10, "clarity": "one line", "missing_points": ["..."], '
    '"filler_words": ["..."], "corrected_answer": "a strong 30-second spoken '
    'answer in simple English", "next_question": "one follow-up question"}. '
    "Be honest, specific, encouraging. Never invent experience the student "
    "did not mention."
)

MOCK_FEEDBACK = {
    "score": 6,
    "clarity": "[MOCK] Answer understood, but structure it: who you are, what you built, what you want.",
    "missing_points": ["[MOCK] One concrete project with your role", "[MOCK] Why this role"],
    "filler_words": ["uh", "actually"],
    "corrected_answer": (
        "[MOCK] I am a third-year B.Tech Data Science student. I build with "
        "Python and FastAPI, and recently I built a RAG assistant with "
        "citations. I am looking for a remote internship where I can ship "
        "real features and learn production engineering."
    ),
    "next_question": "Explain one project you built and your role in it.",
}


def headers():
    return {"api-subscription-key": API_KEY}


async def run_helper(args, timeout=90):
    """Run sarvam_call.py; return stdout text. Raise on failure."""
    proc = await asyncio.create_subprocess_exec(
        sys.executable, HELPER, *args,
        stdout=asyncio.subprocess.PIPE, stderr=asyncio.subprocess.PIPE)
    try:
        out, err = await asyncio.wait_for(proc.communicate(), timeout)
    except asyncio.TimeoutError:
        proc.kill()
        raise RuntimeError(f"helper timed out after {timeout}s")
    if proc.returncode != 0:
        raise RuntimeError(
            f"helper {args[0]} failed (rc={proc.returncode}): "
            + err.decode(errors="replace").strip()[-300:])
    return out.decode(errors="replace")


async def tts_real(text):
    """Return base64 WAV audio for text via the active real route."""
    if MODE == "env-key":
        async with httpx.AsyncClient(timeout=60) as client:
            r = await client.post(
                "https://api.sarvam.ai/text-to-speech",
                headers=headers(),
                json={"text": text[:2500], "target_language_code": "en-IN",
                      "speaker": TTS_SPEAKER, "model": TTS_MODEL},
            )
            r.raise_for_status()
            return (r.json().get("audios") or [None])[0]
    fd, path = tempfile.mkstemp(suffix=".wav")
    os.close(fd)
    try:
        await run_helper(["tts", text[:2500], path, TTS_MODEL, TTS_SPEAKER])
        with open(path, "rb") as f:
            return base64.b64encode(f.read()).decode()
    finally:
        os.unlink(path)


async def stt_real(blob, filename, content_type):
    """Return transcript for audio bytes via the active real route."""
    if MODE == "env-key":
        async with httpx.AsyncClient(timeout=90) as client:
            r = await client.post(
                "https://api.sarvam.ai/speech-to-text",
                headers=headers(),
                files={"file": (filename or "answer.webm", blob,
                                content_type or "audio/webm")},
                data={"model": STT_MODEL, "mode": "codemix"},
            )
            r.raise_for_status()
            return r.json().get("transcript", "")
    suffix = os.path.splitext(filename or "answer.wav")[1] or ".wav"
    fd, path = tempfile.mkstemp(suffix=suffix)
    try:
        with os.fdopen(fd, "wb") as f:
            f.write(blob)
        out = await run_helper(["stt", path, "codemix"])
        return json.loads(out).get("transcript", "")
    finally:
        os.unlink(path)


async def chat_real(question_text, transcript):
    """Return raw model text for feedback via the active real route."""
    user = f"Question: {question_text}\nAnswer transcript: {transcript}"
    if MODE == "env-key":
        async with httpx.AsyncClient(timeout=90) as client:
            r = await client.post(
                "https://api.sarvam.ai/v2/chat/completions",
                headers={**headers(), "Content-Type": "application/json"},
                json={"model": CHAT_MODEL, "temperature": 0.3,
                      "messages": [
                          {"role": "system", "content": FEEDBACK_SYSTEM},
                          {"role": "user", "content": user},
                      ]},
            )
            r.raise_for_status()
            return r.json()["choices"][0]["message"]["content"]
    return await run_helper(["chat", FEEDBACK_SYSTEM, user])


@app.get("/api/health")
def health():
    return {
        "status": "ok",
        "mode": MODE,
        "mock": MOCK,
        "tts_model": TTS_MODEL,
        "tts_speaker": TTS_SPEAKER,
        "stt_model": STT_MODEL,
        "chat_model": CHAT_MODEL,
    }


@app.post("/api/question")
async def question(payload: dict):
    """Return the question text + TTS audio (base64) for it."""
    idx = int(payload.get("index", 0)) % len(QUESTIONS)
    text = payload.get("text") or QUESTIONS[idx]
    if MOCK:
        return {"mock": True, "mode": MODE, "index": idx, "question": text,
                "audio_base64": None,
                "note": "Mock mode: no SARVAM_API_KEY and no vault helper, "
                        "browser voice will speak it."}
    try:
        audio_b64 = await tts_real(text)
    except Exception as e:
        return {"mock": True, "mode": MODE, "index": idx, "question": text,
                "audio_base64": None,
                "note": f"Real TTS failed ({e}); mock fallback, "
                        "browser voice will speak it."}
    return {"mock": False, "mode": MODE, "index": idx, "question": text,
            "audio_base64": audio_b64}


def repair_json(raw: str) -> dict:
    """Strip code fences / surrounding prose, parse, retry once on the
    outermost {...} block. Never raise raw model text to the user."""
    cleaned = re.sub(r"```(?:json)?", "", raw).strip()
    try:
        return json.loads(cleaned)
    except json.JSONDecodeError:
        start, end = cleaned.find("{"), cleaned.rfind("}")
        if start != -1 and end > start:
            return json.loads(cleaned[start:end + 1])
        raise


@app.post("/api/answer")
async def answer(question_text: str = Form(...), audio: UploadFile = File(...)):
    """Audio -> Saaras codemix transcript -> 105B feedback JSON."""
    blob = await audio.read()
    if MOCK:
        return {"mock": True, "mode": MODE,
                "transcript": "[MOCK] Uh, I am Tej, third year B.Tech, actually I built one RAG project with FastAPI.",
                "feedback": MOCK_FEEDBACK}
    try:
        transcript = await stt_real(blob, audio.filename, audio.content_type)
    except Exception as e:
        return {"mock": True, "mode": MODE,
                "transcript": "[MOCK] Real STT failed; mock transcript shown.",
                "feedback": MOCK_FEEDBACK,
                "note": f"Real STT failed ({e}); mock fallback."}
    try:
        raw = await chat_real(question_text, transcript)
        feedback = repair_json(raw)
    except Exception as e:
        # Transcript is real; only feedback fell back. Say so.
        feedback = {**MOCK_FEEDBACK,
                    "clarity": f"[MOCK feedback] Real feedback failed ({e}) — try again.",
                    "corrected_answer": "", "next_question": QUESTIONS[0]}
        return {"mock": False, "mode": MODE, "transcript": transcript,
                "feedback": feedback, "feedback_mock": True}
    return {"mock": False, "mode": MODE, "transcript": transcript,
            "feedback": feedback}


@app.get("/")
def index():
    return FileResponse(os.path.join(BASE, "static", "index.html"))


app.mount("/static", StaticFiles(directory=os.path.join(BASE, "static")), name="static")
