from __future__ import annotations

import json
import os
from dataclasses import dataclass
from pathlib import Path

import yaml

ROOT = Path(__file__).resolve().parent.parent
PROFILE_PATH = ROOT / "profile.yaml"
COMPANIES_PATH = ROOT / "companies.yaml"
STATE_PATH = ROOT / "data" / "state.json"
SITE_DATA_PATH = ROOT / "site" / "data" / "jobs.json"
SEARCH_PATH = ROOT / "data" / "search.json"   # keywords saved from the dashboard (data/search.json)


@dataclass
class Env:
    gemini_api_key: str
    gemini_model: str
    telegram_token: str
    telegram_chat_id: str
    adzuna_app_id: str
    adzuna_app_key: str
    job_username: str = ""
    job_password: str = ""

    @property
    def creds(self) -> tuple[str, str] | None:
        return (self.job_username, self.job_password) if self.job_username and self.job_password else None

    @classmethod
    def from_environ(cls, default_model: str) -> "Env":
        g = lambda k: os.environ.get(k, "").strip()  # noqa: E731
        return cls(
            gemini_api_key=g("GEMINI_API_KEY"),
            gemini_model=g("GEMINI_MODEL") or default_model,
            telegram_token=g("TELEGRAM_BOT_TOKEN"),
            telegram_chat_id=g("TELEGRAM_CHAT_ID"),
            adzuna_app_id=g("ADZUNA_APP_ID"),
            adzuna_app_key=g("ADZUNA_APP_KEY"),
            job_username=g("JOB_USERNAME"),
            job_password=os.environ.get("JOB_PASSWORD", ""),
        )


def load_yaml(path: Path) -> dict:
    with open(path, encoding="utf-8") as f:
        return yaml.safe_load(f) or {}


def load_profile(path: Path = PROFILE_PATH, search_path: Path | None = None) -> dict:
    """profile.yaml plus the keywords saved from the dashboard (data/search.json), so every source,
    the title filter and the PC search use them too."""
    profile = load_yaml(path)
    saved = load_saved_search(search_path or SEARCH_PATH)
    profile["saved_search"] = saved
    extra = saved.get("queries") or []
    if extra:
        q = profile.setdefault("queries", {})
        q["de"] = list(dict.fromkeys((q.get("de") or []) + extra))
        for section in ("stepstone", "linkedin"):
            if isinstance(profile.get(section), dict):
                profile[section]["queries"] = list(dict.fromkeys((profile[section].get("queries") or []) + extra))
        words = [w.lower() for s in extra for w in s.split() if len(w) >= 4]
        profile["title_keywords"] = list(dict.fromkeys((profile.get("title_keywords") or []) + words))
    if saved.get("exclude"):
        profile["exclude_title_patterns"] = list(dict.fromkeys(
            (profile.get("exclude_title_patterns") or []) + [re_escape(w.lower()) for w in saved["exclude"]]))
    return profile


def re_escape(word: str) -> str:
    import re
    return re.escape(word)


def load_saved_search(path: Path = SEARCH_PATH) -> dict:
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return {}
    if not isinstance(data, dict):
        return {}
    clean = lambda v: [str(x).strip()[:80] for x in (v or []) if str(x).strip()][:40]  # noqa: E731
    return {"queries": clean(data.get("queries")), "exclude": clean(data.get("exclude")),
            "updated_at": str(data.get("updated_at", ""))[:25]}


def save_search(queries: list[str], exclude: list[str], path: Path = SEARCH_PATH) -> dict:
    from datetime import datetime, timezone
    data = {"queries": queries[:40], "exclude": exclude[:40],
            "updated_at": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")}
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(data, ensure_ascii=False, indent=1), encoding="utf-8")
    return data


def load_companies(path: Path = COMPANIES_PATH) -> list[dict]:
    if not path.exists():
        return []
    return load_yaml(path).get("companies") or []
