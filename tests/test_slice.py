"""python -m unittest discover -s tests -v   (needs Node for the engine check)"""
import json
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

SCRIPTS = Path(__file__).resolve().parent.parent / "scripts"
sys.path.insert(0, str(Path(__file__).resolve().parent))

import fixture  # noqa: E402
import parity  # noqa: E402  (also puts scripts/ on the path)
from build_snapshot import GateError, build_snapshot, check_not_expired, correct_holidays, stop_name  # noqa: E402
from build_paths import build_paths, cut  # noqa: E402
from check_sources import assumption_problems, path_problems  # noqa: E402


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


class PathTests(unittest.TestCase):
    # A line that runs east along one street, turns north, and comes back west along another.
    LINE = [(38.0, 15.0), (38.0, 15.005), (38.0, 15.01), (38.001, 15.01), (38.001, 15.005), (38.001, 15.0)]

    def test_the_line_is_cut_at_the_stops_and_loses_points_it_does_not_need(self):
        line, at, far = cut(self.LINE, [((38.0, 15.0), None), ((38.0, 15.01), None), ((38.001, 15.0), None)])
        self.assertEqual(far, 0)
        self.assertEqual(at[0], 0)
        self.assertEqual(at[-1], len(line) - 1)
        self.assertEqual(len(line), 4)  # both ends and both corners: the points halfway along go
        self.assertAlmostEqual(line[at[1]][1], 15.01)

    def test_the_stated_distance_picks_between_two_streets_close_together(self):
        # This stop is nearer the way out, but the feed says it is 1.45 km along, on the way back.
        stop = (38.0004, 15.005)
        out, at_out, _ = cut(self.LINE, [((38.0, 15.0), 0.0), (stop, 0.44)])
        back, at_back, _ = cut(self.LINE, [((38.0, 15.0), 0.0), (stop, 1.45)])
        self.assertAlmostEqual(out[at_out[1]][0], 38.0)
        self.assertAlmostEqual(back[at_back[1]][0], 38.001)

    def test_the_stated_distance_is_read_from_the_feed(self):
        def second_stop_latitude(kilometres):
            files = {
                "stops.txt": "stop_id,stop_lat,stop_lon\n1,38.0,15.0\n2,38.0004,15.005\n",
                "trips.txt": "route_id,service_id,trip_id,shape_id\nr1,weekday,day,s\n",
                "shapes.txt": "shape_id,shape_pt_lat,shape_pt_lon,shape_pt_sequence\n"
                              + "".join(f"s,{lat},{lon},{n}\n" for n, (lat, lon) in enumerate(self.LINE)),
                "stop_times.txt": "trip_id,stop_id,stop_sequence,shape_dist_traveled\n"
                                  f"day,1,1,0\nday,2,2,{kilometres}\n",
            }
            line = build_paths(fixture.zip_bytes(files))["paths"][0]["line"]
            return sum(line[::2]) / 100_000  # the steps add up to where it ends

        self.assertAlmostEqual(second_stop_latitude(0.44), 38.0)
        self.assertAlmostEqual(second_stop_latitude(1.45), 38.001)

    def test_trips_on_one_line_share_a_path(self):
        files = {
            "trips.txt": "route_id,service_id,trip_id,trip_headsign,shape_id\n"
                         "r1,weekday,day,To C,s\nr1,weekday,night,Night to C,s\n"
                         "r2,sunday,holiday,Holiday to C,s\nr2,weekday,tie,Tie to C,\n",
            "shapes.txt": "shape_id,shape_pt_lat,shape_pt_lon,shape_pt_sequence\n"
                          "s,38.19,15.55,1\ns,38.20,15.56,2\ns,38.21,15.57,3\n",
        }
        built = build_paths(fixture.zip_bytes(files))
        # night and holiday call at stops 1 and 3 only; day calls at all three; tie has no line.
        self.assertEqual(sorted(built["trips"]), ["day", "holiday", "night"])
        self.assertEqual(built["trips"]["night"], built["trips"]["holiday"])
        day = built["paths"][built["trips"]["day"]]
        self.assertEqual(day["seq"], [1, 2, 3])
        self.assertEqual(day["line"][:2], [3819000, 1555000])
        self.assertEqual(day["line"][2:4], [1000, 1000])
        self.assertEqual(path_problems(fixture.zip_bytes(files), 3), [])
        self.assertIn("only 3 of 5 trips", path_problems(fixture.zip_bytes(files), 5)[0])
        # A line that runs nowhere near the stops.
        astray = {**files, "shapes.txt": "shape_id,shape_pt_lat,shape_pt_lon,shape_pt_sequence\ns,38.5,15.5,1\ns,38.6,15.6,2\n"}
        self.assertIn("far from their line", path_problems(fixture.zip_bytes(astray), 3)[0])

    def test_a_feed_without_lines_gives_no_paths(self):
        built = build_paths(fixture.zip_bytes())
        self.assertEqual((built["paths"], built["trips"]), ([], {}))

    def test_bad_lines_do_not_hold_back_the_timetable(self):
        header = "shape_id,shape_pt_lat,shape_pt_lon,shape_pt_sequence\n"
        for row in ("s,north,15.55,1\n", "s,38.19\n"):  # not a number, and a row cut short
            with self.subTest(row=row), tempfile.TemporaryDirectory() as folder:
                source, out = Path(folder, "gtfs.zip"), Path(folder, "snapshot.json")
                source.write_bytes(fixture.zip_bytes({"shapes.txt": header + row}))
                subprocess.run([sys.executable, str(SCRIPTS / "build_snapshot.py"), "--zip", str(source),
                                "--out", str(out), "--allow-expired"], check=True, capture_output=True)
                snapshot = json.loads(out.read_text("utf-8"))
                paths = json.loads(Path(folder, "paths.json").read_text("utf-8"))
                self.assertTrue(snapshot["departures"])
                self.assertEqual(paths["paths"], [])
                self.assertEqual(paths["source_sha256"], snapshot["meta"]["source_sha256"])


