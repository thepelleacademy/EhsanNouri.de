"""StepStone.de — no public API. Successor of Ehsan's desktop scraper (Job engine search Rev03/Rev04).

The search result page is server-rendered and carries its data as JSON
(window.__PRELOADED_STATE__["app-unifiedResultlist"]), so no browser/Selenium is needed: one plain GET per
result page gives title, company, city, date and a text snippet. Kept deliberately small and slow
(few keywords, few pages, a pause between requests, once a day) and it stops on the first refusal.
Settings: profile.yaml → stepstone.

StepStone answers neither GitHub's servers nor the Hetzner server, so the live search runs once a day on
Ehsan's own PC (`python -m hunter stepstone --out data/stepstone.enc.json`, Windows Task Scheduler, see
deploy/windows/). The PC commits that file encrypted (same login as the dashboard) and the GitHub workflow
sets STEPSTONE_FILE to it; this source then just reads it. A file older than `stepstone.max_age_hours`
is ignored, so a PC that was off for days never re-feeds stale results."""
from __future__ import annotations

import json
import os
import re
import time
from datetime import datetime, timezone
from pathlib import Path

import httpx

from .. import secure
from ..models import Job
from ..textutils import strip_html
from .base import Source

BASE = "https://www.stepstone.de"
STATE_MARKER = 'window.__PRELOADED_STATE__["app-unifiedResultlist"]'
PER_PAGE = 25
DEFAULT_DELAY = 3.0
UMLAUTS = str.maketrans({"ä": "ae", "ö": "oe", "ü": "ue", "ß": "ss"})


def slug(text: str) -> str:
    text = text.strip().lower().translate(UMLAUTS)
    return re.sub(r"[^a-z0-9]+", "-", text).strip("-")


def age_param(lookback_days: int) -> str:
    return "age_1" if lookback_days <= 1 else "age_7" if lookback_days <= 7 else "age_30"


def search_url(keyword: str, city: str, radius: int, lookback_days: int, page: int) -> str:
    path = f"/jobs/{slug(keyword)}" + (f"/in-{slug(city)}" if city else "")
    params = [f"ag={age_param(lookback_days)}", f"page={page}"]
    if city:
        params.insert(0, f"radius={radius}")
    return BASE + path + "?" + "&".join(params)


def extract_state(html: str) -> dict | None:
    i = html.find(STATE_MARKER)
    if i < 0:
        return None
    j = html.find("=", i + len(STATE_MARKER))
    try:
        state, _ = json.JSONDecoder().raw_decode(html[j + 1:].lstrip())
    except ValueError:
        return None
    return state if isinstance(state, dict) else None


def parse_page(html: str) -> tuple[list[Job], int]:
    """→ (jobs, pageCount). pageCount 0 means the page had no result data (blocked or layout change)."""
    state = extract_state(html)
    if not state:
        return [], 0
    results = state.get("searchResults") or {}
    jobs: list[Job] = []
    for item in results.get("items") or []:
        ref, title, url = item.get("id"), (item.get("title") or "").strip(), item.get("url") or ""
        if not (ref and title and url):
            continue
        url = (BASE + url if url.startswith("/") else url).split("?")[0]
        text = "\n".join(filter(None, [item.get("textSnippet") or "", strip_html(item.get("jobBenefitsHtml") or "")]))
        jobs.append(Job(
            source="stepstone", ref=str(ref), title=title, company=item.get("companyName") or "",
            location=item.get("location") or "", url=url, description=text[:6000],
            posted_at=(item.get("datePosted") or "")[:10], remote=bool(item.get("workFromHome")),
        ))
    pages = int(((results.get("unifiedPagination") or {}).get("pageCount")) or 1)
    return jobs, pages


class StepstoneSource(Source):
    name = "stepstone"

    def fetch(self, client: httpx.Client, profile: dict, lookback_days: int, log=print) -> list[Job]:
        cfg = profile.get("stepstone") or {}
        if not cfg.get("enabled", True):
            return []
        file = os.environ.get("STEPSTONE_FILE", "").strip()
        if file:
            return self.load_file(Path(file), log, max_age_hours=float(cfg.get("max_age_hours", 36)))
        return self.fetch_live(client, cfg, lookback_days, log)

    @staticmethod
    def load_file(path: Path, log=print, max_age_hours: float = 36) -> list[Job]:
        if not path.exists():
            log(f"[stepstone] {path} not found (PC run missing?) — skipping StepStone today")
            return []
        try:
            payload = json.loads(path.read_text(encoding="utf-8"))
            if isinstance(payload, dict) and {"salt", "iv", "data"} <= payload.keys():
                user, pwd = os.environ.get("JOB_USERNAME", ""), os.environ.get("JOB_PASSWORD", "")
                if not (user and pwd):
                    log(f"[stepstone] {path} is encrypted but JOB_USERNAME/JOB_PASSWORD are not set — skipping")
                    return []
                payload = secure.decrypt_json(payload, user, pwd)
            jobs = [Job.from_dict(d) for d in payload.get("jobs", [])]
        except (ValueError, TypeError, secure.DecryptError) as error:
            log(f"[stepstone] could not read {path}: {error}")
            return []
        fetched = str(payload.get("fetched_at", ""))
        try:
            age_h = (datetime.now(timezone.utc) - datetime.strptime(fetched, "%Y-%m-%dT%H:%M:%SZ")
                     .replace(tzinfo=timezone.utc)).total_seconds() / 3600
        except ValueError:
            age_h = None
        if age_h is not None and age_h > max_age_hours:
            log(f"[stepstone] {path} is {age_h:.0f} h old (fetched {fetched}) — PC run missing, skipping")
            return []
        log(f"[stepstone] {len(jobs)} jobs from the PC file (fetched {fetched or '?'})")
        return jobs

    def fetch_live(self, client: httpx.Client, cfg: dict, lookback_days: int, log=print) -> list[Job]:
        queries = cfg.get("queries") or []
        locations = cfg.get("locations") or [{"city": "", "radius_km": 0}]
        max_pages = int(cfg.get("max_pages", 3))
        delay = float(cfg.get("delay_seconds", DEFAULT_DELAY))
        seen: dict[str, Job] = {}
        requests = 0
        for loc in locations:
            city, radius = str(loc.get("city", "")).strip(), int(loc.get("radius_km", 30))
            for query in queries:
                for page in range(1, max_pages + 1):
                    url = search_url(query, city, radius, lookback_days, page)
                    requests += 1
                    try:
                        r = client.get(url, timeout=30, headers={"Accept-Language": "de-DE,de;q=0.9,en;q=0.8"})
                    except httpx.HTTPError as error:
                        # A timeout here means StepStone silently drops requests from this machine: stop.
                        log(f"[stepstone] {url} failed: {error} — stopping ({len(seen)} jobs so far)")
                        return list(seen.values())
                    time.sleep(delay)
                    if r.status_code != 200:
                        # 403/429 = StepStone refuses automated requests from here: respect it, stop the source.
                        log(f"[stepstone] HTTP {r.status_code} — StepStone refused the request, stopping "
                            f"({len(seen)} jobs so far)")
                        return list(seen.values())
                    jobs, pages = parse_page(r.text)
                    if pages == 0:
                        log(f"[stepstone] no result data on {url} (blocked page or new layout) — stopping")
                        return list(seen.values())
                    for job in jobs:
                        seen.setdefault(job.ref, job)
                    if page >= pages or len(jobs) < PER_PAGE:
                        break
        log(f"[stepstone] {len(seen)} unique jobs from {requests} result pages")
        return list(seen.values())
