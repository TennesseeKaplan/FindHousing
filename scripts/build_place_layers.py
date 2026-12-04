"""Prepare static map points and ACS geography search from bulk public data."""
import argparse
import csv
import io
import json
from collections import defaultdict
from pathlib import Path
from zipfile import ZipFile


def records(archive):
    with ZipFile(archive) as source:
        filename, = (name for name in source.namelist() if name.endswith(".txt"))
        with source.open(filename) as entry:
            yield from csv.DictReader(io.TextIOWrapper(entry, encoding="utf-8-sig"), delimiter="|")


def write(path, data):
    path.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")) + "\n")


def main():
    cli = argparse.ArgumentParser(description=__doc__)
    for argument in ("names", "archive", "crime", "crime-values", "geography", "points", "index"):
        cli.add_argument(f"--{argument}", type=Path, required=True)
    args = cli.parse_args()
    states = json.loads((args.geography / "states.geojson").read_text())["features"]
    state_codes = {feature["properties"]["name"]: feature["properties"]["id"] for feature in states}
    # GNIS publishes the district as either name depending on vintage.
    state_codes["District of Columbia"] = "DC"
    allowed = set(state_codes.values())
    points = {code: [] for code in allowed}
    natural = {"Summit", "Lake", "Beach", "Falls", "Glacier", "Spring", "Bay", "Island", "Cave", "Reservoir"}
    cultural = {"Church", "Park", "Trail"}
    for path, classes, archived in [(args.names, natural, False), (args.archive, cultural, True)]:
        for row in records(path):
            if archived:
                name, category, state, lat, lng = (row[key] for key in
                    ("FEATURE_NAME", "FEATURE_CLASS", "STATE_ALPHA", "PRIM_LAT_DEC", "PRIM_LONG_DEC"))
            else:
                name, category, state_name, lat, lng = (row[key] for key in
                    ("feature_name", "feature_class", "state_name", "prim_lat_dec", "prim_long_dec"))
                state = state_codes.get(state_name)
            if state not in allowed or category not in classes or "historical" in name.lower() or not lat or not lng:
                continue
            latitude, longitude = float(lat), float(lng)
            if not (-90 <= latitude <= 90 and -180 <= longitude <= 180) or latitude == longitude == 0:
                continue
            if state == "AK" and longitude > 0:
                longitude -= 360
            points[state].append([name, category, round(latitude, 5), round(longitude, 5)])
    args.points.mkdir(parents=True, exist_ok=True)
    for state, entries in points.items():
        if not entries:
            raise ValueError(f"No geographic points for {state}")
        write(args.points / f"{state}.json", sorted({tuple(entry) for entry in entries}))

    with args.crime_values.open() as source:
        rates = {row["id"]: float(row["value"]) for row in csv.DictReader(source)
                 if row["column"] == "violent_per_100k" and row["value"]}
    crime = {}
    with args.crime.open() as source:
        for row in csv.DictReader(source):
            if row["year"] == "2025" and row["level"] == "county" and row["coverage_offenses_pct"] and row["id"] in rates:
                code = row["id"].split(":")[1]
                crime[code] = {"rate": rates[row["id"]], "coverage": float(row["coverage_offenses_pct"])}
    index = []
    for feature in states:
        state = feature["properties"]["id"]
        path = args.geography / f"{state}.geojson"
        data = json.loads(path.read_text())
        for county in data["features"]:
            prop = county["properties"]
            index.append([prop["id"], prop["label"], state])
            prop.pop("crime", None)
            if prop["id"] in crime:
                prop["crime"] = crime[prop["id"]]
        write(path, data)
    write(args.index, sorted(index))


if __name__ == "__main__":
    main()
