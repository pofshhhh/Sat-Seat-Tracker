import argparse
import contextlib
import datetime as dt
import io

import sat_seats
from sat_seats import country_code, open_codes, saturdays

days = list(saturdays(dt.date(2026, 12, 15), 1))  # a Tuesday
assert days[0] == dt.date(2026, 12, 19) and all(d.weekday() == 5 for d in days)
assert list(saturdays(dt.date(2026, 12, 19), 0)) == [dt.date(2026, 12, 19)]
assert open_codes([{"code": "1", "seatAvailability": True}, {"code": "2", "seatAvailability": False}]) == {"1"}
assert [country_code(t) for t in ("mn", "Mongolia", "mongol", "KZ", "niger")] == ["MN", "MN", "MN", "KZ", "NE"]
for bad in ("united", "atlantis", ""):  # several matches, none, empty
    try:
        country_code(bad)
    except argparse.ArgumentTypeError:
        continue
    raise AssertionError(bad)

# watch: alarms for a newly opened center only, and survives failed and empty replies
off, on = ([{"code": "1", "name": "A", "city": "X", "seatAvailability": s}] for s in (False, True))
replies, rounds = [off, OSError("offline"), [], on, on], []


def fake_fetch(date, country):
    if not replies:
        raise KeyboardInterrupt
    r = replies.pop(0)
    if isinstance(r, Exception):
        raise r
    return r


sat_seats.fetch, sat_seats.alarm, sat_seats.time.sleep = fake_fetch, rounds.append, lambda s: None
try:
    with contextlib.redirect_stdout(io.StringIO()):
        sat_seats.watch("MN", {"2027-05-01": off}, 5)
except KeyboardInterrupt:
    pass
assert rounds == [5], rounds
print("ok")
