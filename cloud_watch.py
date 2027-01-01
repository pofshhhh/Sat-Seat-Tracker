"""Runs on GitHub Actions (.github/workflows/seats.yml), so seats are checked even when no computer is on.

One issue labelled "seat-watch" is the notebook: its body holds what was open last time, and a comment
that mentions the repo owner is posted when a center opens, which GitHub sends as an email.
Close that issue to stop the checks and the emails.

GitHub often starts the schedule hours late, so `python cloud_watch.py --new` lets another scheduler check in
between: it only prints the centers that opened since the notebook was last written, and changes nothing.
"""
import datetime as dt
import json
import os
import re
import subprocess
import sys
import urllib.request
from concurrent.futures import ThreadPoolExecutor

from sat_seats import fetch, open_codes, saturdays

COUNTRY = "MN"
LABEL = "seat-watch"
UB = dt.timezone(dt.timedelta(hours=8))
REGISTER = "https://satsuite.collegeboard.org/sat/registration"


def gh(*args, text=None):
    return subprocess.run(["gh", *args], input=text, check=True, stdout=subprocess.PIPE, encoding="utf-8").stdout


def compare(old, fresh):
    """old: {date: [open codes]}, fresh: {date: centers}. A date with no fresh answer keeps its old codes."""
    state, news = dict(old), {}
    for date, centers in fresh.items():
        now = open_codes(centers)
        added = now - set(old.get(date, []))
        if added:
            news[date] = [c for c in centers if c["code"] in added]
        state[date] = sorted(now)
    return state, news


def nice(date):
    d = dt.date.fromisoformat(date)
    return f"{d.day} {d:%B %Y}"


def news_text(news, owner):
    lines = [f"@{owner} SAT seats are open in Mongolia:"]
    for date, centers in sorted(news.items()):
        lines += ["", f"**{nice(date)}**", ""]
        lines += [f"- {c['name']}, {c['city'].strip()} (center code {c['code']})".replace("@", "") for c in centers]
    return "\n".join(lines + ["", f"Register: {REGISTER}"])


def body_text(state):
    lines = ["Checked automatically, day and night. Close this issue to stop the checks and the emails.", ""]
    lines += [f"- {nice(d)}: {len(codes)} centers open" if codes else f"- {nice(d)}: all full" for d, codes in sorted(state["open"].items())]
    lines += ["", f"Last check: {dt.datetime.now(UB):%Y-%m-%d %H:%M} Ulaanbaatar time", "", f"<!-- state {json.dumps(state)} -->"]
    return "\n".join(lines)


def notebook(issues):
    return next((i for i in issues if i["user"]["login"] == "github-actions[bot]"), None)


def read_state(issue):
    return json.loads(re.search(r"<!-- state (.*) -->", issue["body"])[1])


def public_issues():
    url = f"https://api.github.com/repos/pofshhhh/Sat-Seat-Tracker/issues?labels={LABEL}&state=all"
    with urllib.request.urlopen(url, timeout=30) as r:
        return json.load(r)


def print_new():
    issue = notebook(public_issues())
    if issue["state"] == "closed":
        print("NOTHING NEW (the seat-watch issue is closed)")
        return
    today = dt.datetime.now(UB).date().isoformat()
    old = {d: codes for d, codes in read_state(issue)["open"].items() if d >= today}
    _, news = compare(old, {d: centers for d in old if (centers := fetch(d, COUNTRY))})
    for date, centers in sorted(news.items()):
        for c in centers:
            print(f"NEW | {nice(date)} | {c['name']} | {c['city'].strip()} | center code {c['code']}")
    if not news:
        print(f"NOTHING NEW ({len(old)} dates checked)")


def main():
    owner = os.environ["GITHUB_REPOSITORY_OWNER"]
    issue = notebook(json.loads(gh("api", f"repos/{{owner}}/{{repo}}/issues?labels={LABEL}&state=all")))
    if issue and issue["state"] == "closed":
        print("The seat-watch issue is closed, so nothing is checked.")
        return
    state = read_state(issue) if issue else {"open": {}, "scanned": "", "fails": 0}

    today = dt.datetime.now(UB).date()
    state["open"] = {d: codes for d, codes in state["open"].items() if d >= today.isoformat()}
    full_scan = state["scanned"] != today.isoformat()  # once a day, to pick up newly published dates
    dates = [d.isoformat() for d in saturdays(today, 9)] if full_scan else list(state["open"])

    def ask(date):
        try:
            return fetch(date, COUNTRY)
        except Exception as e:
            print(f"{date}: {e}")
            return None

    with ThreadPoolExecutor(4) as pool:
        replies = dict(zip(dates, pool.map(ask, dates)))
    failed = sum(r is None for r in replies.values())
    comment = None
    if dates and failed == len(dates):
        state["fails"] += 1
        if state["fails"] == 3:  # say it once, not every 10 minutes
            comment = f"@{owner} The seat checks are failing: College Board is not answering. Still trying."
    else:
        state["fails"] = 0
        if full_scan and not failed:
            state["scanned"] = today.isoformat()
        state["open"], news = compare(state["open"], {d: r for d, r in replies.items() if r})
        if news:
            comment = news_text(news, owner)
    print(json.dumps(state), "| failed:", failed, "| mail:", bool(comment))

    if not issue:
        gh("label", "create", LABEL, "--force")
        text = body_text(state)
        gh("issue", "create", "--title", "SAT seats in Mongolia", "--label", LABEL, "--body-file", "-", text=f"{comment}\n\n---\n{text}" if comment else text)
        return
    if comment:  # before saving: a crash in between repeats a mail instead of losing it
        gh("issue", "comment", str(issue["number"]), "--body-file", "-", text=comment)
    gh("issue", "edit", str(issue["number"]), "--body-file", "-", text=body_text(state))


if __name__ == "__main__":
    print_new() if sys.argv[1:] == ["--new"] else main()
