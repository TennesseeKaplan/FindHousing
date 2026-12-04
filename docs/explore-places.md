# Explore Places

Open [the West Coast pilot](https://tennesseekaplan.github.io/FindHousing/explore/) on GitHub Pages or run `npm run dev` and open `http://localhost:3000/explore/`. The pilot uses nine towns across Washington, Oregon, and California. Try **Try the coastal search** to apply a five-mile Pacific coast limit, a ten-mile Catholic church limit, a minimum of 500 county retail jobs, and a Republican county winner in 2024.

## Data in the pilot

- County geometry uses the 2025 Census cartographic boundaries at 1:5,000,000 scale. [Cartographic boundary files](https://www.census.gov/geographies/mapping-files/time-series/geo/cartographic-boundary.2025.html)
- The 2024 presidential layer uses county returns from MIT Election Data and Science Lab via Election Data. It groups candidate votes by five-digit county FIPS, calculates the winning party margin against reported candidate votes, and leaves unmatched geography blank. [Election dataset](https://electiondata.dev/datasets/county-president/)
- County age and race or Hispanic origin shares use the 2020–2024 ACS 5-year estimates. Age comes from B01001. Race and Hispanic origin come from the mutually exclusive B03002 groups. Hispanic or Latino includes people of any race. Other race labels are non-Hispanic. [ACS downloads](https://www.census.gov/programs-surveys/acs/data/summary-file.2024.html)
- Housing values, rent, income, industry counts, parish and outdoors markers, and distances are illustrative. They make the search testable before those imports are configured.

## Connect real sources

The two inputs are the county GeoJSON in `src/places/west-coast-counties.geojson` and the town-and-feature snapshot in `src/places/data.ts`. Keep the county FIPS as a string so leading zeros survive joins. Each town supplies its anchor coordinates and county FIPS. Join housing and income from Census and HUD, employment from county-level BLS QCEW, and use NOAA and open feature geometries to calculate distances from the town anchor. Preserve source periods, unavailable estimates, and straight-line units when replacing the fixtures. [HUD rent data](https://www.huduser.gov/portal/datasets/fmr.html) · [BLS QCEW](https://www.bls.gov/cew/downloadable-data-files.htm) · [NOAA shoreline](https://www.fisheries.noaa.gov/inport/item/60812) · [OpenStreetMap extracts](https://download.geofabrik.de/north-america/us/)

Public downloads can be processed into versioned static snapshots. Map filtering, election shading, and comparison then run in the browser. A future shared town shortlist can use the same backend project as NYC Rentals with its own place identifiers. The pilot’s comparison selection is temporary. External provider credentials are unnecessary for this snapshot.

Explore Places has its own HTML entry and frontend bundle under `/explore/`. NYC Rentals has its own entry at the site root. Framework dependencies are shared at build time.
