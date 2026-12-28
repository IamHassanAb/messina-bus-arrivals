"""python -m unittest discover -s tests -v   (needs Node for the engine check)"""
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

import fixture  # noqa: E402
import parity  # noqa: E402  (also puts scripts/ on the path)
from build_snapshot import GateError, build_snapshot, check_not_expired, stop_name  # noqa: E402
from check_sources import assumption_problems  # noqa: E402


class BuildTests(unittest.TestCase):
    def setUp(self):
        self.snapshot = build_snapshot(fixture.zip_bytes())

    def test_a_trip_without_stop_times_is_left_out(self):
        extra = fixture.FILES["trips.txt"] + "r1,weekday,empty,Nowhere\n"
        built = build_snapshot(fixture.zip_bytes({"trips.txt": extra}))
        self.assertNotIn("empty", built["trips"])
        self.assertEqual({len(trip) for trip in built["trips"].values()}, {6})

    def test_last_stop_ends_the_trip_but_is_no_departure(self):
        self.assertNotIn("3", self.snapshot["departures"])
        self.assertEqual(self.snapshot["format"], 2)
        # Route, service, headsign, then the last stop, when the bus gets there and its place in the trip.
        self.assertEqual(self.snapshot["trips"]["day"], ["r1", "weekday", "To C", "3", 29400, 3])
        self.assertEqual(self.snapshot["trips"]["night"][3:], ["3", 91200, 2])

    def test_calendar_and_names(self):
        self.assertEqual(self.snapshot["stops"]["1"][0], "Stop A")
        self.assertEqual(self.snapshot["calendar"]["weekday"], ["1111100", "2026-01-01", "2026-12-31"])
        self.assertEqual(self.snapshot["calendar_dates"]["2026-12-08"], {"weekday": 2, "sunday": 1})
        self.assertEqual(self.snapshot["meta"]["valid_to"], "2026-12-31")

    def test_bad_expansions_in_stop_names_are_undone(self):
        names = {
            "Via Rostat. SSo da Mestat. SSina": "Via Rosso da Messina",
            "Viale Regina Margherita - Ostat. SServatorio": "Viale Regina Margherita - Osservatorio",
            "Mili Moleti- Stazione FFstat. SS Galati": "Mili Moleti- Stazione FFSS Galati",
            "Via Annunziata 85 - chiesa stat. SSant. Annunziata": "Via Annunziata 85 - chiesa SS. Annunziata",
            "Deposito ATM st. pr. SPA": "Deposito ATM SpA",
            "Palast. pr. SPort UniMe": "Palasport UniMe",
            "Viale Europa- Ost. pr. SP. Piemonte": "Viale Europa- Osp. Piemonte",
            "Via st. pr. SPerone Alto": "Via Sperone Alto",
            "Viale Stagno D'Alcontres - ponte st. pr. SP": "Viale Stagno D'Alcontres - ponte SP",
            "Tono - bivio FaroSuperiore ": "Tono - bivio Faro Superiore",
            # Real roads keep their numbers.
            "Rodia - stat. SS113 - Km 27 -800": "Rodia - stat. SS113 - Km 27 -800",
            "st. pr. SP45 Curcuraci": "st. pr. SP45 Curcuraci",
            "st. pr. SP. 42- fer. 1": "st. pr. SP. 42- fer. 1",
            # Even written against the word before, which the feed does not do today.
            "Bivio perstat. SS113": "Bivio perstat. SS113",
            "Bivio perst. pr. SP45": "Bivio perst. pr. SP45",
        }
        for source, repaired in names.items():
            with self.subTest(source):
                self.assertEqual(stop_name({"stop_desc": source, "stop_name": "short"}), repaired)
        self.assertEqual(stop_name({"stop_desc": "", "stop_name": "V. Rosso "}), "V. Rosso")

    def test_provisional_comes_from_status(self):
        status = {"calendar": {"provisional": True}}
        self.assertTrue(build_snapshot(fixture.zip_bytes(), status)["meta"]["provisional"])
        self.assertFalse(self.snapshot["meta"]["provisional"])

    def test_gates_reject_bad_input(self):
        header = fixture.FILES["stop_times.txt"].splitlines()[0]
        for broken in (header + "\n", header + "\nghost,08:00:00,08:00:00,1,1,0\n"):
            with self.assertRaises(GateError):
                build_snapshot(fixture.zip_bytes({"stop_times.txt": broken}))

    def test_an_added_date_does_not_extend_the_timetable(self):
        added = fixture.FILES["calendar_dates.txt"] + "weekday,20270102,1\n"
        snapshot = build_snapshot(fixture.zip_bytes({"calendar_dates.txt": added}))
        self.assertEqual(snapshot["meta"]["valid_to"], "2027-01-02")
        with self.assertRaises(GateError):
            check_not_expired(snapshot, "2027-01-01")

    def test_expired_timetable(self):
        check_not_expired(self.snapshot, "2026-12-31")
        with self.assertRaises(GateError):
            check_not_expired(self.snapshot, "2027-01-01")


class SourceAssumptionTests(unittest.TestCase):
    """The daily source check reports a timetable the route finder would read wrongly."""

    def test_a_timetable_like_today_s_passes(self):
        self.assertEqual(assumption_problems(fixture.zip_bytes()), [])

    def test_waits_and_restricted_stops_are_reported(self):
        stop_times = """trip_id,arrival_time,departure_time,stop_id,stop_sequence,pickup_type,drop_off_type
day,08:00:00,08:00:00,1,1,0,1
day,08:05:00,08:06:00,2,2,1,1
day,08:10:00,08:10:00,3,3,1,0
"""
        found = assumption_problems(fixture.zip_bytes({"stop_times.txt": stop_times}))
        self.assertEqual(found, [
            "journeys: 1 stop times leave after they arrive",
            "journeys: 1 stop times forbid boarding before the last stop",
            "journeys: 1 stop times forbid alighting after the first stop",
        ])


class PageLogicTests(unittest.TestCase):
    def test_grouping_and_nearby(self):
        self.run_script("check_places.mjs")

    def test_stop_search(self):
        self.run_script("check_search.mjs")

    def test_finding_the_position(self):
        self.run_script("check_locate.mjs")

    def test_following_the_position(self):
        self.run_script("check_track.mjs")

    def test_engine(self):
        self.run_script("check_engine.mjs")

    def test_board(self):
        self.run_script("check_board.mjs")

    def test_live_overlay(self):
        self.run_script("check_live.mjs")

    def test_journeys(self):
        self.run_script("check_router.mjs")
        self.run_script("check_journey.mjs")

    def run_script(self, name):
        subprocess.run(["node", str(Path(__file__).resolve().parent / name)], check=True)


class EngineTests(unittest.TestCase):
    def test_engine_matches_reference(self):
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder, "gtfs.zip")
            path.write_bytes(fixture.zip_bytes())
            # Friday, weekend, holiday weekday, and past the end of the calendar.
            days = ["2026-12-04", "2026-12-05", "2026-12-06", "2026-12-08",
                    "2026-12-09", "2027-01-01", "2027-01-02"]
            count, mismatches = parity.compare(path, days, parity.TIMES + ["01:10:00", "01:11:00"])
        self.assertGreater(count, 0)
        self.assertEqual(mismatches, [])


if __name__ == "__main__":
    unittest.main()
