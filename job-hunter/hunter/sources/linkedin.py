"""LinkedIn public job search (the guest "jobs-guest" pages anyone can open without logging in).

Runs ONLY on Ehsan's own PC, once a day, slowly and in small volume (profile.yaml -> linkedin), for his own
personal job search; LinkedIn's terms forbid automated access, so keep it small. It stops on the first
refusal (429/403/999) and never retries around a block. The GitHub run only reads the encrypted file the
PC commits (LINKEDIN_FILE). Same parsing as the linkedin-search CLI in AI Job Search."""
from __future__ import annotations

import html as htmllib
import os
import re
import time
from pathlib import Path

import httpx

from . import pcfile
from ..models import Job
from .base import Source

SEARCH_URL = "https://www.linkedin.com/jobs-guest/jobs/api/seeMoreJobPostings/search"
PER_PAGE = 10
DEFAULT_DELAY = 4.0
HEADERS = {"Accept": "text/html,application/xhtml+xml;q=0.9,*/*;q=0.8", "Accept-Language": "en-US,en;q=0.9,de;q=0.8"}


def _clean(fragment: str) -> str:
    text = re.sub(r"<[^>]+>", " ", fragment or "")
    return re.sub(r"\s+", " ", htmllib.unescape(text)).strip()


def parse_cards(page: str) -> list[Job]:
    jobs: list[Job] = []
    for chunk in page.split('data-entity-urn="urn:li:jobPosting:')[1:]:
        m = re.match(r"(\d+)", chunk)
        if not m:
            continue
        ref = m.group(1)
        title = re.search(r'class="base-search-card__title"[^>]*>([\s\S]*?)</h3>', chunk)
        title = _clean(title.group(1)) if title else ""
        if not title:
            continue
        company = re.search(r'class="base-search-card__subtitle"[^>]*>([\s\S]*?)</h4>', chunk)
        loc = re.search(r'class="job-search-card__location"[^>]*>([\s\S]*?)</span>', chunk)
        date = re.search(r'class="job-search-card__listdate[^"]*"[^>]*datetime="([^"]+)"', chunk)
        location = _clean(loc.group(1)) if loc else ""
        jobs.append(Job(source="linkedin", ref=ref, title=title, company=_clean(company.group(1)) if company else "",
                        location=location, url=f"https://www.linkedin.com/jobs/view/{ref}",
                        posted_at=(date.group(1)[:10] if date else ""),
                        country="Deutschland" if "germany" in location.lower() or "deutschland" in location.lower() else ""))
    return jobs


class LinkedinSource(Source):
    name = "linkedin"

    def fetch(self, client: httpx.Client, profile: dict, lookback_days: int, log=print) -> list[Job]:
        cfg = profile.get("linkedin") or {}
        if not cfg.get("enabled", False):
            return []
        file = os.environ.get("LINKEDIN_FILE", "").strip()
        if not file:
            return []   # never searched live from GitHub's servers
        return pcfile.load("linkedin", Path(file), log, float(cfg.get("max_age_hours", 36)))

    def fetch_live(self, client: httpx.Client, cfg: dict, lookback_days: int, log=print) -> list[Job]:
        queries = cfg.get("queries") or []
        locations = cfg.get("locations") or ["Germany"]
        max_pages = int(cfg.get("max_pages", 2))
        delay = float(cfg.get("delay_seconds", DEFAULT_DELAY))
        seconds = max(1, min(30, lookback_days)) * 86400
        seen: dict[str, Job] = {}
        requests = 0
        for where in locations:
            for query in queries:
                for page in range(max_pages):
                    params = {"keywords": query, "location": where, "f_TPR": f"r{seconds}", "start": page * PER_PAGE}
                    requests += 1
                    try:
                        r = client.get(SEARCH_URL, params=params, headers=HEADERS, timeout=30)
                    except httpx.HTTPError as error:
                        log(f"[linkedin] request failed: {error} — stopping ({len(seen)} jobs so far)")
                        return list(seen.values())
                    time.sleep(delay)
                    if r.status_code != 200:
                        log(f"[linkedin] HTTP {r.status_code} — LinkedIn refused, stopping ({len(seen)} jobs so far)")
                        return list(seen.values())
                    batch = parse_cards(r.text)
                    for job in batch:
                        seen.setdefault(job.ref, job)
                    if len(batch) < PER_PAGE:
                        break
        log(f"[linkedin] {len(seen)} unique jobs from {requests} result pages")
        return list(seen.values())
