"""SAT seat tracker: checks College Board test centers for open seats.

  python sat_seats.py                          # find upcoming SAT dates in Mongolia, then pick one
  python sat_seats.py --date 2027-05-01        # list centers + seats for that date
  python sat_seats.py --watch                  # keep searching every date, sound an alarm on new seats
  python sat_seats.py --date 2027-05-01 --watch 10   # one date, every 10 min
  python sat_seats.py --country kazakhstan     # any country (name or 2-letter code)
  python sat_seats.py --web                    # open the 3D page in the browser
"""
import argparse
import datetime as dt
import functools
import http.server
import json
import pathlib
import sys
import time
import urllib.parse
import urllib.request
import webbrowser
from concurrent.futures import ThreadPoolExecutor

# Same public endpoint the College Board "Find a test center" page calls.
API = "https://aru-test-center-search.collegeboard.org/prod/test-centers?date={date}&country={country}"
SITE = pathlib.Path(__file__).resolve().parent / "docs"
COUNTRIES = json.loads((SITE / "countries.json").read_text(encoding="utf-8"))  # code -> name, shared with the page


def fetch(date, country):
    req = urllib.request.Request(API.format(date=date, country=country), headers={"User-Agent": "Mozilla/5.0"})
    with urllib.request.urlopen(req, timeout=30) as r:
        data = json.load(r)
    if not isinstance(data, list):
        raise RuntimeError(f"Unexpected reply from College Board: {data}")
    return data  # [] means no SAT on that date in that country


def country_code(text):
    text = text.strip()
    if len(text) == 2 and text.isalpha():
        return text.upper()
    low = text.lower()
    hits = {c: n for c, n in COUNTRIES.items() if low and low in n.lower()}
    exact = [c for c, n in hits.items() if n.lower() == low]
    if exact or len(hits) == 1:
        return (exact or list(hits))[0]
    if hits:
        raise argparse.ArgumentTypeError("which one? " + ", ".join(f"{n} ({c})" for c, n in hits.items()))
    raise argparse.ArgumentTypeError(f"no SAT country called {text!r}; try its 2-letter code")


def iso_date(text):
    return dt.date.fromisoformat(text).isoformat()


class SiteHandler(http.server.SimpleHTTPRequestHandler):
    # Windows can have .js registered as text/plain, and browsers refuse modules served that way.
    extensions_map = {**http.server.SimpleHTTPRequestHandler.extensions_map, ".js": "text/javascript"}

    def log_message(self, *args):
        pass


def web(country, date):
    server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(SiteHandler, directory=str(SITE)))
    query = urllib.parse.urlencode({"country": country, **({"date": date} if date else {})})
    url = f"http://127.0.0.1:{server.server_port}/?{query}"
    print(f"3D page: {url}\nPress Ctrl+C to stop.", flush=True)
    webbrowser.open(url)
    server.serve_forever()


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


def alarm(rounds):
    try:
        import winsound  # the terminal bell is often silent on Windows
        for _ in range(rounds):
            for tone in (880, 1175, 1568):
                winsound.Beep(tone, 180)
            time.sleep(0.25)
    except (ImportError, RuntimeError):
        print("\a" * rounds, end="", flush=True)


def watch(country, known, minutes):
    """known: {date: centers}. Runs until Ctrl+C."""
    # shortcut: only dates listed at the start are searched; restart to pick up newly published ones
    print(f"\nSearching {len(known)} date(s) every {minutes:g} min. Leave this open; Ctrl+C stops.", flush=True)
    if any(open_codes(c) for c in known.values()):
        alarm(1)
    while True:
        time.sleep(minutes * 60)
        for date in known:
            stamp = time.strftime("%H:%M")
            try:
                centers = fetch(date, country)
                if not centers:  # this date had centers a moment ago
                    raise RuntimeError("empty reply")
            except Exception as e:  # network blip: keep watching
                print(f"[{stamp}] {date}: check failed: {e}", flush=True)
                continue
            new = open_codes(centers) - open_codes(known[date])
            known[date] = centers
            if new:
                show(date, centers)
                print(">>> NEW SEATS at: " + ", ".join(c["name"] for c in centers if c["code"] in new), flush=True)
                alarm(5)
            else:
                print(f"[{stamp}] {date}: {len(open_codes(centers))} centers open, nothing new", flush=True)


def watch_minutes(text):
    minutes = float(text)
    if not 1 <= minutes <= 1440:
        raise argparse.ArgumentTypeError("use 1 to 1440 minutes")
    return minutes


def main():
    p = argparse.ArgumentParser(description="Check SAT test center seat availability.")
    p.add_argument("--country", default="MN", type=country_code, help="country name or 2-letter code (default Mongolia)")
    p.add_argument("--date", type=iso_date, help="test date YYYY-MM-DD; omit to scan upcoming Saturdays")
    p.add_argument("--months", type=int, default=9, help="how far ahead to scan (default 9)")
    p.add_argument("--watch", type=watch_minutes, nargs="?", const=5, metavar="MIN", help="keep searching every MIN minutes (default 5), alarm on new seats")
    p.add_argument("--web", action="store_true", help="open the 3D page in the browser")
    a = p.parse_args()
    country = a.country

    if a.web:
        web(country, a.date)

    if not a.date:
        print(f"Scanning Saturdays for SAT dates in {COUNTRIES.get(country, country)}...")
        days = [d.isoformat() for d in saturdays(dt.date.today(), a.months)]
        with ThreadPoolExecutor(6) as pool:
            found = [(d, c) for d, c in zip(days, pool.map(lambda d: fetch(d, country), days)) if c]
        for i, (d, centers) in enumerate(found, 1):
            print(f"  {i}. {d}: {len(open_codes(centers))} of {len(centers)} centers have seats")
        if not found:
            print("  none found")
            return
        if a.watch:
            watch(country, dict(found), a.watch)
        if not sys.stdin.isatty():
            print("\nPick a date and run:  python sat_seats.py --date YYYY-MM-DD")
            return
        choice = input(f"\nWhich date? 1-{len(found)}, or Enter to quit: ").strip()
        if choice not in map(str, range(1, len(found) + 1)):
            return
        a.date = found[int(choice) - 1][0]

    centers = fetch(a.date, country)
    if not centers:
        print(f"No SAT test centers in {country} on {a.date}. Run without --date to find real dates.")
        return
    show(a.date, centers)

    if a.watch:
        watch(country, {a.date: centers}, a.watch)


if __name__ == "__main__":
    try:
        main()
    except (KeyboardInterrupt, EOFError):
        print("\nStopped.")
