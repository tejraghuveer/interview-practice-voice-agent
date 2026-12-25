import io
import json
import unittest
import wave
from unittest.mock import patch

from fastapi.testclient import TestClient
import app


def wav(seconds):
    buf = io.BytesIO()
    with wave.open(buf, "wb") as w:
        w.setparams((1, 2, 16000, 0, "NONE", "NONE"))
        w.writeframes(bytes(32000 * seconds))
    return buf.getvalue()


def output(raw):
    return {"choices": [{"message": {"content": raw}}]}


class Tests(unittest.TestCase):
    def setUp(self):
        self.client = TestClient(app.app)
        key = patch.object(app, "KEY", "test")
        self.addCleanup(key.stop)
        key.start()
        service = patch.object(app, "sarvam")
        self.addCleanup(service.stop)
        self.api = service.start()

    def send(self, content):
        return self.client.post("/api/answer", data={"question": "What did you build?"},
                                files={"file": ("clip.wav", content)})

    def test_demo(self):
        with patch.object(app, "KEY", ""):
            self.assertTrue(self.client.get("/api/health").json()["mock"])
            self.assertEqual(self.send(wav(1)).status_code, 409)
            self.api.assert_not_called()

    def test_privacy(self):
        self.assertEqual(self.client.get("/api/health").json(), {"mock": False, "max_seconds": 30})
        self.assertEqual(self.client.get("/.env").status_code, 404)

    def test_tts(self):
        self.api.return_value = {"audios": ["test-data"]}
        self.assertEqual(self.client.post("/api/question", json={"text": "Hello"}).json()["audio"], "test-data")

    def test_length(self):
        for content in [wav(31), wav(0), b"invalid", wav(4)[:-100]]:
            self.assertEqual(self.send(content).status_code, 422)
        self.api.assert_not_called()

    def test_blank(self):
        self.api.return_value = {"transcript": " "}
        self.assertEqual(self.send(wav(1)).status_code, 422)
        self.assertEqual(self.api.await_count, 1)

    def test_score(self):
        payload = dict(correctness=3, relevance=2, completeness=1, structure=1,
                       score=10, clarity="Good", missing_points=[], filler_words=["um", "like"],
                       corrected_answer="I built an app.", next_question="How?")
        self.api.side_effect = [{"transcript": "Um nenu app build chesanu"},
                                output("broken"), output("```json\n"+json.dumps(payload)+"\n```")]
        result = self.send(wav(30)).json()
        self.assertEqual(result["score"], 7)
        self.assertEqual(result["filler_words"], ["um"])
        self.assertEqual(self.api.await_args_list[0].kwargs["data"]["mode"], "codemix")

    def test_invalid(self):
        self.api.side_effect = [{"transcript": "hello"}, output("{}"), output("{}")]
        self.assertEqual(self.send(wav(1)).status_code, 502)
