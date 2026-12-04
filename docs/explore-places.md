# Explore Places

Open [Explore Places](https://tennesseekaplan.github.io/FindHousing/explore/) on GitHub Pages or run `npm run dev` and open `http://localhost:3000/explore/`. The map covers the 50 states and DC. Select Alaska or Hawaii from **Map region**. The town search uses nine towns across Washington, Oregon, and California. Try **Try the coastal search** to apply a five-mile Pacific coast limit, a ten-mile Catholic church limit, and a Republican county winner in 2024.

## Data in the pilot

- County geometry uses the 2025 Census cartographic boundaries at 1:5,000,000 scale. [Cartographic boundary files](https://www.census.gov/geographies/mapping-files/time-series/geo/cartographic-boundary.2025.html)
- The 2024 presidential layer uses county returns from MIT Election Data and Science Lab via Election Data. It groups candidate votes by five-digit county FIPS, calculates Republican and Democratic shares against total reported votes for the county, and shows them in the county popup and details, and leaves unmatched geography blank. [Election dataset](https://electiondata.dev/datasets/county-president/)
- County age and race or Hispanic origin shares use the 2020–2024 ACS 5-year estimates. Age comes from B01001. Race and Hispanic origin come from the mutually exclusive B03002 groups. Hispanic or Latino includes people of any race. Other race labels are non-Hispanic. [ACS downloads](https://www.census.gov/programs-surveys/acs/data/summary-file.2024.html)
- Housing and income use ACS B25077 (median owner-occupied home value), B25064 (median gross rent), and B19013 (median household income). The snapshot covers 3,144 county equivalents across the 50 states and DC and retains published margins of error. [ACS 2024 5-year table files](https://www2.census.gov/programs-surveys/acs/summary_file/2024/table-based-SF/data/5YRData/)
- The nine pilot counties have 2025 QCEW annual average employment for private employers across the published private industry sectors. Figures cover jobs by workplace county. Suppressed or absent sector counts appear as unavailable. [BLS QCEW downloads](https://www.bls.gov/cew/downloadable-data-files.htm)
- Church markers use mapped OpenStreetMap building coordinates, with source objects listed in `src/places/churches.json`. Outdoor markers use coordinates from their Wikipedia articles. The coastal search still uses sample distances. [OpenStreetMap attribution and licensing](https://www.openstreetmap.org/copyright)

The map fill shows either election results or one demographic share. The demographic ramp runs from dark for a lower share to light for a higher share. A neutral outline represents one housing or income measure. Its width increases across three fixed tiers around the 2020–2024 ACS national median. The default measure is gross rent. The overview shows state medians, and a state selection shows its county equivalents. A light boundary indicates an unavailable or disabled measure. Click a county, open **County details**, and expand **County demographics** to see the breakdown.

The search reads plain-language filters for the pilot states, 2024 county winners, county home value and rent limits, sample coastal and church distances, mapped church presence, and walkability sorting. **Parsed parameters** shows the filters that ran. Other terms are displayed as unapplied.

## Connect real sources

The browser fetches the state overview from `public/explore/place-geography/states.geojson` and loads one state file when you select a state. The West Coast town search uses `src/places/west-coast-counties.geojson`. Housing and jobs estimates are in `src/places/county-metrics.json`. Vite publishes the processed files to GitHub Pages with the app. Raw Census and election downloads live in the build workspace. Explore Places serves these read-only public snapshots without a database.

To regenerate the nationwide geography files, unpack the Census county shapefile and download the ACS B01001 and B03002 tables and the county election CSV linked above. Use the original ACS housing tables so the state medians use the same vintage as the county figures. Run the importer with Python and GDAL.

```sh
python scripts/build_place_geography.py --boundaries path/to/cb_2025_us_county_5m.shp \
  --age path/to/b01001.dat --race path/to/b03002.dat --elections path/to/election.csv \
  --acs-dir path/to/acs --output public/explore/place-geography
```

The importer reads state and county Census IDs as strings and preserves leading zeros. Election returns appear only when the source geography matches the map, so Alaska, Connecticut, and Hawaii have statewide results even where individual county equivalents have blank returns. The national overview uses a simplified state boundary layer generated from the county boundaries.

To rebuild the housing and jobs snapshot, download `acsdt5y2024-b25077.dat`, `acsdt5y2024-b25064.dat`, and `acsdt5y2024-b19013.dat` from the ACS table directory above. Place the annual BLS area slices in a separate directory as `{county_fips}.csv`. The URLs follow `https://data.bls.gov/cew/data/api/2025/a/area/{county_fips}.csv`. Use the pilot FIPS codes in `src/places/data.ts`, or include additional counties. Run the importer from the repo root using Python 3.11 or later.

```sh
python scripts/build_place_metrics.py --acs-dir path/to/acs --qcew-dir path/to/qcew --output src/places/county-metrics.json
```

The importer checks state coverage, duplicate rows, BLS vintage and ownership, and suppressed values. The output includes SHA-256 hashes for all source files.

The initial scope follows the workbook's ACS bulk and QCEW entries. The referenced `CODEX_IMPLEMENTATION.md` was not included with the workbook. Place-level ACS, current housing indices, the other workbook layers, and nationwide town search still need integration. Review Zillow’s redistribution terms before shipping research series in the public snapshot. Replace the prototype distances with computations using NOAA shoreline and verified feature data. [Zillow Research terms and data](https://www.zillow.com/research/data/) · [NOAA shoreline](https://www.fisheries.noaa.gov/inport/item/60812) · [OpenStreetMap extracts](https://download.geofabrik.de/north-america/us/)

Public downloads can be processed into versioned static snapshots. Map filtering, election shading, and comparison then run in the browser. A future shared town shortlist can use the same backend project as NYC Rentals with its own place identifiers. The pilot’s comparison selection is temporary. External provider credentials are unnecessary for this snapshot.

Explore Places has its own HTML entry and frontend bundle under `/explore/`. NYC Rentals has its own entry at the site root. Framework dependencies are shared at build time.

## Town photography

Pilot thumbnails are resized WebP copies of Wikimedia Commons files. Each card links to its original and shows the author and license. The license metadata in `src/places/photos.json` applies to the corresponding thumbnail in `public/place-photos`, including share-alike where specified.

For broader coverage, use a curated place-to-photo lookup keyed by Census place GEOID and Wikidata item. Use the Wikidata image property as a candidate and verify the Commons license and subject before publishing a thumbnail. The browser serves thumbnails from the site and only loads cards as needed. Places without a verified image can render a text-only card. [Wikidata image property](https://www.wikidata.org/wiki/Property:P18) · [Commons reuse](https://commons.wikimedia.org/wiki/Commons:Reusing_content_outside_Wikimedia)

## Walkability and local employment

The pilot uses the EPA National Walkability Index for the census block group containing each town's map anchor. The build-time lookup queried layer 0 of the EPA Walkability Index map service with the anchor as a WGS84 point and requested `GEOID10,NatWalkInd`. The stored values are in `src/places/walkability.json`. Scores are relative, on a 1–20 scale, and describe the anchor's block group. [EPA walkability index and data](https://www.epa.gov/smartgrowth/smart-location-mapping#walkability)

Place details summarize the three largest reported private industries in each pilot county. Expand **See employment by industry** for additional sectors and their share of private county jobs. Jobs counts are workplace estimates. The filters cover housing, place, geography, and county election results. Industry employment appears in the place details.

Verified drive times, accessible destination entrances, and shared place notes still need separate data and application work.
