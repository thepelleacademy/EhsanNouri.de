import json

from hunter import ajs, secure
from hunter.models import Job


def _job(**kw):
    base = dict(source="arbeitsagentur", ref="1", title="Konstrukteur (m/w/d)", company="MDS Germany GmbH",
                location="Regensburg", url="https://example.org/job/1")
    base.update(kw)
    return Job(**base)


def test_lookup_matches_by_url_or_company_title():
    lk = ajs.Lookup([{"url": "https://example.org/job/1/", "title": "x", "company": "y", "status": "applied"},
                     {"url": "", "title": "Versuchsingenieur", "company": "B GmbH", "rank_score": 61,
                      "rank_verdict": "Good Fit", "status": "ranked"}])
    assert lk.get(_job())["status"] == "applied" and lk.handled(_job())
    other = _job(url="https://other/2", title="Versuchsingenieur (m/w/d)", company="B GmbH")
    assert lk.get(other)["rank_score"] == 61 and not lk.handled(other)   # ranked ≠ handled
    assert lk.get(_job(url="https://none", title="Nothing")) is None


def test_load_encrypted_file(tmp_path):
    f = tmp_path / "ajs_status.enc.json"
    payload = {"exported_at": "t", "jobs": [{"url": "https://example.org/job/1", "title": "t", "status": "interview"}]}
    f.write_text(json.dumps(secure.encrypt_json(payload, "u", "a-long-password!")))
    quiet = dict(log=lambda *_: None)
    assert len(ajs.load(f, None, **quiet)) == 0                                # no login → ignored
    assert ajs.load(f, ("u", "a-long-password!"), **quiet).handled(_job())
    assert len(ajs.load(tmp_path / "missing.json", ("u", "p"), **quiet)) == 0


def test_export_site_carries_ajs(tmp_path):
    from hunter.store import State, export_site
    st = State(tmp_path / "state.json")
    j = _job(); j.final_score = 70; j.first_seen = "2026-12-12"
    st.jobs[j.id] = j
    lk = ajs.Lookup([{"url": j.url, "title": j.title, "status": "applied", "rank_score": 66}])
    export_site(st, tmp_path / "jobs.json", 25, ajs=lk)
    row = json.loads((tmp_path / "jobs.json").read_text(encoding="utf-8"))["jobs"][0]
    assert row["ajs"] == {"status": "applied", "rank_score": 66}
