# SpeakPrep | Day 1
Standalone FastAPI implementation based on the Interview Practice Voice Agent brief.
Extract into a new folder. The API payloads and frontend are designed to be used together.
Do not overwrite your existing repository.

## Windows PowerShell
Install Python 3.11 or newer. Open PowerShell inside this folder containing app.py.

```powershell
py -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe -m uvicorn app:app --host 127.0.0.1 --port 8000
```

Open http://127.0.0.1:8000 in Chrome or Edge. Use Ctrl+C to stop.
On macOS/Linux use python3 -m venv .venv and .venv/bin/python for both commands.

Without a key, you can record and play back your own voice locally. In Project interview,
View example shows a fixed sample. Browser speech depends on available system voices.
No evaluation is performed in demo mode.

## Live practice
Stop the server. Copy .env.example to .env once and set SARVAM_API_KEY locally, or
inject that environment variable with a secret manager. Restart the server.
Keep the key and private model configuration out of screenshots, logs and Git.
Key configured only means a key was found. API calls can consume credits.
This version uses direct server-side HTTP calls to Sarvam. It does not integrate
your existing vault helper. Keep it on localhost. Add authentication, rate limits
and request size limits before exposing this server publicly.

1. Select a topic and play the question. Each topic has one starting question.
2. Record for up to 30 seconds or choose a browser-decodable file up to 12 MB.
3. Listen before submitting. Audio is converted to 16 kHz mono WAV in the browser.
   Recordings are capped at 30 seconds. Longer uploads are rejected.
4. Get feedback sends speech to Sarvam for codemix transcription and the transcript
   to its conversation model. Playback sends the chosen text for speech synthesis.
   Only use recordings you have permission to share. The app has no history database.
5. Listen to the rewrite. Retry compares the last two attempts on this question.
   A new topic or follow-up resets the comparison. Refresh clears the session.
   Scores are practice estimates. Filler detection is limited to the transcript.

## Optional motion
Native transitions work offline. With Node installed, run npm install from this folder
and reload to enable local GSAP and desktop Lenis. No CDN calls. Reduced motion is respected.
The optional npm install and visual effects were not verified in the build environment.

## Checks
Run python -m unittest -v using the virtual environment and node test_ui.cjs with Node 20+.
These use mock services and simulated browser objects, no real microphone or API credits.

Before demo day, check actual permission denial, a short Telenglish recording, a full
30-second take, a Hinglish upload, transcript accuracy, corrected playback, retry and
follow-up. Check Android over a trusted HTTPS origin. Do not use real student data
without consent. Verify credit balance separately.
