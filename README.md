# Interview Practice Voice Agent

Sarvam Year-End Hackathon (25–30 Dec 2026) — Day 1 build.

**The loop:** Sarvam's TTS asks an interview question out loud → you answer
in 30 seconds, Telenglish/Hinglish welcome → Saaras codemix transcribes it →
Sarvam-105B Conversations returns a score, clarity note, missing points,
filler words, a corrected 30-second answer, and the next question.

## Architecture

```
Browser (GSAP + Lenis UI, MediaRecorder, 30s timer)
   │  POST /api/question          POST /api/answer (audio upload)
FastAPI (app.py)
   ├─ TTS  bulbul:v3, speaker shubh      api.sarvam.ai/text-to-speech
   ├─ STT  saaras:v4, mode=codemix       api.sarvam.ai/speech-to-text
   └─ Chat sarvam-105b-conversations     api.sarvam.ai/v2/chat/completions
```

- The 30-second answer timer is a feature, not a limit: Saaras REST caps
  clips at 30s, and real interview answers should fit in 30s anyway.
- TTS model is env-configurable (`SARVAM_TTS_MODEL`) so Sarvam's latest TTS
  model (Beta Tester early access) can be A/B-tested against `bulbul:v3`
  without code changes. The safe fallback stays wired for after 30 Dec.
- Feedback JSON is repair-parsed (code fences stripped, outermost object
  extracted) so a messy model reply never reaches the user raw.
- **Real API:** set `SARVAM_API_KEY` in `.env` (see `.env.example`) →
  direct HTTPS calls. `/api/health` reports `mode`: `env-key` / `mock`.
- **Mock mode:** only when neither route exists, or a real call fails →
  clearly labelled mock responses (`"mock": true` + note), UI still works
  end-to-end (browser voice speaks the question). If STT succeeds but
  feedback fails, the real transcript is kept and only feedback is mock
  (`"feedback_mock": true`).

## Run

```bash
cp .env.example .env        # put SARVAM_API_KEY in .env — never commit it
pip install -r requirements.txt
uvicorn app:app --reload --port 8000
# open http://localhost:8000
```

## Honest status (Day 1, 25 Dec)

- ✅ Backend + UI built; mock loop verified end-to-end (health, question,
  answer, UI load).
- ✅ **Real API verified end-to-end 25 Dec** via the Secure Vault helper
  (`mode: vault-helper`, `mock: false`): `POST /api/question` returned real
  bulbul:v3/shubh audio (48,966-byte WAV, ~2.1s); `POST /api/answer` with a
  smoke WAV returned a real Saaras codemix transcript + real
  105B-conversations feedback JSON (score/clarity/missing points/corrected
  answer/next question, ~3.7s). UI served HTTP 200.
- ⏳ Still to run: (1) TTS A/B — Sarvam's latest TTS model vs
  bulbul:v3/shubh, pick by ear; (2) Saaras codemix on a real 10s Telenglish
  answer recorded by Tej (smoke test used TTS-generated audio, not a human
  voice); (3) browser MediaRecorder (webm) upload path — helper labels
  uploads `audio.wav`, untested with webm bytes. Check Indus credits.
- ⏳ Not yet: public GitHub repo, daily post, leaderboard form update.
