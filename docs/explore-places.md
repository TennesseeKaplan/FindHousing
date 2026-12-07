# Explore Places

Open [Explore Places](https://tennesseekaplan.github.io/FindHousing/explore/) on GitHub Pages or run `npm run dev` and open `http://localhost:3000/explore/`. Use the map or the county search to navigate. **Reset to U.S.** returns to the national view. Use **Map region** to select Alaska or Hawaii.

**Narrow your search** intersects selected county criteria. Missing crime and housing figures cannot satisfy an active limit. The map filters against the same rates and publicly mapped point counts shown in the data sources. Open **Layers → Sources** for links and vintages.

## Map data

- The USGS Topo basemap loads terrain, land cover, and hydrography tiles at the current zoom. The National Map serves the tiles without an API key. [USGS The National Map](https://www.usgs.gov/programs/national-geospatial-program/national-map)

- Boundaries are the 2025 Census county cartographic files at 1:5,000,000 scale. The national overview uses simplified state outlines derived from those counties. [Census boundaries](https://www.census.gov/geographies/mapping-files/time-series/geo/cartographic-boundary.2025.html)
- County and state map fills use 2024 presidential returns from the MIT Election Data and Science Lab or 2020–2024 ACS age and race or Hispanic origin shares from B01001 and B03002. The median-age layer uses ACS B01002 at the state and county levels, with bands at ages 35, 40, and 45 around the national median of 38.9. The election layer is labeled by contest and year. Election returns with unmatched geography remain blank. [Election returns](https://doi.org/10.7910/DVN/VOQCHQ) · [ACS tables](https://www.census.gov/programs-surveys/acs/data/summary-file.2024.html)
- Housing and income use ACS B25077 for median owner-occupied home value, B25064 for median gross rent, and B19013 for median household income. The county snapshot retains published margins of error. At closer zoom, denser dots mark higher values. Local employment is available where QCEW private industry figures have been imported. [ACS bulk tables](https://www2.census.gov/programs-surveys/acs/summary_file/2024/table-based-SF/data/5YRData/) · [BLS QCEW](https://www.bls.gov/cew/downloadable-data-files.htm)
- Violent crime figures use 2025 FBI UCR offense reports compiled by Probative Growth, version 2.1.0, adapted under CC BY 4.0. Rates are offenses per 100,000 residents served by reporting agencies. The app displays rates where agency coverage reaches 90% and uses red crosshatches of increasing density at 200, 400, and 700. Agencies are assigned to their headquarters county, and the underlying rates reflect the months agencies reported. [Data and methodology](https://doi.org/10.5281/zenodo.24011321) · [License](https://creativecommons.org/licenses/by/4.0/)
- The five New York City boroughs use official 2024 New York State Division of Criminal Justice Services violent crime rates for county records missing from the national series. Purple hatches identify these borough rates under the same crime toggle. These rates use the borough population. [NY State DCJS county rates](https://data.ny.gov/d/34dd-6g2j)
- Walkability is a population-weighted county average of the EPA National Walkability Index for populated block groups. The 2021 index is on a 1–20 scale. A green grid uses closer lines as the score rises. It sits below the housing dots and crime hatches. County averages can obscure walkable neighborhoods and use the EPA source geography. [EPA walkability data](https://www.epa.gov/smartgrowth/smart-location-mapping#walkability)
- Outdoor locations come from the USGS Domestic Names file. Parks and trails come from the August 2021 GNIS archive. Point files load at close zoom and are reused during the session. On phones, closely spaced points open as a list. [USGS GNIS downloads](https://www.usgs.gov/us-board-on-geographic-names/download-gnis-data)
- Reverent Catholic Mass provides the curated Catholic church layer. The build stores public location names and coordinates with permission and matches them to counties for the church-count filter. Coverage reflects the directory. A small nationwide file lets the church layer show grouped markers across state lines at overview zoom. [Reverent Catholic Mass map](https://reverentcatholicmass.com/map)

## Storage and rebuilds

GitHub Pages serves the processed data as static files. The state overview and county files are under `public/explore/place-geography`. Point files are under `public/explore/place-points`. Housing and jobs are in `src/places/county-metrics.json` and county search reads `src/places/county-index.json`. Raw downloads stay in the build workspace. The simplified national county file loads when crime or walkability is enabled. State views use the detailed county boundaries. The app uses public USGS tiles for the terrain view. County statistics and points load from the GitHub Pages files, with no Supabase connection.

Use Python 3.11 and GDAL with its Python bindings. Save the authorized Reverent Catholic Mass map HTML as a build input. Unpack the Census county shapefile and download the ACS tables, election returns, GNIS texts as ZIPs, and both crime CSVs from the sources above.

```sh
python scripts/build_place_geography.py --boundaries path/to/cb_2025_us_county_5m.shp \
  --age path/to/b01001.dat --race path/to/b03002.dat --elections path/to/election.csv \
  --acs-dir path/to/acs --output public/explore/place-geography

python scripts/build_place_layers.py --names path/to/DomesticNames_National_Text.zip \
  --archive path/to/NationalFile.zip --crime path/to/crime-data.csv \
  --crime-values path/to/crime-data-values.csv --ny-crime path/to/ny-rates.csv \
  --geography public/explore/place-geography \
  --points public/explore/place-points --index src/places/county-index.json \
  --facets src/places/county-facets.json

python scripts/build_reverent_churches.py --html path/to/reverent-map.html \
  --geography public/explore/place-geography --points public/explore/place-points \
  --facets src/places/county-facets.json

python scripts/build_place_overview.py --geography public/explore/place-geography \
  --median-age path/to/acsdt5y2024-b01002.dat --age-output src/places/median-ages.json

python scripts/build_county_walkability.py --counties src/places/county-index.json \
  --output src/places/county-walkability.json

python scripts/build_place_metrics.py --acs-dir path/to/acs --qcew-dir path/to/qcew \
  --output src/places/county-metrics.json
```

Save the original ACS housing files as `acsdt5y2024-b25077.dat`, `acsdt5y2024-b25064.dat`, and `acsdt5y2024-b19013.dat`. Save QCEW annual area slices as `{county_fips}.csv`. The area slice URL format is `https://data.bls.gov/cew/data/api/2025/a/area/{county_fips}.csv`.
