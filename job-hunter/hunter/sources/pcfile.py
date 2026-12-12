"""Result files that Ehsan's PC commits once a day (StepStone, LinkedIn): sites that refuse GitHub's
servers. The file is AES-GCM encrypted with the dashboard login, so it is safe in the public repo."""
from __future__ import annotations

import json
import os
from datetime import datetime, timezone
from pathlib import Path

from .. import secure
from ..models import Job


def creds() -> tuple[str, str] | None:
    user, pwd = os.environ.get("JOB_USERNAME", ""), os.environ.get("JOB_PASSWORD", "")
    return (user, pwd) if user and pwd else None


def load(name: str, path: Path, log=print, max_age_hours: float = 36) -> list[Job]:
    if not path.exists():
        log(f"[{name}] {path} not found (PC run missing?) — skipping {name} today")
        return []
    try:
        payload = json.loads(path.read_text(encoding="utf-8"))
        if isinstance(payload, dict) and {"salt", "iv", "data"} <= payload.keys():
            login = creds()
            if not login:
                log(f"[{name}] {path} is encrypted but JOB_USERNAME/JOB_PASSWORD are not set — skipping")
                return []
            payload = secure.decrypt_json(payload, *login)
        jobs = [Job.from_dict(d) for d in payload.get("jobs", [])]
    except (ValueError, TypeError, secure.DecryptError) as error:
        log(f"[{name}] could not read {path}: {error}")
        return []
    fetched = str(payload.get("fetched_at", ""))
    try:
        age_h = (datetime.now(timezone.utc) - datetime.strptime(fetched, "%Y-%m-%dT%H:%M:%SZ")
                 .replace(tzinfo=timezone.utc)).total_seconds() / 3600
    except ValueError:
        age_h = None
    if age_h is not None and age_h > max_age_hours:
        log(f"[{name}] {path} is {age_h:.0f} h old (fetched {fetched}) — PC run missing, skipping")
        return []
    log(f"[{name}] {len(jobs)} jobs from the PC file (fetched {fetched or '?'})")
    return jobs


def write(path: str, jobs: list[Job], log=print) -> int:
    """Encrypt and write a PC result file. Returns a process exit code."""
    payload = {"fetched_at": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
               "jobs": [j.to_dict() for j in jobs]}
    login = creds()
    if login:
        payload = secure.encrypt_json(payload, *login)   # safe to commit to the public repo
    elif path.endswith(".enc.json"):
        log("JOB_USERNAME / JOB_PASSWORD are not set — refusing to write plaintext to an .enc.json file")
        return 3
    out = Path(path)
    out.parent.mkdir(parents=True, exist_ok=True)
    tmp = out.with_suffix(".tmp")
    tmp.write_text(json.dumps(payload, ensure_ascii=False), encoding="utf-8")
    tmp.replace(out)
    log(f"wrote {len(jobs)} jobs to {out}")
    return 0 if jobs else 1
