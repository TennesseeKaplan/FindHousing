"""Replace Catholic church locations with the authorized public directory snapshot."""
import argparse
import json
import re
from pathlib import Path

from osgeo import ogr

SOURCE = "https://reverentcatholicmass.com/map"


def load_counties(geography):
    counties = []
    for path in sorted(geography.glob("??.geojson")):
        for feature in json.loads(path.read_text())["features"]:
            shape = ogr.CreateGeometryFromJson(json.dumps(feature["geometry"]))
            counties.append((path.stem, feature["properties"]["id"], shape, shape.GetEnvelope()))
    return counties


def county_at(counties, lat, lng):
    point = ogr.Geometry(ogr.wkbPoint)
    point.AddPoint_2D(lng, lat)
    # Small coastal islands may be omitted by the Census cartographic boundaries.
    nearest = None
    nearest_distance = 0.01
    for state, fips, shape, (west, east, south, north) in counties:
        longitude = lng - 360 if state == "AK" and lng > 0 else lng
        if west - 0.01 <= longitude <= east + 0.01 and south - 0.01 <= lat <= north + 0.01:
            point.SetPoint_2D(0, longitude, lat)
            if shape.Intersects(point):
                return state, fips, longitude
            distance = shape.Distance(point)
            if 0 <= distance < nearest_distance:
                nearest_distance = distance
                nearest = (state, fips, longitude)
    return nearest


def write(path, data):
    path.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")) + "\n")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    for option in ("html", "geography", "points", "facets"):
        parser.add_argument(f"--{option}", required=True, type=Path)
    args = parser.parse_args()
    html = args.html.read_text()
    match = re.search(r'"customMapping"\s*:\s*\{\s*"custom-locations"\s*:\s*', html)
    if not match:
        raise ValueError(f"Map data was not found in the authorized snapshot from {SOURCE}")
    data, _ = json.JSONDecoder().raw_decode(html[match.end():])
    counties = load_counties(args.geography)
    retained = {}
    for path in args.points.glob("??.json"):
        retained[path.stem] = [entry for entry in json.loads(path.read_text())
                              if entry[1] not in {"Church", "Catholic parish", "Reverent Catholic Mass"}]
    facets = json.loads(args.facets.read_text())
    for values in facets.values():
        values["churches"] = 0

    unique = set()
    unmatched = 0
    for item in data.values():
        if item.get("icon") != "Church":
            continue
        name = item["title"].strip()
        lat, lng = float(item["lat"]), float(item["lng"])
        key = (name.casefold(), round(lat, 5), round(lng, 5))
        if not name or key in unique:
            continue
        unique.add(key)
        match = county_at(counties, lat, lng)
        if match is None:
            unmatched += 1
            continue
        state, county, longitude = match
        retained[state].append([name, "Reverent Catholic Mass", round(lat, 6), round(longitude, 6)])
        facets[county]["churches"] += 1

    count = sum(values["churches"] for values in facets.values())
    if count < 100:
        raise ValueError("The authorized map snapshot produced unexpectedly few U.S. matches")
    for state, entries in retained.items():
        write(args.points / f"{state}.json", sorted(entries))
    write(args.points.parent / "church-points.json", [
        [*entry, state] for state, entries in sorted(retained.items())
        for entry in entries if entry[1] == "Reverent Catholic Mass"
    ])
    write(args.facets, facets)
    print(f"Imported {count} unique U.S. church locations; {unmatched} did not match a U.S. county boundary")


if __name__ == "__main__":
    main()
