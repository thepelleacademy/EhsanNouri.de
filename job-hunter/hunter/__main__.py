from __future__ import annotations

import argparse
import json
import os
import sys

from .config import STATE_PATH, Env, load_companies, load_profile
from .pipeline import run
from .secure import check_password_strength
from .store import State


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(prog="hunter", description="Personal job hunter")
    sub = parser.add_subparsers(dest="cmd", required=True)
    r = sub.add_parser("run", help="fetch → filter → score → export → notify")
    r.add_argument("--dry", action="store_true", help="do everything except saving and notifying")
    r.add_argument("--no-ai", action="store_true", help="skip Gemini (rule scores only)")
    r.add_argument("--no-notify", action="store_true", help="do not send Telegram")
    r.add_argument("--site-url", default="https://job.ehsannouri.de")
    st = sub.add_parser("stepstone", help="search StepStone only and write the jobs to a JSON file (daily on the PC;"
                                          " encrypted when JOB_USERNAME/JOB_PASSWORD are set)")
    st.add_argument("--out", required=True, help="output JSON file")
    st.add_argument("--days", type=int, default=7, help="how many days back")
    li = sub.add_parser("linkedin", help="search LinkedIn's public job pages (PC only, small volume) and write"
                                         " the jobs to an encrypted JSON file")
    li.add_argument("--out", required=True, help="output JSON file")
    li.add_argument("--days", type=int, default=7, help="how many days back")
    ss = sub.add_parser("save-search", help="save the dashboard keywords (SAVE_QUERIES / SAVE_EXCLUDE) to data/search.json")
    args = parser.parse_args(argv)

    if args.cmd == "stepstone":
        return stepstone_to_file(args.out, args.days)
    if args.cmd == "linkedin":
        return linkedin_to_file(args.out, args.days)
    if args.cmd == "save-search":
        from .config import save_search
        from .sources.arbeitsagentur import _split
        saved = save_search(_split(os.environ.get("SAVE_QUERIES", "")), _split(os.environ.get("SAVE_EXCLUDE", "")))
        print("[search] saved:", json.dumps(saved, ensure_ascii=False))
        return 0

    profile = load_profile()
    env = Env.from_environ(profile["ai"]["model"])
    if env.creds:
        check_password_strength(env.job_password)
    elif os.environ.get("JOB_REQUIRE_ENCRYPTION") == "1":
        print("JOB_USERNAME / JOB_PASSWORD secrets are missing — refusing to write plaintext data to a public repo.")
        return 3
    state = State(STATE_PATH, env.creds)
    summary = run(profile, load_companies(), env, state, dry=args.dry, no_ai=args.no_ai,
                  no_notify=args.no_notify, site_url=args.site_url)
    print(json.dumps(summary, ensure_ascii=False, indent=2))
    # Every source empty = something is broken (network/API change): make the workflow go red.
    return 2 if summary["fetched"] == 0 else 0


def _pc_search(name: str, out: str, days: int) -> int:
    import httpx

    from .sources import pcfile
    from .sources.base import user_agent

    profile = load_profile()
    cfg = profile.get(name) or {}
    if not cfg.get("enabled", name == "stepstone"):
        print(f"[{name}] disabled in profile.yaml — nothing to do")
        return 0
    if name == "stepstone":
        from .sources.stepstone import StepstoneSource as Src
    else:
        from .sources.linkedin import LinkedinSource as Src
    with httpx.Client(headers={"User-Agent": user_agent()}, follow_redirects=True) as client:
        jobs = Src().fetch_live(client, cfg, days)
    return pcfile.write(out, jobs, log=lambda m: print(f"[{name}] {m}"))


def stepstone_to_file(out: str, days: int) -> int:
    return _pc_search("stepstone", out, days)


def linkedin_to_file(out: str, days: int) -> int:
    return _pc_search("linkedin", out, days)


if __name__ == "__main__":
    sys.exit(main())
