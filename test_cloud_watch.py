import contextlib
import io
import json
import os

import cloud_watch as w

os.environ["GITHUB_REPOSITORY_OWNER"] = "me"
issue, sent, replies = None, [], {}


def fake_gh(*args, text=None):
    global issue
    if args[0] == "api":
        return json.dumps([issue] if issue else [])
    if args[:2] == ("issue", "create") or args[:2] == ("issue", "edit"):
        if args[1] == "create" and "@me" in text:
            sent.append(text)
        issue = {"number": 1, "state": "open", "user": {"login": "github-actions[bot]"}, "body": text}
    if args[:2] == ("issue", "comment"):
        sent.append(text)


def fake_fetch(date, country):
    if replies == "down":
        raise OSError("offline")
    return replies.get(date, [])


def run(new):
    """Mails sent by one check."""
    global replies
    replies = new
    sent.clear()
    with contextlib.redirect_stdout(io.StringIO()):
        w.main()
    return list(sent)


w.gh, w.fetch = fake_gh, fake_fetch
day = [d.isoformat() for d in w.saturdays(w.dt.datetime.now(w.UB).date(), 2)][2]
center = lambda code, seat: {"code": code, "name": "School " + code, "city": "UB", "seatAvailability": seat}
full, one, two = [center("1", False), center("2", False)], [center("1", True), center("2", False)], [center("1", True), center("2", True)]

assert run({day: full}) == []
mail = run({day: one})
assert len(mail) == 1 and "School 1" in mail[0] and "School 2" not in mail[0]
assert run({day: one}) == []  # still open: no second mail
assert run({}) == [] and run({day: one}) == []  # an empty reply is a glitch, not a closed date
assert "School 2" in run({day: two})[0]
assert [len(run("down")) for _ in range(5)] == [0, 0, 1, 0, 0]  # an outage is reported once
assert run({day: two}) == []  # and does not repeat old news afterwards
assert run({day: full}) == [] and len(run({day: one})) == 1  # full, then open again: mail


def printed(new):
    global replies
    replies = new
    w.public_issues = lambda: [issue]
    with contextlib.redirect_stdout(io.StringIO()) as out:
        w.print_new()
    return out.getvalue()


assert "NOTHING NEW" in printed({day: one})
assert "School 2" in printed({day: two}) and "School 1" not in printed({day: two})
issue["state"] = "closed"
assert "closed" in printed({day: two})
assert run({day: two}) == []  # closed issue: off
issue = None
assert "School 1" in run({day: one})[0]  # seats already open on the very first check
print("ok")
