"""Update public county snapshots from official Census and attributed market/election data."""
import argparse
import csv
import json
import re
from zipfile import ZipFile
from io import TextIOWrapper
from collections import defaultdict
from pathlib import Path


def write(path, data):
    path.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")) + "\n")


def rows(path, **kwargs):
    with path.open(encoding=kwargs.pop("encoding", "utf-8-sig")) as source:
        yield from csv.DictReader(source, **kwargs)


def percentages(counts):
    total = counts.pop("total")
    return {key: round(100 * count / total, 1) for key, count in counts.items()}


def elections(races_path, counties_path, texas_path, ids):
    by_race = defaultdict(list)
    contests = {"Senate": "senate2026", "Governor": "governor2026"}
    elections = {contest: {} for contest in contests.values()}
    for row in rows(races_path):
        if row["office"] in contests:
            by_race[row["race_id"]].append(row)

    def result(dem, rep, total, winner, status):
        winners = {"Democratic": 1, "Republican": 2, "Other": 3}
        statuses = {"official": 1, "final": 2, "called": 3, "yes": 4, "no": 5}
        return [winners.get(winner, 0), round(abs(dem - rep) / total, 4),
                round(100 * dem / total, 1), round(100 * rep / total, 1), statuses.get(status, 0)]

    for group in by_race.values():
        for row in group:
            if row["outcome"] == "won" and row["votes"] and int(row["total_votes"] or 0) > 0:
                total = int(row["total_votes"])
                dem = sum(int(x["votes"] or 0) for x in group if x["party"] == "D")
                rep = sum(int(x["votes"] or 0) for x in group if x["party"] == "R")
                if dem + rep > total or not (dem or rep):
                    continue
                winner = {"D": "Democratic", "R": "Republican"}.get(row["party"], "Other")
                elections[contests[row["office"]]][row["state"]] = result(dem, rep, total, winner, row["status"])
                break
    data = json.loads(counties_path.read_text())
    columns = [field["name"] for field in data["columns"]]
    for values in data["rows"]:
        row = dict(zip(columns, values))
        total = int(row["total_votes"] or 0)
        county = row["fips"]
        if row["office"] not in contests or county not in ids or total <= 0 or row["place_kind"] not in {"county", "parish", "planning region", "independent city"}:
            continue
        a, b = int(row["votes_a"] or 0), int(row["votes_b"] or 0)
        parties = {row["party_a"]: a, row["party_b"]: b}
        if a + b > total:
            continue
        other = int(row["votes_other"] or 0)
        winner = None if a == b else {"D": "Democratic", "R": "Republican"}.get(row["party_a"] if a > b else row["party_b"], "Other")
        if other >= max(a, b):
            winner = None
        elections[contests[row["office"]]][county] = result(parties.get("D", 0), parties.get("R", 0), total, winner, row["finished"])

    html = texas_path.read_text()
    table = re.search(r'<div class="election">U\. S\. SENATOR\s*</div>.*?<table class="election">(.*?)</table>', html, re.S)
    if not table:
        raise ValueError("Texas official Senate results table is missing")
    totals = {party: int(vote.replace(",", "")) for party, vote in re.findall(
        r'<tr[^>]*>\s*<td[^>]*>\s*([^<]+?)\s*</td>\s*<td[^>]*>[^<]+</td>\s*<td[^>]*>\s*([\d,]+)\s*</td>', table[1], re.I)}
    # Several write-in rows can use the same party label.
    all_votes = re.findall(r'<tr[^>]*>\s*<td[^>]*>[^<]*</td>\s*<td[^>]*>[^<]+</td>\s*<td[^>]*>\s*([\d,]+)\s*</td>', table[1], re.I)
    dem, rep = totals["DEMOCRATIC"], totals["REPUBLICAN"]
    elections["senate2026"]["TX"] = result(dem, rep, sum(int(v.replace(",", "")) for v in all_votes),
                                          "Democratic" if dem > rep else "Republican", "official")
    return elections


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    for arg in ("inputs", "places", "geography"):
        parser.add_argument(f"--{arg}", required=True, type=Path)
    args = parser.parse_args()
    source = args.inputs
    places = args.places
    paths = sorted(args.geography.glob("??.geojson"))
    state_codes = {}
    ids = set()
    for path in paths:
        features = json.loads(path.read_text())["features"]
        state_codes[features[0]["properties"]["id"][:2]] = path.stem
        ids.update(feature["properties"]["id"] for feature in features)

    age = {r["STATE"] + r["COUNTY"]: r for r in rows(source / "pep-age", encoding="latin-1") if r["YEAR"] == "7"}
    median_ages = {code: float(row["MEDIAN_AGE_TOT"]) for code, row in age.items() if code in ids}
    import openpyxl
    for path in (source / "state-age").glob("*.xlsx"):
        code = path.stem.rsplit("-", 1)[-1]
        workbook = openpyxl.load_workbook(path, read_only=True, data_only=True)
        median = next(row for row in workbook.active.values if row[0] == "Median age (years)")
        median_ages[state_codes[code]] = median[-3]
        workbook.close()

    population = {}
    state_totals = defaultdict(lambda: defaultdict(int))
    categories = {"white": "NHWA", "black": "NHBA", "indigenous": "NHIA", "asian": "NHAA",
                  "pacific": "NHNA", "multiracial": "NHTOM", "hispanic": "H"}
    for row in rows(source / "pep-race", encoding="latin-1"):
        if row["YEAR"] != "7" or row["AGEGRP"] != "0":
            continue
        code = row["STATE"] + row["COUNTY"]
        if code not in ids or code not in age:
            continue
        total = int(row["TOT_POP"])
        older = int(age[code]["AGE65PLUS_TOT"])
        adult = int(age[code]["AGE18PLUS_TOT"])
        counts = {key: int(row[f"{field}_MALE"]) + int(row[f"{field}_FEMALE"]) for key, field in categories.items()}
        counts.update(total=total, under18=total-adult, age18to64=adult-older, age65=older)
        for key, count in counts.items():
            state_totals[state_codes[code[:2]]][key] += count
        if total > 0:
            population[code] = percentages(counts)
    population.update({code: percentages(counts) for code, counts in state_totals.items() if counts["total"]})
    write(places / "median-ages.json", dict(sorted(median_ages.items())))

    incomes = {}
    for row in rows(source / "income", delimiter="|"):
        prefix, _, code = row["GEO_ID"].partition("US")
        if prefix == "0400000":
            code = state_codes.get(code)
        if code in ids or code in state_codes.values():
            value = int(row["B19013_E001"])
            if value >= 0:
                incomes[code] = {"estimate": value, "marginOfError": int(row["B19013_M001"]), "period": "2025"}
    stock = json.loads((places / "county-metrics.json").read_text())
    for code, record in stock["counties"].items():
        if code in incomes:
            record["housing"]["income"] = incomes[code]
    market_count = 0
    for row in rows(source / "zori"):
        if not row.get("StateCodeFIPS") or not row.get("MunicipalCodeFIPS"):
            continue
        code = row["StateCodeFIPS"].zfill(2) + row["MunicipalCodeFIPS"].zfill(3)
        if code in stock["counties"] and row.get("2026-10-31"):
            stock["counties"][code]["housing"]["marketRent"] = {"estimate": round(float(row["2026-10-31"])), "marginOfError": None}
            market_count += 1
    boroughs = {"Bronx": "36005", "Brooklyn": "36047", "Manhattan": "36061", "Queens": "36081", "Staten Island": "36085"}
    with ZipFile(source / "se.zip") as archive:
        with archive.open("medianAskingRent_All.csv") as sheet:
            for row in csv.DictReader(TextIOWrapper(sheet, encoding="utf-8-sig")):
                name = row["areaName"]
                if row["areaType"] == "borough" and name in boroughs and row.get("2026-11"):
                    stock["counties"][boroughs[name]]["askingRent"] = round(float(row["2026-11"]))
    write(places / "county-metrics.json", stock)
    for path in [*paths, args.geography / "states.geojson"]:
        collection = json.loads(path.read_text())
        for feature in collection["features"]:
            data = feature["properties"]
            code = data["id"]
            if code in population:
                data.update(demographics=population[code], demographicVintage="2025")
            if code in incomes and code in state_codes.values():
                data.setdefault("housing", {})["income"] = incomes[code]["estimate"]
        write(path, collection)
    returns = elections(source / "ctm-races.csv", source / "ctm-counties.json", source / "tx-official", ids)
    write(places / "elections-2026.json", returns)
    print(f"{market_count} market rents, {len(incomes)} recent incomes including states, {len(population)} population profiles")
    print({contest: (sum(len(code) == 2 for code in data), sum(len(code) == 5 for code in data)) for contest, data in returns.items()})


if __name__ == "__main__":
    main()
