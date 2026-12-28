# SpeakPrep — 2-minute judge test guide

Live: https://speakprep-interview-agent.vercel.app/
Demo video: https://drive.google.com/file/d/1JlwhPMDz3QogNrXgLWCqKqCrQg3fF4dn/view?usp=drivesdk

## Try it in 2 minutes (no key needed for demo mode)

1. Open the live link. Start here: Play -> Record.
2. Pick a topic (Project / HR / Python / Data structures) and a language.
   10 Indian languages + English are supported end to end.
3. Play the question (Bulbul TTS speaks it out loud).
4. Record a 30-second answer in your own language — code-mixing is
   welcome (Telenglish, Hinglish, Tanglish). Saaras codemix transcribes it.
5. Read the coach feedback from Sarvam-105B: score out of 10, clarity,
   missing points, filler words, a corrected 30-second English answer,
   and a follow-up question.
6. Mayura translates the corrected answer back into your language.
   Listen to it in English or your language, then retry and compare.

Without a key the app runs in clearly labelled demo/mock mode and never
fakes a real result. Paste your own Sarvam key in the UI (kept only in
your tab) for the real loop. The owner's key is never exposed publicly.

## The 7 Sarvam products, and where each one earns its place

| Product | Job in SpeakPrep |
|---|---|
| Bulbul TTS | Speaks the question and the corrected answer |
| Saaras STT (codemix) | Transcribes code-mixed spoken answers |
| Sarvam-105B Conversations | Coach: score, clarity, missing points, corrected answer |
| Mayura Translate | Corrected answer back into the student's language |
| Sarvam Dictate | Clean written version next to the raw transcript |
| Sarvam Prism | Calibrated readiness decision (ready / almost / needs practice) |
| Sarvam Document AI | Parses resume PDFs for tailored questions |

Optional panels (API key, resume-tailored questions) sit below the main
flow — a Day 3 stranger test showed they confused first-time users up
front, so they were moved down the same day.

## Honest limits

- 30-second answers by design: Saaras REST caps clips at 30s, and real
  interview answers should fit in 30s anyway.
- Public deploy is demo + bring-your-own-key (Vercel Hobby, no owner
  key or credits exposed).
- Resume text is treated as untrusted data and is not stored.
- Mock fallbacks are always labelled in the UI and API.

Built solo for the Sarvam Year-End Hackathon (25-30 Dec 2026),
Beta Testers track.
