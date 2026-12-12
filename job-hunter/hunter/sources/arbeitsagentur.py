"""Official Bundesagentur für Arbeit Jobsuche API (the same public API the Pelle platform uses).
Docs: https://jobsuche.api.bund.dev/  — public key 'jobboerse-jobsuche' (documented, not a secret).

The list endpoint returns no description, so the pipeline fetches details only for title-relevant hits.
The parser accepts both response shapes seen across API versions (v4 `stellenangebote`, v6 `ergebnisliste`)."""
from __future__ import annotations

import base64
import os
from datetime import date

import httpx

from ..models import Job
from ..textutils import strip_html
from .base import Source, get_json

API_KEY = "jobboerse-jobsuche"
ENDPOINTS = [
    "https://rest.arbeitsagentur.de/jobboerse/jobsuche-service/pc/v6/jobs",   # v4 answers 403 since 12/2026
    "https://rest.arbeitsagentur.de/jobboerse/jobsuche-service/pc/v4/jobs",
]
DETAIL_URL = "https://rest.arbeitsagentur.de/jobboerse/jobsuche-service/pc/v4/jobdetails/{b64}"
JOB_PAGE = "https://www.arbeitsagentur.de/jobsuche/jobdetail/{ref}"
PAGE_SIZE = 100
MAX_PAGES = 5   # up to 500 hits per query
LOCAL_MAX_PAGES = 2   # per query and city in search_locations
ANGEBOTSART_JOB = 1  # 1 = Arbeit (not Ausbildung/Praktikum)
MAX_CONSECUTIVE_FAILURES = 3


def parse_results(data: dict) -> list[Job]:
    items = data.get("stellenangebote") or data.get("ergebnisliste") or []
    jobs: list[Job] = []
    for item in items:
        ref = item.get("refnr") or item.get("referenznummer") or ""
        title = (item.get("titel") or item.get("stellenangebotsTitel") or item.get("beruf")
                 or item.get("hauptberuf") or "").strip("* ").strip()
        if not (ref and title):
            continue
        company = item.get("arbeitgeber") or item.get("firma") or ""
        city = region = country = ""
        ort = item.get("arbeitsort")
        if isinstance(ort, dict):
            city, region, country = ort.get("ort", "") or ort.get("region", ""), ort.get("region", ""), ort.get("land", "")
        if not city:
            locs = item.get("stellenlokationen") or []
            if locs:
                adr = (locs[0] or {}).get("adresse") or {}
                city, region, country = adr.get("ort", ""), adr.get("region", ""), adr.get("land", "")
        posted = (item.get("aktuelleVeroeffentlichungsdatum") or item.get("veroeffentlichungsdatum") or "")[:10]
        jobs.append(Job(
            source="arbeitsagentur", ref=ref, title=title, company=company, location=city,
            url=JOB_PAGE.format(ref=ref), posted_at=posted,
            employment_type=str(item.get("stellenangebotsart", "") or ""),
            region=region if region and region.lower() not in ("deutschland", "germany") else "", country=country,
        ))
    return jobs


def _split(value: str) -> list[str]:
    return [p.strip() for p in (value or "").replace("\n", ",").split(",") if p.strip()][:20]


def custom_search() -> tuple[list[str], list[str], int] | None:
    """(queries, cities, radius) when a custom search was started from the dashboard, else None."""
    queries = _split(os.environ.get("CUSTOM_QUERIES", ""))
    if not queries:
        return None
    try:
        radius = max(0, min(200, int(os.environ.get("CUSTOM_RADIUS") or 50)))
    except ValueError:
        radius = 50
    return queries, _split(os.environ.get("CUSTOM_CITIES", "")), radius