class HolidayTests(unittest.TestCase):
    """ATM's 2027 calendar adds the holiday service on 1 January and keeps the weekday one."""

    def corrected(self, entries: dict) -> tuple:
        snapshot = {"meta": {}, "calendar_dates": {"2027-01-01": dict(entries)}}
        correct_holidays(snapshot)
        return snapshot["calendar_dates"]["2027-01-01"], snapshot["meta"]["corrected"]

    def test_the_weekday_service_comes_off_a_forgotten_holiday(self):
        self.assertEqual(self.corrected({"festivo": 1, "tutti": 1}),
                         ({"festivo": 1, "tutti": 1, "feriale": 2}, ["2027-01-01"]))

    def test_a_calendar_that_says_its_own_piece_is_left_alone(self):
        for entries in ({"festivo": 1, "feriale": 2}, {"festivo": 1, "feriale": 1}, {"tutti": 1}):
            with self.subTest(entries=entries):
                self.assertEqual(self.corrected(entries), (entries, []))

    def test_the_build_publishes_the_correction(self):
        dates = "service_id,date,exception_type\nfestivo,20270101,1\n"
        with tempfile.TemporaryDirectory() as folder:
            source, out = Path(folder, "gtfs.zip"), Path(folder, "snapshot.json")
            source.write_bytes(fixture.zip_bytes({"calendar_dates.txt": dates}))
            run = subprocess.run([sys.executable, str(SCRIPTS / "build_snapshot.py"), "--zip", str(source),
                                  "--out", str(out), "--allow-expired"], check=True, capture_output=True, text=True)
            snapshot = json.loads(out.read_text("utf-8"))
        self.assertIn("corrected=['2027-01-01']", run.stdout)  # the deploy log shows that it applied
        self.assertEqual(snapshot["meta"]["corrected"], ["2027-01-01"])
        self.assertEqual(snapshot["calendar_dates"]["2027-01-01"], {"festivo": 1, "feriale": 2})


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
        self.run_script("check_path.mjs")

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
