"""Generate ACS median ages and simplified county geometry for national overlays."""
import argparse
import csv
import json
import subprocess
import tempfile
from pathlib import Path


def write(path, data):
    path.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")) + "\n")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    for argument in ("geography", "median-age", "age-output"):
        parser.add_argument(f"--{argument}", type=Path, required=True)
    args = parser.parse_args()
    features = []
    for path in sorted(args.geography.glob("*.geojson")):
        if len(path.stem) != 2:
            continue
        for feature in json.loads(path.read_text())["features"]:
            properties = feature["properties"]
            parts = {key: properties[key] for key in ("id", "crime") if key in properties}
            features.append({**feature, "properties": parts})
    ids = {feature["properties"]["id"] for feature in features}
    ids.update(feature["properties"]["state"] for feature in
               json.loads((args.geography / "states.geojson").read_text())["features"])

    fips = {}
    for path in args.geography.glob("??.geojson"):
        county = json.loads(path.read_text())["features"][0]["properties"]
        fips[county["id"][:2]] = path.stem
    ages = {}
    with args.median_age.open() as source:
        for row in csv.DictReader(source, delimiter="|"):
            prefix, _, code = row["GEO_ID"].partition("US")
            if prefix == "0400000":
                code = fips.get(code)
            elif prefix != "0500000":
                continue
            if code in ids and row["B01002_E001"] and float(row["B01002_E001"]) >= 0:
                ages[code] = float(row["B01002_E001"])
    write(args.age_output, dict(sorted(ages.items())))

    with tempfile.TemporaryDirectory() as directory:
        original = Path(directory) / "counties.json"
        output = Path(directory) / "simplified.json"
        write(original, {"type": "FeatureCollection", "features": features})
        subprocess.run(["ogr2ogr", "-f", "GeoJSON", "-simplify", "0.032",
                        "-lco", "COORDINATE_PRECISION=3", str(output), str(original)], check=True)
        data = json.loads(output.read_text())
        if len(data["features"]) != len(features):
            raise RuntimeError("County overview is incomplete")
        write(args.geography / "county-overview.geojson", {"type": "FeatureCollection", "features": data["features"]})
    print(f"{len(features)} county outlines and {len(ages)} county/state age estimates")


if __name__ == "__main__":
    main()
