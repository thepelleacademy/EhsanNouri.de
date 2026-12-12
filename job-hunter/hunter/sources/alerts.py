"""Postings from the job-alert emails of XING, Indeed, LinkedIn and StepStone.

Indeed and XING are not scraped. Ehsan subscribes to their job-alert emails; /job-alerts in AI Job Search
reads them from Gmail, and the daily PC task puts those postings in the encrypted AI Job Search file
(AJS_STATUS_FILE, key "alerts"). This source turns them into jobs (source = xing-alert, indeed-alert, ...)."""
from __future__ import annotations

import os
from pathlib import Path

import httpx

from .. import ajs
from ..models import Job
from .base import Source


class AlertsSource(Source):
    name = "email-alerts"

    def fetch(self, client: httpx.Client, profile: dict, lookback_days: int, log=print) -> list[Job]:
        file = os.environ.get("AJS_STATUS_FILE", "").strip()
        user, pwd = os.environ.get("JOB_USERNAME", ""), os.environ.get("JOB_PASSWORD", "")
        if not file or not (user and pwd):
            return []
        payload = ajs.read_payload(Path(file), (user, pwd), log)
        jobs = []
        for a in (payload or {}).get("alerts") or []:
            url, title = str(a.get("url") or ""), str(a.get("title") or "").strip()
            if not (url.startswith("https://") and title):
                continue
            jobs.append(Job(source=str(a.get("portal") or "email-alert")[:30], ref=url, title=title,
                            company=str(a.get("company") or ""), location=str(a.get("location") or ""),
                            url=url, posted_at=str(a.get("posted_date") or "")[:10]))
        log(f"[email-alerts] {len(jobs)} postings from job-alert emails")
        return jobs
