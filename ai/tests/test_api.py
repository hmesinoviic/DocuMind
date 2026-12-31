import unittest
from unittest.mock import patch
from fastapi.testclient import TestClient
from main import app

class ApiTests(unittest.TestCase):
    def setUp(self): self.client=TestClient(app)
    def test_ingest_embed_answer(self):
        r=self.client.post("/ingest",files={"file":("demo.txt",b"Employees receive 25 vacation days each year.","text/plain")})
        self.assertEqual(r.status_code,200)
        chunk=r.json()["chunks"][0]
        self.assertEqual(len(chunk["embedding"]),384)
        self.assertEqual(len(self.client.post("/embed",json={"text":"Vacation"}).json()["embedding"]),384)
        with patch.dict("os.environ", {"OPENAI_API_KEY":""}):
            r=self.client.post("/answer",json={"question":"How many vacation days?","sources":[{"document":"demo.txt","text":chunk["text"]}]})
        self.assertEqual(r.status_code,200)
        self.assertIn("25 vacation days",r.json()["answer"])
        self.assertEqual(r.json()["mode"],"extractive")
    def test_unsupported_upload(self):
        self.assertEqual(self.client.post("/ingest",files={"file":("demo.exe",b"binary")}).status_code,422)

if __name__ == "__main__": unittest.main()
