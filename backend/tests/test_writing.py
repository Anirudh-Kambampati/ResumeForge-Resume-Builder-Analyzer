import json

from fastapi.testclient import TestClient

import main
from services.writing_service import clean_letter, clean_suggestions

LINES = ["Built REST APIs in Python", "Led a team of 4 engineers"]


def test_suggestions_drop_invented_claims_and_unknown_lines():
    parsed = {"suggestions": [
        {"original": "- Built REST APIs in Python.", "options": ["Built Python REST APIs", "Built APIs serving 900 users", "Built React APIs", 5]},
        {"original": "Not a line in the resume", "options": ["x"]},
        {"options": ["y"]},
        {"original": LINES[1], "options": ["Led a team of 40 engineers"]},
    ]}
    assert clean_suggestions(parsed, LINES) == [
        {"index": 0, "reason": "", "options": ["Built Python REST APIs"]}
    ]
    assert clean_suggestions({"suggestions": "nonsense"}, LINES) == []


def test_letter_numbers_must_come_from_resume_or_job():
    assert clean_letter({"letter": "I led 4 people for your 2 teams."}, LINES[1], "We have 2 teams")
    assert clean_letter({"letter": "I grew revenue 300%."}, LINES[1], "We have 2 teams") == ""


def test_endpoints(monkeypatch):
    replies = iter([
        {"suggestions": [{"original": LINES[0], "reason": "tighter", "options": ["Built Python REST APIs"]}]},
        {"letter": "Raised sales 500%."},
        {"letter": "Raised sales 500%."},
    ])

    class FakeClient:
        async def chat_completion(self, *args, **kwargs):
            return json.dumps(next(replies))

    monkeypatch.setattr(main, "resolve_llm_client", lambda request, plan: FakeClient())
    client = TestClient(main.app)
    ok = client.post("/api/optimize", json={"lines": LINES})
    assert ok.status_code == 200 and ok.json()["suggestions"][0]["options"] == ["Built Python REST APIs"]
    bad = client.post("/api/cover-letter", json={"resume_text": LINES[0], "job_description": "A backend role"})
    assert bad.status_code == 502
