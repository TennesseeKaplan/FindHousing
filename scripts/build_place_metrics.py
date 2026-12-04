#!/usr/bin/env python3
"""Build the account-free county metrics snapshot from published bulk files."""

import argparse
import csv
import hashlib
import json
from pathlib import Path

ACS_TABLES = {"home": "B25077", "rent": "B25064", "income": "B19013"}
INDUSTRIES = {
    "retail": "44-45",
    "healthcare": "62",
    "manufacturing": "31-33",
    "hospitality": "72",
    "mining": "21",
    "agriculture": "11",
    "utilities": "22",
    "construction": "23",
    "wholesale": "42",
    "transportation": "48-49",
    "information": "51",
    "finance": "52",
    "realEstate": "53",
    "professional": "54",
    "management": "55",
    "administrative": "56",
    "education": "61",
    "arts": "71",
    "otherServices": "81",
}
US_STATES_AND_DC = set(
    "01 02 04 05 06 08 09 10 11 12 13 15 16 17 18 19 20 21 22 23 24 25 26 "
    "27 28 29 30 31 32 33 34 35 36 37 38 39 40 41 42 44 45 46 47 48 49 "
    "50 51 53 54 55 56".split()
)
COUNTY_PREFIX = "0500000US"
ACS_YEAR = 2024
QCEW_YEAR = 2025


def nonnegative(value):
    value = value.strip()
    return int(value) if value.isascii() and value.isdecimal() else None


def require_all_states(counties):
    states = {fips[:2] for fips in counties}
    missing = US_STATES_AND_DC - states
    if missing:
        raise ValueError(f"Missing county data for state FIPS: {', '.join(sorted(missing))}")


def fingerprint(path):
    with path.open("rb") as stream:
        return hashlib.file_digest(stream, "sha256").hexdigest()


def read_acs(path, table):
    results = {}
    with path.open(encoding="utf-8-sig", newline="") as stream:
        for row in csv.DictReader(stream, delimiter="|"):
            geoid = row["GEO_ID"]
            if not geoid.startswith(COUNTY_PREFIX):
                continue
            fips = geoid.removeprefix(COUNTY_PREFIX)
            if len(fips) != 5 or fips[:2] not in US_STATES_AND_DC:
                continue
            if fips in results:
                raise ValueError(f"Duplicate county {fips} in {path.name}")
            results[fips] = {
                "estimate": nonnegative(row[f"{table}_E001"]),
                "marginOfError": nonnegative(row[f"{table}_M001"]),
            }
    require_all_states(results)
    return results


def read_qcew(path):
    fips = path.stem
    targets = {code: industry for industry, code in INDUSTRIES.items()}
    targets["10"] = "total"
    results = {industry: None for industry in targets.values()}
    seen = set()
    with path.open(encoding="utf-8-sig", newline="") as stream:
        for row in csv.DictReader(stream):
            if row["area_fips"] != fips or row["year"] != str(QCEW_YEAR) or row["qtr"] != "A":
                raise ValueError(f"Unexpected area, year, or period in {path.name}")
            code = row["industry_code"]
            if row["own_code"] != "5" or code not in targets or row["size_code"] != "0":
                continue
            if code in seen:
                raise ValueError(f"Duplicate QCEW sector {code} in {path.name}")
            seen.add(code)
            results[targets[code]] = None if row["disclosure_code"] else nonnegative(row["annual_avg_emplvl"])
    if "10" not in seen:
        raise ValueError(f"Missing all-industry private job total in {path.name}")
    return results


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--acs-dir", type=Path, required=True)
    parser.add_argument("--qcew-dir", type=Path, required=True)
    parser.add_argument("--output", type=Path, required=True)
    args = parser.parse_args()

    counties = {}
    files = {}
    for metric, table in ACS_TABLES.items():
        file = args.acs_dir / f"acsdt5y{ACS_YEAR}-{table.lower()}.dat"
        for fips, observation in read_acs(file, table).items():
            counties.setdefault(fips, {"housing": {}})["housing"][metric] = observation
        files[file.name] = fingerprint(file)

    qcew_files = sorted(args.qcew_dir.glob("*.csv"))
    if not qcew_files:
        raise ValueError("At least one QCEW county file is required")
    for file in qcew_files:
        if file.stem not in counties:
            raise ValueError(f"No ACS county corresponds to {file.name}")
        counties[file.stem]["privateJobs"] = read_qcew(file)
        files[f"qcew/{file.name}"] = fingerprint(file)

    snapshot = {
        "acs": {"period": "2020–2024", "tables": ACS_TABLES},
        "qcew": {"year": QCEW_YEAR, "ownership": "private", "industries": INDUSTRIES},
        "sha256": files,
        "counties": counties,
    }
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(json.dumps(snapshot, sort_keys=True, separators=(",", ":")) + "\n", encoding="utf-8")
    print(f"{len(counties)} ACS counties, {len(qcew_files)} QCEW counties")


if __name__ == "__main__":
    main()
