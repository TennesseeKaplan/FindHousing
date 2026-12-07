"""Fetch EPA block-group summaries and write population-weighted county scores."""
import argparse
import json
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from urllib.parse import urlencode
from urllib.request import urlopen

SOURCE = "https://geodata.epa.gov/arcgis/rest/services/OA/WalkabilityIndex/MapServer/0/query"
STATISTICS = [
    {"statisticType": "sum", "onStatisticField": "TotPop", "outStatisticFieldName": "population"},
    {"statisticType": "sum", "onStatisticField": "NatWalkInd * TotPop", "outStatisticFieldName": "weighted"},
]


def state_scores(state):
    params = {
        "f": "json", "where": f"STATEFP = '{state}' AND TotPop > 0 AND NatWalkInd BETWEEN 1 AND 20",
        "groupByFieldsForStatistics": "COUNTYFP", "outStatistics": json.dumps(STATISTICS), "returnGeometry": "false",
    }
    with urlopen(f"{SOURCE}?{urlencode(params)}", timeout=30) as response:
        data = json.load(response)
    if "features" not in data or data.get("exceededTransferLimit"):
        raise RuntimeError(f"Incomplete EPA results for state {state}: {data}")
    return {state + row["COUNTYFP"]: round(row["weighted"] / row["population"], 1)
            for feature in data["features"] if (row := feature["attributes"])["population"] > 0}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--counties", type=Path, required=True)
    parser.add_argument("--output", type=Path, required=True)
    args = parser.parse_args()
    ids = {row[0] for row in json.loads(args.counties.read_text())}
    with ThreadPoolExecutor(max_workers=5) as executor:
        scores = {code: score for state in executor.map(state_scores, sorted({code[:2] for code in ids}))
                  for code, score in state.items() if code in ids}
    args.output.write_text(json.dumps(scores, sort_keys=True, separators=(",", ":")) + "\n")
    print(f"Matched {len(scores)} of {len(ids)} county equivalents")


if __name__ == "__main__":
    main()