class ArbeitsagenturSource(Source):
    name = "arbeitsagentur"

    def __init__(self):
        self._endpoint_ok: str | None = None

    def _search(self, client, params, log):
        endpoints = [self._endpoint_ok] if self._endpoint_ok else ENDPOINTS
        for url in endpoints:
            data = get_json(client, url, params=params, headers={"X-API-Key": API_KEY}, log=log)
            if data and ("stellenangebote" in data or "ergebnisliste" in data):
                self._endpoint_ok = url
                return data
        return None

    def fetch(self, client: httpx.Client, profile: dict, lookback_days: int, log=print) -> list[Job]:
        custom = custom_search()
        if custom:
            return self.fetch_custom(client, *custom, lookback_days, log)
        queries = list(dict.fromkeys(profile["queries"]["de"] + profile["queries"].get("arbeitsagentur", [])
                                    + profile["queries"]["en"]))
        seen: dict[str, Job] = {}
        failures = 0
        for query in queries:
            if failures >= MAX_CONSECUTIVE_FAILURES:
                log(f"[arbeitsagentur] {failures} queries failed in a row — source looks down, stopping")
                break
            for page in range(1, MAX_PAGES + 1):
                params = {"was": query, "size": PAGE_SIZE, "page": page, "angebotsart": ANGEBOTSART_JOB,
                          "veroeffentlichtseit": max(1, lookback_days)}
                data = self._search(client, params, log)
                if not data:
                    failures += 1 if page == 1 else 0
                    break
                if page == 1:
                    failures = 0
                batch = parse_results(data)
                for job in batch:
                    seen.setdefault(job.ref, job)
                if len(batch) < PAGE_SIZE:
                    break
        nationwide = len(seen)
        # Extra searches around chosen cities (profile.yaml → search_locations). The nationwide search stops at
        # MAX_PAGES per query, so a local search finds jobs near these cities that the nationwide one cut off.
        local_queries = list(dict.fromkeys(profile["queries"]["de"] + profile["queries"].get("arbeitsagentur", [])))
        for loc in profile.get("search_locations") or []:
            if failures >= MAX_CONSECUTIVE_FAILURES:
                break
            where, radius = str(loc.get("city", "")).strip(), int(loc.get("radius_km", 50))
            if not where:
                continue
            for query in local_queries:
                for page in range(1, LOCAL_MAX_PAGES + 1):
                    params = {"was": query, "wo": where, "umkreis": radius, "size": PAGE_SIZE, "page": page,
                              "angebotsart": ANGEBOTSART_JOB, "veroeffentlichtseit": max(1, lookback_days)}
                    data = self._search(client, params, log)
                    if not data:
                        break
                    batch = parse_results(data)
                    for job in batch:
                        seen.setdefault(job.ref, job)
                    if len(batch) < PAGE_SIZE:
                        break
        log(f"[arbeitsagentur] {len(seen)} unique jobs from {len(queries)} queries "
            f"({len(seen) - nationwide} more from {len(profile.get('search_locations') or [])} city searches)")
        return list(seen.values())

    def fetch_custom(self, client, queries: list[str], cities: list[str], radius: int, lookback_days: int,
                     log=print) -> list[Job]:
        """Search started from the dashboard: only these keywords (× these cities, or all of Germany)."""
        seen: dict[str, Job] = {}
        for city in cities or [""]:
            for query in queries:
                for page in range(1, MAX_PAGES + 1):
                    params = {"was": query, "size": PAGE_SIZE, "page": page, "angebotsart": ANGEBOTSART_JOB,
                              "veroeffentlichtseit": max(1, lookback_days)}
                    if city:
                        params.update({"wo": city, "umkreis": radius})
                    data = self._search(client, params, log)
                    if not data:
                        break
                    batch = parse_results(data)
                    for job in batch:
                        seen.setdefault(job.ref, job)
                    if len(batch) < PAGE_SIZE:
                        break
        log(f"[arbeitsagentur] custom search {queries} in {cities or ['Germany']}: {len(seen)} jobs")
        return list(seen.values())

    def fetch_detail(self, client: httpx.Client, job: Job) -> None:
        b64 = base64.b64encode(job.ref.encode()).decode()
        data = get_json(client, DETAIL_URL.format(b64=b64), headers={"X-API-Key": API_KEY})
        if not isinstance(data, dict):
            return
        desc = data.get("stellenangebotsBeschreibung") or data.get("beschreibung") or ""
        job.description = strip_html(desc)[:6000]
        ext = data.get("externeUrl") or data.get("allianzpartnerUrl")
        if isinstance(ext, str) and ext.startswith("http"):
            job.url = ext
        if not job.company:
            job.company = data.get("firma") or data.get("arbeitgeber") or ""
