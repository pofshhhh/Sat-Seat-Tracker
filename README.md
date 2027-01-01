# SAT Seat Tracker

![Exam desks on a square in Ulaanbaatar at dusk, one per test center, with lamps lit where seats are open](preview.webp)

Checks whether SAT test centers still have seats, in Mongolia by default or in any other country. It uses the same public data as College Board's "Find a test center" page. Needs only Python 3, nothing to install.

## The 3D page

```
python sat_seats.py --web
```

Opens an exam hall on a city square in your browser, with one desk per test center. For Mongolia the city is Ulaanbaatar. A lit lamp over an empty chair means seats are open. Someone sitting in the dark means the center is full.

- Choose a country at the top (Mongolia comes first), then a test date.
- Click a desk or a row to go to that center. Drag to turn the view, scroll to zoom.
- It searches every date again every 5 minutes, all the time, and sounds an alarm when a center opens. Keep the tab open and click "Turn on sound" once, because browsers block sound until you click.

The page is plain files in `docs/`, so any static host can serve it.

## In the terminal

```
python sat_seats.py                                 # list SAT dates in Mongolia, then pick one
python sat_seats.py --date 2027-05-01               # every center, OPEN or full, for that date
python sat_seats.py --watch                         # keep searching every date, alarm when a seat opens
python sat_seats.py --date 2027-05-01 --watch 10    # one date only, every 10 min
python sat_seats.py --country kazakhstan            # another country, by name or 2-letter code
```

On Windows, use `py` instead of `python` if you get an SSL certificate error.

Seats come and go as people cancel, so leave `--watch` running if your date is full. For overnight searching use the terminal: browsers can put a background tab to sleep. The computer itself must stay awake either way. Register at https://satsuite.collegeboard.org/sat/registration once you see OPEN.

## Around the clock

`.github/workflows/seats.yml` checks Mongolia on GitHub's computers, so nothing has to stay on. It asks for every 10 minutes, but GitHub often starts it hours late; any hourly scheduler can fill the gaps with `python cloud_watch.py --new`, which prints only newly opened centers. When a center opens, it comments on the issue labelled `seat-watch` and mentions the repo owner, and GitHub emails them. Close that issue to stop it. In your own copy, turn on Actions and change `COUNTRY` in `cloud_watch.py`.

Tests: `python test_sat_seats.py`, `python test_cloud_watch.py` and `node test_web.mjs`

`docs/vendor/three.js` is a bundled copy of [three.js](https://threejs.org) r188 (MIT).
