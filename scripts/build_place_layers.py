"""Prepare static map points and ACS geography search from bulk public data."""
import argparse
import csv
import io
import json
import re
from collections import defaultdict
from pathlib import Path
from zipfile import ZipFile


def is_catholic_name(name):
    return bool(re.search(r"\bcatholic\b", name, re.I)) and not re.search(
        r"\b(?:old|independent|anglo|liberal|orthodox|apostolic|reformed)\s*[- ]?\s*catholic\b"
        r"|\bcatholic\s+(?:apostolic|orthodox)\b", name, re.I
    )


def records(archive):
    with ZipFile(archive) as source:
        filename, = (name for name in source.namelist() if name.endswith(".txt"))
        with source.open(filename) as entry:
            yield from csv.DictReader(io.TextIOWrapper(entry, encoding="utf-8-sig"), delimiter="|")


def write(path, data):
    path.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")) + "\n")


def main():
    cli = argparse.ArgumentParser(description=__doc__)
    for argument in ("names", "archive", "crime", "crime-values", "ny-crime", "geography", "points", "index", "facets"):
        cli.add_argument(f"--{argument}", type=Path, required=True)
    args = cli.parse_args()
    states = json.loads((args.geography / "states.geojson").read_text())["features"]
    state_codes = {feature["properties"]["name"]: feature["properties"]["id"] for feature in states}
    # GNIS publishes the district as either name depending on vintage.
    state_codes["District of Columbia"] = "DC"
    allowed = set(state_codes.values())
    points = {code: [] for code in allowed}
    county_points = defaultdict(lambda: (set(), set()))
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
            if category == "Church" and not is_catholic_name(name):
                continue
            latitude, longitude = float(lat), float(lng)
            if not (-90 <= latitude <= 90 and -180 <= longitude <= 180) or latitude == longitude == 0:
                continue
            if state == "AK" and longitude > 0:
                longitude -= 360
            point = (name, category, round(latitude, 5), round(longitude, 5))
            points[state].append(point)
            state_code = row.get("STATE_NUMERIC", row.get("state_numeric", ""))
            county_code = row.get("COUNTY_NUMERIC", row.get("county_numeric", ""))
            county_points[state_code + county_code][int(category != "Church")].add(point)
    verified = Path(__file__).resolve().parents[1] / "src/places/verified-parishes.json"
    for parish in json.loads(verified.read_text()):
        point = (parish["name"], "Catholic parish", parish["lat"], parish["lng"])
        points[parish["state"]].append(point)
        county_points[parish["county"]][0].add(point)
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
    boroughs = {"Bronx": "36005", "Kings": "36047", "New York": "36061", "Queens": "36081", "Richmond": "36085"}
    with args.ny_crime.open() as source:
        for row in csv.DictReader(source):
            if row["Year"] == "2024" and row["County"] in boroughs:
                code = boroughs[row["County"]]
                if crime.get(code, {}).get("coverage", 0) < 90:
                    crime[code] = {"rate": float(row["Violent Rate"]), "source": "ny-dcjs"}
    index = []
    facets = {}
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
            rate = prop.get("crime")
            if rate and rate.get("source") != "ny-dcjs" and rate.get("coverage", 0) < 90:
                rate = None
            churches, outdoor = county_points[prop["id"]]
            facets[prop["id"]] = {"winner": prop.get("winner"), "crime": rate["rate"] if rate else None,
                                  "churches": len(churches), "outdoors": len(outdoor)}
        write(path, data)
    write(args.index, sorted(index))
    write(args.facets, facets)


if __name__ == "__main__":
    main()
