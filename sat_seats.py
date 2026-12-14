"""SAT seat tracker: checks College Board test centers for open seats.

  python sat_seats.py                          # find upcoming SAT dates in Mongolia
  python sat_seats.py --date 2027-05-01        # list centers + seats for that date
  python sat_seats.py --date 2027-05-01 --watch 10   # re-check every 10 min, beep on new seats
  python sat_seats.py --country KR --date 2027-05-01 # any country (2-letter ISO code)
"""
import argparse
import datetime as dt
import json
import time
import urllib.request

# Same public endpoint the College Board "Find a test center" page calls.
API = "https://aru-test-center-search.collegeboard.org/prod/test-centers?date={date}&country={country}"


def fetch(date, country):
    req = urllib.request.Request(API.format(date=date, country=country), headers={"User-Agent": "Mozilla/5.0"})
    with urllib.request.urlopen(req, timeout=30) as r:
        data = json.load(r)
    if not isinstance(data, list):
        raise RuntimeError(f"Unexpected reply from College Board: {data}")
    return data  # [] means no SAT on that date in that country


def saturdays(start, months):
    d = start + dt.timedelta(days=(5 - start.weekday()) % 7)
    end = start + dt.timedelta(days=31 * months)
    while d <= end:
        yield d
        d += dt.timedelta(days=7)


def open_codes(centers):
    return {c["code"] for c in centers if c["seatAvailability"]}


def show(date, centers):
    print(f"\nSAT {date}: {len(open_codes(centers))} of {len(centers)} centers have seats")
    for c in sorted(centers, key=lambda c: (not c["seatAvailability"], c["city"], c["name"])):
        mark = "OPEN  " if c["seatAvailability"] else "full  "
        print(f"  {mark}{c['name'].title()} ({c['city'].title()}) code {c['code']}")


def main():
    p = argparse.ArgumentParser(description="Check SAT test center seat availability.")
    p.add_argument("--country", default="MN", help="2-letter country code (default MN = Mongolia)")
    p.add_argument("--date", help="test date YYYY-MM-DD; omit to scan upcoming Saturdays")
    p.add_argument("--months", type=int, default=9, help="how far ahead to scan (default 9)")
    p.add_argument("--watch", type=float, metavar="MIN", help="re-check every MIN minutes")
    a = p.parse_args()
    country = a.country.upper()

    if not a.date:
        print(f"Scanning Saturdays for SAT dates in {country}...")
        for d in saturdays(dt.date.today(), a.months):
            centers = fetch(d.isoformat(), country)
            if centers:
                print(f"  {d}: {len(open_codes(centers))} of {len(centers)} centers have seats")
        print("\nPick a date and run:  python sat_seats.py --date YYYY-MM-DD")
        return

    centers = fetch(a.date, country)
    if not centers:
        print(f"No SAT test centers in {country} on {a.date}. Run without --date to find real dates.")
        return
    show(a.date, centers)

    seen = open_codes(centers)
    while a.watch:
        time.sleep(a.watch * 60)
        try:
            centers = fetch(a.date, country)
        except Exception as e:  # network blip: keep watching
            print(f"[{time.strftime('%H:%M')}] check failed: {e}")
            continue
        now = open_codes(centers)
        new = now - seen
        if new:
            print("\a")
            show(a.date, centers)
            print(">>> NEW SEATS at: " + ", ".join(c["name"].title() for c in centers if c["code"] in new))
        else:
            print(f"[{time.strftime('%H:%M')}] {len(now)} centers open, nothing new")
        seen = now


if __name__ == "__main__":
    main()
