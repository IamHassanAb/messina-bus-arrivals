"""A tiny made-up GTFS feed covering the calendar and past-midnight cases."""
import io
import zipfile

FILES = {
    "stops.txt": """stop_id,stop_name,stop_desc,stop_lat,stop_lon
1,A,Stop A,38.19,15.55
2,B,Stop B,38.20,15.56
3,C,Stop C,38.21,15.57
""",
    "routes.txt": """route_id,route_short_name,route_long_name,route_color,route_text_color
r1,1,One,ff0000,ffffff
r2,2,Two,,
""",
    "trips.txt": """route_id,service_id,trip_id,trip_headsign
r1,weekday,day,To C
r1,weekday,night,Night to C
r2,sunday,holiday,Holiday to C
r2,weekday,tie,Tie to C
""",
    "calendar.txt": """service_id,monday,tuesday,wednesday,thursday,friday,saturday,sunday,start_date,end_date
weekday,1,1,1,1,1,0,0,20260101,20261231
sunday,0,0,0,0,0,0,1,20260101,20261231
""",
    # 8 Dec 2026 is a Tuesday run as a holiday.
    "calendar_dates.txt": """service_id,date,exception_type
weekday,20261208,2
sunday,20261208,1
""",
    "stop_times.txt": """trip_id,arrival_time,departure_time,stop_id,stop_sequence,pickup_type
day,08:00:00,08:00:00,1,1,0
day,08:05:00,08:05:00,2,2,0
day,08:10:00,08:10:00,3,3,1
night,25:10:00,25:10:00,1,1,0
night,25:20:00,25:20:00,3,2,1
holiday,09:00:00,09:00:00,1,1,0
holiday,09:10:00,09:10:00,3,2,1
tie,08:00:00,08:00:00,1,1,0
tie,08:10:00,08:10:00,3,2,1
""",
}


def zip_bytes(overrides=None):
    buffer = io.BytesIO()
    with zipfile.ZipFile(buffer, "w") as z:
        for name, text in {**FILES, **(overrides or {})}.items():
            z.writestr(name, text)
    return buffer.getvalue()
