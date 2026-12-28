"""Root app tests: languages, Mayura translate wiring, BYOK routing.

Run: python -m unittest test_app -v   (no network: Sarvam calls are faked
or forced into labelled mock mode)
"""
import io
import unittest
import wave
from unittest.mock import AsyncMock, patch

from fastapi.testclient import TestClient

import app


def wav(seconds=1):
    buf = io.BytesIO()
    with wave.open(buf, "wb") as w:
        w.setparams((1, 2, 16000, 0, "NONE", "NONE"))
        w.writeframes(b"\x01\x00" * 16000 * seconds)
    return buf.getvalue()


class Tests(unittest.TestCase):
    def setUp(self):
        self.client = TestClient(app.app)

    def test_health_lists_10_indian_languages_plus_english(self):
        d = self.client.get("/api/health").json()
        indian = [c for c in d["languages"] if c != "en-IN"]
        self.assertEqual(len(indian), 10)
        self.assertIn("te-IN", d["languages"])
        self.assertIn("od-IN", d["languages"])
        self.assertTrue(d["byok_supported"])
        for leaked in ("tts_model", "tts_speaker", "stt_model", "chat_model", "translate_model"):
            self.assertNotIn(leaked, d)
        self.assertEqual(len(d["products"]), 9)

    def test_mock_answer_has_labelled_mock_translation(self):
        with patch.object(app, "MODE", "mock"):
            r = self.client.post(
                "/api/answer",
                data={"question": "What did you build?", "language_code": "ta-IN"},
                files={"file": ("answer.wav", wav(), "audio/wav")},
            ).json()
        self.assertTrue(r["mock"])
        self.assertTrue(r["translate_mock"])
        self.assertIn("[MOCK Tamil translation]", r["translated_answer"])
        self.assertNotIn("[MOCK Tamil translation] [MOCK]", r["translated_answer"])
        self.assertEqual(r["translated_language"], "ta-IN")

    def test_english_mock_answer_marks_translate_mock_true(self):
        with patch.object(app, "MODE", "mock"):
            r = self.client.post(
                "/api/answer",
                data={"question": "What did you build?", "language_code": "en-IN"},
                files={"file": ("answer.wav", wav(), "audio/wav")},
            ).json()
        self.assertTrue(r["mock"])
        self.assertTrue(r["translate_mock"])

    def test_unknown_language_falls_back_to_telugu(self):
        self.assertEqual(app.clean_language("xx-IN"), "te-IN")
        self.assertEqual(app.clean_language("kn-IN"), "kn-IN")

    def test_real_path_translates_corrected_answer(self):
        feedback = (
            '{"correctness":3,"relevance":2,"structure":1,"completeness":1,'
            '"clarity":"Start with the problem.","missing_points":["Who needs it"],'
            '"corrected_answer":"I built StudyLens to find answers in PDFs.",'
            '"next_question":"How do you test it?","filler_words":[]}'
        )
        with patch.object(app, "MODE", "env-key"), \
             patch.object(app, "stt_real", AsyncMock(return_value="Nenu StudyLens build chesanu")), \
             patch.object(app, "chat_real", AsyncMock(return_value=feedback)), \
             patch.object(app, "translate_real", AsyncMock(return_value="TRANSLATED-TEXT")) as tr:
            r = self.client.post(
                "/api/answer",
                data={"question": "What did you build?", "language_code": "hi-IN"},
                files={"file": ("answer.wav", wav(), "audio/wav")},
            ).json()
        self.assertFalse(r["mock"])
        self.assertEqual(r["translated_answer"], "TRANSLATED-TEXT")
        self.assertFalse(r["translate_mock"])
        tr.assert_awaited_once()
        self.assertEqual(tr.await_args.args[1], "hi-IN")

    def test_english_selection_skips_translate_call(self):
        with patch.object(app, "translate_real", AsyncMock()) as tr:
            import asyncio
            result = {"corrected_answer": "Hello.", "mock": False}
            out = asyncio.run(app.add_translation(result, "en-IN"))
        tr.assert_not_awaited()
        self.assertEqual(out["translated_answer"], "Hello.")
        self.assertFalse(out["translate_mock"])

    def test_byok_header_routes_to_visitor_key(self):
        seen = {}

        async def fake_tts(text, language_code="en-IN", byok_key=None):
            seen["lang"] = language_code
            seen["key"] = byok_key
            return "ZmFrZQ=="

        with patch.object(app, "MODE", "mock"), patch.object(app, "tts_real", fake_tts):
            r = self.client.post(
                "/api/question",
                json={"text": "Namaste", "language_code": "hi-IN"},
                headers={"X-Sarvam-Api-Key": "visitor-key-123"},
            ).json()
        self.assertEqual(r["mode"], "byok")
        self.assertFalse(r["mock"])
        self.assertEqual(seen, {"lang": "hi-IN", "key": "visitor-key-123"})
        # The visitor key is never echoed back in the response.
        self.assertNotIn("visitor-key-123", str(r))

    def test_no_key_no_server_key_is_mock(self):
        with patch.object(app, "MODE", "mock"):
            r = self.client.post("/api/question", json={"text": "Hello"}).json()
        self.assertTrue(r["mock"])
        self.assertIsNone(r["audio"])

    def test_resume_mock_returns_tailored_questions(self):
        with patch.object(app, "MODE", "mock"):
            r = self.client.post(
                "/api/resume",
                data={"role": "Python Developer", "resume_text": "Built a FastAPI voice app using Python and SQL."},
            ).json()
        self.assertTrue(r["mock"])
        self.assertEqual(r["target_role"], "Python Developer")
        self.assertEqual(len(r["questions"]), 3)

    def test_resume_real_path_parses_json(self):
        llm_out = (
            '{"summary":"Student with FastAPI and SQL experience.",'
            '"skills":["Python","FastAPI","SQL"],'
            '"questions":["Explain your FastAPI project.","How do you handle SQL joins?","Why Python Developer?"]}'
        )
        with patch.object(app, "MODE", "env-key"), \
             patch.object(app, "resume_chat_real", AsyncMock(return_value=llm_out)):
            r = self.client.post(
                "/api/resume",
                data={"role": "Python Developer", "resume_text": "Built a FastAPI app with Python and SQL."},
            ).json()
        self.assertFalse(r["mock"])
        self.assertEqual(r["skills"], ["Python", "FastAPI", "SQL"])
        self.assertEqual(len(r["questions"]), 3)

    def test_resume_rejects_empty_input(self):
        r = self.client.post("/api/resume", data={"role": "Intern", "resume_text": ""})
        self.assertEqual(r.status_code, 400)

    def test_resume_rejects_non_pdf_file(self):
        r = self.client.post(
            "/api/resume",
            data={"role": "Intern"},
            files={"file": ("resume.txt", b"not a pdf at all, just text", "text/plain")},
        )
        self.assertEqual(r.status_code, 400)

    def test_health_lists_nine_products(self):
        r = self.client.get("/api/health").json()
        self.assertEqual(len(r["products"]), 9)
        for name in ("Sarvam Dictate", "Sarvam Prism", "Sarvam Document AI (Vision)", "Sarvam Token Factory (Embeddings)", "Sarvam Content Studio (Dubbing)"):
            self.assertIn(name, r["products"])

    def test_mock_answer_labels_dictate_and_prism(self):
        r = self.client.post("/api/answer", data={"question": "Tell me about your project"}).json()
        self.assertTrue(r["dictate_mock"])
        self.assertTrue(r["prism_mock"])
        self.assertTrue(r["token_factory_mock"])
        self.assertIn("[MOCK]", r["dictate_text"])
        self.assertIn("[MOCK]", r["token_factory"]["label"])

    def test_prism_real_parses_decision(self):
        import asyncio
        fake = {"answers": {"readiness": {"choice": "almost",
                "probabilities": {"ready": 0.2, "almost": 0.7, "needs_practice": 0.1}}}}
        with patch.object(app, "route", return_value=("vault-helper", "")), \
             patch.object(app, "run_helper", AsyncMock(return_value=__import__("json").dumps(fake))):
            out = asyncio.run(app.prism_real("Q?", "answer", 7))
        self.assertEqual(out["choice"], "almost")
        self.assertEqual(out["probability"], 0.7)

    def test_cosine_and_token_factory_parse(self):
        import asyncio, json as _json
        self.assertAlmostEqual(app.cosine([1, 0], [1, 0]), 1.0)
        self.assertAlmostEqual(app.cosine([1, 0], [0, 1]), 0.0)
        fake = {"data": [{"index": 0, "embedding": [1.0, 0.0]},
                         {"index": 1, "embedding": [0.6, 0.8]}]}
        with patch.object(app, "route", return_value=("vault-helper", "")), \
             patch.object(app, "run_helper", AsyncMock(return_value=_json.dumps(fake))):
            out = asyncio.run(app.token_factory_real("my answer", "corrected answer"))
        self.assertEqual(out["percent"], 60)

    def test_dub_mock_is_labelled_no_fake_url(self):
        r = self.client.post("/api/dub", data={"language_code": "te-IN"}).json()
        self.assertTrue(r["mock"])
        self.assertIsNone(r["audio_url"])
        self.assertIn("[MOCK]", r["note"])


if __name__ == "__main__":
    unittest.main()
