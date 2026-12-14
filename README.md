# SAT Seat Tracker

Checks whether SAT test centers still have seats, for any country (default Mongolia). Uses the same public data as College Board's "Find a test center" page. Needs only Python 3, nothing to install.

```
python sat_seats.py                                 # list upcoming SAT dates in Mongolia
python sat_seats.py --date 2027-05-01               # every center + OPEN/full for that date
python sat_seats.py --date 2027-05-01 --watch 10    # re-check every 10 min, beep when a seat opens
python sat_seats.py --country KR --date 2027-05-01  # another country (2-letter code)
```

Seats come and go as people cancel, so leave `--watch` running if your date is full. Register at https://satsuite.collegeboard.org/sat/registration once you see OPEN.

Test: `python test_sat_seats.py`
