import json

from fastapi import HTTPException
from fastapi.testclient import TestClient

import main
from services.writing_service import clean_letter, clean_suggestions, strip_misplaced_claims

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


def test_tools_are_not_credited_to_a_job_that_never_names_them():
    jobs = [("Amazon", "Designed backend services. Improved CI/CD pipelines.")]
    letter = (
        "I build Python services.\n\nAt Amazon, I designed backend services. This work sharpened my Python skills. "
        "I led CI/CD work there.\n\nIn my projects I used Python."
    )
    cleaned, dropped = strip_misplaced_claims(letter, jobs, ["Python"])
    assert dropped == ["This work sharpened my Python skills."]
    assert cleaned == (
        "I build Python services.\n\nAt Amazon, I designed backend services. I led CI/CD work there."
        "\n\nIn my projects I used Python."
    )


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


def test_fact_check_trims_the_draft_and_never_loses_it(monkeypatch):
    draft = "I led a team of 4 engineers, doubling our impact across the company."
    trimmed = "I led a team of 4 engineers at my last job."
    body = {"resume_text": LINES[1], "job_description": "A backend role"}

    def post(second_reply):
        replies = iter([json.dumps({"letter": draft}), second_reply])

        class FakeClient:
            async def chat_completion(self, *args, **kwargs):
                reply = next(replies)
                if isinstance(reply, Exception):
                    raise reply
                return reply

        monkeypatch.setattr(main, "resolve_llm_client", lambda request, plan: FakeClient())
        data = TestClient(main.app).post("/api/cover-letter", json=body).json()
        return data["letter"], data["fact_checked"]

    assert post(json.dumps({"letter": trimmed})) == (trimmed, True)
    assert post(HTTPException(status_code=429, detail="busy")) == (draft, False)
    assert post(json.dumps({"letter": "Hi."})) == (draft, False)
    short_draft, draft = draft, "I led a team of 4 engineers. " * 40
    mostly_cut = "I led a team of 4 engineers. " * 10
    assert post(json.dumps({"letter": mostly_cut})) == (mostly_cut.strip(), True)
    draft = short_draft
    assert post(json.dumps({"letter": "I led a team of 40 engineers at my last job."})) == (draft, False)
