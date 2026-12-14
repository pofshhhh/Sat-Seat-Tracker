import datetime as dt
from sat_seats import open_codes, saturdays

days = list(saturdays(dt.date(2026, 12, 15), 1))  # a Tuesday
assert days[0] == dt.date(2026, 12, 19) and all(d.weekday() == 5 for d in days)
assert list(saturdays(dt.date(2026, 12, 19), 0)) == [dt.date(2026, 12, 19)]
assert open_codes([{"code": "1", "seatAvailability": True}, {"code": "2", "seatAvailability": False}]) == {"1"}
print("ok")
