import json

from hunter import config, secure
from hunter.pipeline import search_meta
from hunter.sources import alerts, linkedin, pcfile

CARD = '''<li><div data-entity-urn="urn:li:jobPosting:4412345678">
<h3 class="base-search-card__title">  Mechanical Design Engineer (m/w/d) </h3>
<h4 class="base-search-card__subtitle"><a href="x">Acme &amp; Co GmbH</a></h4>
<span class="job-search-card__location">Munich, Bavaria, Germany</span>
<time class="job-search-card__listdate" datetime="2026-12-10">2 days ago</time></div></li>'''


def test_linkedin_parse_cards():
    [job] = linkedin.parse_cards(CARD)
    assert (job.title, job.company, job.location, job.posted_at) == (
        "Mechanical Design Engineer (m/w/d)", "Acme & Co GmbH", "Munich, Bavaria, Germany", "2026-12-10")
    assert job.url == "https://www.linkedin.com/jobs/view/4412345678" and job.source == "linkedin"


def test_pc_file_roundtrip(tmp_path, monkeypatch):
    monkeypatch.setenv("JOB_USERNAME", "u")
    monkeypatch.setenv("JOB_PASSWORD", "a-long-password!")
    out = tmp_path / "linkedin.enc.json"
    assert pcfile.write(str(out), linkedin.parse_cards(CARD), log=lambda *_: None) == 0
    assert "Mechanical" not in out.read_text()                       # encrypted
    assert pcfile.load("linkedin", out, log=lambda *_: None)[0].ref == "4412345678"


def test_alerts_source(tmp_path, monkeypatch):
    monkeypatch.setenv("JOB_USERNAME", "u")
    monkeypatch.setenv("JOB_PASSWORD", "a-long-password!")
    f = tmp_path / "ajs.enc.json"
    payload = {"jobs": [], "alerts": [
        {"portal": "xing-alert", "title": "Konstrukteur (m/w/d)", "company": "B GmbH", "location": "Passau",
         "url": "https://www.xing.com/jobs/passau-konstrukteur-1", "posted_date": "2026-12-11"},
        {"portal": "indeed-alert", "title": "no link", "url": "javascript:alert(1)"}]}
    f.write_text(json.dumps(secure.encrypt_json(payload, "u", "a-long-password!")))
    monkeypatch.setenv("AJS_STATUS_FILE", str(f))
    jobs = alerts.AlertsSource().fetch(None, {}, 7, log=lambda *_: None)
    assert [(j.source, j.location) for j in jobs] == [("xing-alert", "Passau")]


def test_saved_search_merges_into_profile(tmp_path):
    search = tmp_path / "search.json"
    config.save_search(["Qualitätsingenieur Medizintechnik"], ["Vertrieb"], path=search)
    profile = config.load_profile(search_path=search)
    assert "Qualitätsingenieur Medizintechnik" in profile["queries"]["de"]
    assert "qualitätsingenieur" in profile["title_keywords"]
    assert "Qualitätsingenieur Medizintechnik" in profile["linkedin"]["queries"]
    assert "vertrieb" in profile["exclude_title_patterns"]
    meta = search_meta(profile, {"linkedin": 3}, 1, [], "2026-12-12")
    assert meta["saved"]["queries"] == ["Qualitätsingenieur Medizintechnik"] and meta["sources"] == {"linkedin": 3}
