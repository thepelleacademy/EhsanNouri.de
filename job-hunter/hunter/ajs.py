"""Read-back from AI Job Search (Ehsan's local Claude Code workspace).

AI Job Search ranks postings against the full CV (/rank) and keeps the application tracker
(drafted / applied / interview / offer / rejected ...). Its tools/export_to_job_hunter.py writes
data/ajs_status.enc.json (encrypted with the dashboard login) and the daily PC task pushes it.
The workflow points AJS_STATUS_FILE at it; this module matches those entries to Job Hunter jobs so the
site can show "applied" / the /rank verdict and Telegram never alerts about a job already handled.
"""
from __future__ import annotations

import json
import os
from pathlib import Path

from . import secure
from .models import Job, norm

# statuses that mean "already handled - do not alert again"
HANDLED = {"drafted", "applied", "interview", "offer", "hired", "rejected", "no_response", "offer_declined",
           "withdrawn", "skipped", "expired"}


class Lookup:
    def __init__(self, entries: list[dict] | None = None):
        self.by_url: dict[str, dict] = {}
        self.by_pair: dict[tuple[str, str], dict] = {}
        for e in entries or []:
            if not isinstance(e, dict):
                continue
            info = {k: e.get(k) for k in ("status", "rank_score", "rank_verdict", "date") if e.get(k) not in (None, "")}
            if not info:
                continue
            url = str(e.get("url") or "").rstrip("/")
            if url:
                self.by_url[url] = info
            if e.get("title"):
                self.by_pair[(norm(str(e.get("company") or "")), norm(str(e["title"])))] = info

    def __len__(self) -> int:
        return max(len(self.by_url), len(self.by_pair))

    def get(self, job: Job) -> dict | None:
        return self.by_url.get(job.url.rstrip("/")) or self.by_pair.get((norm(job.company), norm(job.title)))

    def handled(self, job: Job) -> bool:
        info = self.get(job)
        return bool(info and info.get("status") in HANDLED)


def read_payload(path: Path, creds: tuple[str, str] | None, log=print) -> dict | None:
    """The decrypted AI Job Search file, or None (missing, no login, unreadable)."""
    if not path.is_file():
        return None
    try:
        payload = json.loads(path.read_text(encoding="utf-8"))
        if isinstance(payload, dict) and {"salt", "iv", "data"} <= payload.keys():
            if not creds:
                log(f"[ajs] {path} is encrypted but no login is set — ignoring")
                return None
            payload = secure.decrypt_json(payload, *creds)
        return payload if isinstance(payload, dict) else None
    except (ValueError, TypeError, secure.DecryptError) as error:
        log(f"[ajs] could not read {path}: {error}")
        return None


def load(path: str | Path | None = None, creds: tuple[str, str] | None = None, log=print) -> Lookup:
    raw = str(path or os.environ.get("AJS_STATUS_FILE", "")).strip()
    if not raw:
        return Lookup()
    payload = read_payload(Path(raw), creds, log)
    if payload is None:
        return Lookup()
    lookup = Lookup(payload.get("jobs", []))
    log(f"[ajs] {len(lookup)} AI Job Search entries loaded (exported {payload.get('exported_at', '?')})")
    return lookup
