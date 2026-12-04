"""Build state and county map files from Census boundaries, ACS tables, and 2024 returns."""

import argparse
import csv
import json
import subprocess
import tempfile
from collections import defaultdict
from pathlib import Path


def geography_rows(path):
    with path.open() as source:
        for row in csv.DictReader(source, delimiter="|"):
            prefix, _, code = row["GEO_ID"].partition("US")
            if prefix in {"0100000", "0400000", "0500000"}:
                yield code or "US", row


def demographics(age_path, race_path):
    result = defaultdict(dict)
    for code, row in geography_rows(age_path):
        total = int(row["B01001_E001"])
        if total <= 0:
            continue
        young = sum(int(row[f"B01001_E{index:03}"]) for index in (*range(3, 7), *range(27, 31)))
        older = sum(int(row[f"B01001_E{index:03}"]) for index in (*range(20, 26), *range(44, 50)))
        for label, count in {"under18": young, "age18to64": total - young - older, "age65": older}.items():
            result[code][label] = round(100 * count / total, 1)
    race_fields = {"white": 3, "black": 4, "indigenous": 5, "asian": 6, "pacific": 7,
                   "other": 8, "multiracial": 9, "hispanic": 12}
    for code, row in geography_rows(race_path):
        total = int(row["B03002_E001"])
        if total > 0 and code in result:
            result[code].update({
                label: round(100 * int(row[f"B03002_E{index:03}"]) / total, 1)
                for label, index in race_fields.items()
            })
    return result


def elections(path):
    units = {}
    with path.open() as source:
        for row in csv.DictReader(source):
            if row["year"] != "2024":
                continue
            code = row["county_fips"]
            state = row["state_po"]
            key = (state, row["unit_id"])
            total = int(row["totalvotes"])
            unit = units.setdefault(key, (code, total, defaultdict(int)))
            if unit[:2] != (code, total):
                raise ValueError(f"Inconsistent vote totals for {key}")
            if row["candidatevotes"]:
                unit[2][row["party"]] += int(row["candidatevotes"])
            elif row["party"] in {"REPUBLICAN", "DEMOCRAT"}:
                raise ValueError(f"Missing major-party votes for {key}")
    groups = defaultdict(lambda: [0, 0, 0])
    for (state, _), (county, total, votes) in units.items():
        if total <= 0 or sum(votes.values()) > total:
            raise ValueError(f"Invalid vote counts for {state} {county}")
        for group in filter(None, (state, county)):
            groups[group][0] += votes["REPUBLICAN"]
            groups[group][1] += votes["DEMOCRAT"]
            groups[group][2] += total
    result = {}
    for group, (republican, democratic, total) in groups.items():
        record = {
            "margin": round(abs(republican - democratic) / total, 3),
            "voteShares": {"republican": round(100 * republican / total, 1),
                           "democratic": round(100 * democratic / total, 1)},
        }
        if republican != democratic:
            record["winner"] = "Republican" if republican > democratic else "Democratic"
        result[group] = record
    return result


def boundary_features(shapefile, temp, states):
    destination = temp / ("states.json" if states else "counties.json")
    command = ["ogr2ogr", "-f", "GeoJSON", "-lco", "COORDINATE_PRECISION=4", str(destination), str(shapefile)]
    if states:
        command += ["-dialect", "SQLite", "-sql",
                    f"SELECT STATEFP,STUSPS,STATE_NAME,ST_SimplifyPreserveTopology(ST_Union(geometry),0.075) "
                    f"AS geometry FROM {shapefile.stem} GROUP BY STATEFP"]
    subprocess.run(command, check=True)
    return json.loads(destination.read_text())["features"]


def write_collection(path, features):
    path.write_text(json.dumps({"type": "FeatureCollection", "features": features},
                               ensure_ascii=False, separators=(",", ":")) + "\n")


def unwrap_alaska(coordinates):
    if isinstance(coordinates[0], (float, int)):
        longitude, latitude = coordinates
        return [round(longitude - 360, 4) if longitude > 0 else longitude, latitude]
    return [unwrap_alaska(child) for child in coordinates]


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    for option in ("boundaries", "age", "race", "elections", "acs-dir", "output"):
        parser.add_argument(f"--{option}", required=True, type=Path)
    args = parser.parse_args()
    demos = demographics(args.age, args.race)
    votes = elections(args.elections)
    housing = defaultdict(dict)
    for metric, table in {"rent": "B25064", "home": "B25077", "income": "B19013"}.items():
        for code, row in geography_rows(args.acs_dir / f"acsdt5y2024-{table.lower()}.dat"):
            value = int(row[f"{table}_E001"])
            if len(code) == 2 and value >= 0:
                housing[code][metric] = value
    territories = {"AS", "GU", "MP", "PR", "VI", "UM"}
    groups = defaultdict(list)
    args.output.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory() as temporary:
        temp = Path(temporary)
        for states in (False, True):
            for feature in boundary_features(args.boundaries, temp, states):
                fields = feature["properties"]
                state = fields["STUSPS"]
                if state in territories:
                    continue
                code = fields["STATEFP"] if states else fields["GEOID"]
                record = {"id": state if states else code, "name": fields["STATE_NAME"] if states else fields["NAME"],
                          "label": fields["STATE_NAME"] if states else fields["NAMELSAD"], "state": state}
                record.update(votes.get(state if states else code, {}))
                if code in demos and len(demos[code]) == 11:
                    record["demographics"] = demos[code]
                if states:
                    record["housing"] = housing[code]
                if state == "AK":
                    geometry = feature["geometry"]
                    geometry["coordinates"] = unwrap_alaska(geometry["coordinates"])
                feature["properties"] = record
                groups["states" if states else state].append(feature)
    if len(groups["states"]) != 51 or len(groups) != 52:
        raise ValueError("Expected all 50 states and DC")
    for name, features in groups.items():
        write_collection(args.output / f"{name}.geojson", features)


if __name__ == "__main__":
    main()
