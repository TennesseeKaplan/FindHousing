# FindHousing

FindHousing has two apps. NYC Rentals lets invited users share a shortlist of New York City rentals. Explore Places compares housing and local conditions across U.S. counties.

## Run locally

Use Node.js 24 and run these commands from the repository root in PowerShell or a terminal.

```sh
npm ci
npm run dev
```

Open [FindHousing](http://localhost:3000). Search by neighborhood, borough, or address, then filter by rent, bedroom count, or broker fee. Click a price pin to highlight its listing. Open any part of a listing card for details, or click the heart to add it to **Saved Properties** when using the invite.

The app runs without credentials. Saved Properties syncs across invited browsers. The street map uses OpenStreetMap when tiles are available and falls back to bundled borough outlines when offline.

## Build and verify

```sh
npm run build
npm run preview
```

Stop the development server before starting the preview on the same port. The build type-checks the React frontend and writes the static app to `dist/`.

Blueprint supplies the search controls, listing cards, and dialogs. Leaflet renders the map. The frontend reads a normalized rental fixture in `src/listings.ts`. The [data source notes](docs/data-sources.md) record what the initial provider research found and what needs verification before connecting live listings.


## Explore U.S. counties

Open [Explore Places](https://tennesseekaplan.github.io/FindHousing/explore/) or visit [the local map](http://localhost:3000/explore/) after starting the dev server. Select a state on the map or search for a county in the side panel. **Reset to U.S.** returns to the country overview. On phones, the bottom toolbar opens Search and Layers. Tap a county for its rent summary, then swipe the sheet up or choose **Full details**.

Use **Narrow Your Search** to combine election winner, income, housing costs, reported violent crime, and mapped point counts. Matching counties highlight nationwide. **Back to Results** returns to the filtered overview, and **Clear Filters** restores regular browsing. The **Layers → Sources** tab lists the datasets and vintages.

The rent layer and county cards prefer October 2026 Zillow market rent and use 2020–2024 Census rent paid where Zillow is unavailable. Black and blue dots identify Zillow and Census figures respectively. Income uses the 2025 ACS 1-year release where available and the 2020–2024 ACS elsewhere. Demographics use Census Vintage 2025. The election picker separates the 2026 Senate and governor races from the 2024 presidential vote.

Use **Layers** to show election results, race or median age, housing and income dots, reported violent crime, walkability, outdoor places, or churches. Crime and walkability are visible at the national and county zooms. The crime hatches show reported offenses per 100,000. The national series uses 2025 reports. Purple hatches identify the five NYC borough rates from New York State’s 2024 release. Both sources use the same crime toggle. Counties with less than 90% reporting coverage have no crime hatch. Reverent Catholic Mass provides the curated Catholic church locations. Check the linked search for current information. Walkability uses green diagonal hatches with closer lines for higher EPA scores. Church markers appear nationwide and group when zoomed out. Panning across a state line at regional zoom loads the new state. County details show the population-weighted score where available.

USGS National Map tiles supply coastlines, relief, vegetation, rivers, and streams as you zoom. GitHub Pages serves state-sized county and point files from the repository. Point files load at closer zooms and are reused for the session. Explore Places needs no account, Supabase connection, or paid API. [Sources and rebuild instructions](docs/explore-places.md)

## Fetch real NYC rentals locally

1. Copy `.env.example` to `.env` and set `RENTCAST_API_KEY` to your RentCast API key. Keep the key in that local file. Set `RENTCAST_ENABLE_LIVE=1` when you are ready to make live requests.
2. Run `npm run api` in one terminal and `npm run dev` in another.
3. Open [FindHousing](http://localhost:3000), choose **Data Sources**, enter a NYC ZIP code, and click **Fetch live rentals**.

The backend returns up to 50 active RentCast rentals for one ZIP per fetch. It stores retrieved ZIP results and their retrieval times in the local SQLite database, along with request attempts. **Load cached rentals** reads those results without using RentCast. **Check availability** in a live listing’s details uses one request and records the reported status and check time. A rental missing from a later ZIP batch keeps its earlier observation. A ZIP fetch or individual availability check only runs when requested. The default limit is 45 attempts in any rolling 31-day window. Set `RENTCAST_REQUEST_LIMIT` to a lower number if other tools use the same RentCast account. RentCast can charge for account usage above its plan allowance, including calls made outside FindHousing.

GitHub Pages serves the demo. Live fetches use the local API and require an active RentCast key. The API key and usage database stay outside Git.

## Save and share apartments

Open the FindHousing shortlist invite, then choose **Save apartment** in a demo listing’s details or tap its heart. **Saved Properties** shows the list and lets you copy the invite. Anyone with that invite can add or remove demo listings. Edits sync while the app is open. Use the refresh button to check immediately.

The database stores demo listing IDs and checks the invite against a server-side hash. Previously saved demo apartments move into the shared list when that browser opens the invite.
