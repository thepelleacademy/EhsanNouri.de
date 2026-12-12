import json

from hunter.sources.stepstone import parse_page, search_url, slug


def page(items, page_count=2):
    state = {"searchResults": {"items": items, "unifiedPagination": {"page": 1, "pageCount": page_count}}}
    return ('<html><script>window.__PRELOADED_STATE__ = window.__PRELOADED_STATE__ || {};\n'
            'window.__PRELOADED_STATE__["app-unifiedResultlist"] = ' + json.dumps(state) + ';\n</script></html>')


def test_parse_page_reads_embedded_results():
    html = page([{"id": 14843167, "title": "Konstrukteur (m/w/d)", "companyName": "Kleine GmbH",
                  "location": "Straubing", "url": "https://www.stepstone.de/stellenangebote--x--14843167-inline.html?rltr=1",
                  "textSnippet": "CATIA und SolidWorks", "jobBenefitsHtml": "<ul><li>Gleitzeit</li></ul>",
                  "datePosted": "2026-12-03T19:11:02.847Z", "workFromHome": None},
                 {"id": 2, "title": "", "url": "/x"}])
    jobs, pages = parse_page(html)
    assert pages == 2 and len(jobs) == 1
    j = jobs[0]
    assert (j.source, j.ref, j.company, j.location, j.posted_at) == ("stepstone", "14843167", "Kleine GmbH", "Straubing", "2026-12-03")
    assert j.url.endswith("14843167-inline.html") and "CATIA" in j.description and "Gleitzeit" in j.description


def test_parse_page_without_data_reports_zero_pages():
    assert parse_page("<html>Access denied</html>") == ([], 0)


def test_search_url():
    assert slug("München") == "muenchen" and slug("R&D Engineer") == "r-d-engineer"
    assert search_url("Konstrukteur", "München", 30, 7, 2) == "https://www.stepstone.de/jobs/konstrukteur/in-muenchen?radius=30&ag=age_7&page=2"
    assert search_url("Konstrukteur", "", 0, 3, 1) == "https://www.stepstone.de/jobs/konstrukteur?ag=age_7&page=1"


def test_server_file_round_trip(tmp_path, monkeypatch):
    from hunter.models import Job
    from hunter.sources.stepstone import StepstoneSource
    job = Job(source="stepstone", ref="1", title="Konstrukteur", company="A", location="Passau", url="https://x")
    f = tmp_path / "stepstone.json"
    f.write_text(json.dumps({"fetched_at": "t", "jobs": [job.to_dict()]}))
    monkeypatch.setenv("STEPSTONE_FILE", str(f))
    jobs = StepstoneSource().fetch(None, {"stepstone": {}}, 7, log=lambda *_: None)
    assert [j.title for j in jobs] == ["Konstrukteur"]
    monkeypatch.setenv("STEPSTONE_FILE", str(tmp_path / "missing.json"))
    assert StepstoneSource().fetch(None, {"stepstone": {}}, 7, log=lambda *_: None) == []


def test_research_positions_get_flag_and_bonus():
    import yaml
    from hunter.config import PROFILE_PATH
    from hunter.models import Job
    from hunter.prefilter import Rules
    rules = Rules(yaml.safe_load(PROFILE_PATH.read_text(encoding="utf-8")))
    assert rules.title_relevant("Wissenschaftliche/r Mitarbeiter/in (m/w/d)")
    hit = rules.evaluate(Job("s", "1", "Wissenschaftliche/r Mitarbeiter/in (m/w/d)", "Technische Hochschule Deggendorf",
                             "Deggendorf", "https://x", description="Prototypenbau, CAD, Sensorik und Messtechnik"))
    assert "research" in hit.flags and not hit.reject
    off_topic = rules.evaluate(Job("s", "2", "Wissenschaftlicher Mitarbeiter Germanistik", "Uni", "Passau", "https://x",
                                   description="Literatur"))
    assert off_topic.reject


def test_pc_file_encrypted_and_freshness(tmp_path, monkeypatch):
    from datetime import datetime, timedelta, timezone
    from hunter import secure
    from hunter.models import Job
    from hunter.sources.stepstone import StepstoneSource
    job = Job(source="stepstone", ref="9", title="Versuchsingenieur", company="B", location="Deggendorf", url="https://x")
    now = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    f = tmp_path / "stepstone.enc.json"
    f.write_text(json.dumps(secure.encrypt_json({"fetched_at": now, "jobs": [job.to_dict()]}, "u", "a-long-password!")))
    monkeypatch.setenv("STEPSTONE_FILE", str(f))
    quiet = dict(log=lambda *_: None)
    monkeypatch.delenv("JOB_USERNAME", raising=False)
    assert StepstoneSource().fetch(None, {"stepstone": {}}, 7, **quiet) == []          # no login → skipped
    monkeypatch.setenv("JOB_USERNAME", "u")
    monkeypatch.setenv("JOB_PASSWORD", "a-long-password!")
    assert [j.title for j in StepstoneSource().fetch(None, {"stepstone": {}}, 7, **quiet)] == ["Versuchsingenieur"]
    old = (datetime.now(timezone.utc) - timedelta(hours=50)).strftime("%Y-%m-%dT%H:%M:%SZ")
    f.write_text(json.dumps(secure.encrypt_json({"fetched_at": old, "jobs": [job.to_dict()]}, "u", "a-long-password!")))
    assert StepstoneSource().fetch(None, {"stepstone": {"max_age_hours": 36}}, 7, **quiet) == []   # stale → skipped
