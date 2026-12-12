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
    args = parser.parse_args(argv)

    if args.cmd == "stepstone":
        return stepstone_to_file(args.out, args.days)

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


def stepstone_to_file(out: str, days: int) -> int:
    import httpx
    from datetime import datetime, timezone
    from pathlib import Path

    from .sources.base import user_agent
    from .sources.stepstone import StepstoneSource

    profile = load_profile()
    if not (profile.get("stepstone") or {}).get("enabled", True):
        print("[stepstone] disabled in profile.yaml — nothing to do")
        return 0
    with httpx.Client(headers={"User-Agent": user_agent()}, follow_redirects=True) as client:
        jobs = StepstoneSource().fetch_live(client, profile.get("stepstone") or {}, days)
    payload = {"fetched_at": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
               "jobs": [j.to_dict() for j in jobs]}
    user, pwd = os.environ.get("JOB_USERNAME", ""), os.environ.get("JOB_PASSWORD", "")
    if user and pwd:
        from .secure import encrypt_json
        payload = encrypt_json(payload, user, pwd)   # safe to commit to the public repo
    elif out.endswith(".enc.json"):
        print("[stepstone] JOB_USERNAME / JOB_PASSWORD are not set — refusing to write plaintext to an .enc.json file")
        return 3
    path = Path(out)
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_suffix(".tmp")
    tmp.write_text(json.dumps(payload, ensure_ascii=False), encoding="utf-8")
    tmp.replace(path)
    print(f"[stepstone] wrote {len(jobs)} jobs to {path}")
    return 0 if jobs else 1


if __name__ == "__main__":
    sys.exit(main())
