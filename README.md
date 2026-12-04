# FindHousing

FindHousing is a local tool for finding and shortlisting NYC rentals. The first milestone uses 12 fictional listings across the five boroughs. A separate nationwide purchase search is planned.

## Run locally

Use Node.js 24 and run these commands from the repository root in PowerShell or a terminal.

```sh
npm ci
npm run dev
```

Open [FindHousing](http://localhost:3000). Search by neighborhood, borough, or address, then filter by rent, bedroom count, or broker fee. Click a price pin to highlight its listing. Open any part of a listing card for details, or click the heart to add it to **Saved Properties**.

The app runs without credentials. Saves stay in the current browser. The street map uses OpenStreetMap when tiles are available and falls back to bundled borough outlines when offline.

## Build and verify

```sh
npm run build
npm run preview
```

Stop the development server before starting the preview on the same port. The build type-checks the React frontend and writes the static app to `dist/`.

Blueprint supplies the search controls, listing cards, and dialogs. Leaflet renders the map. The frontend reads a normalized rental fixture in `src/listings.ts`. The [data source notes](docs/data-sources.md) record what the initial provider research found and what needs verification before connecting live listings.

## Fetch real NYC rentals locally

1. Copy `.env.example` to `.env` and set `RENTCAST_API_KEY` to your RentCast API key. Keep the key in that local file. Set `RENTCAST_ENABLE_LIVE=1` when you are ready to make live requests.
2. Run `npm run api` in one terminal and `npm run dev` in another.
3. Open [FindHousing](http://localhost:3000), choose **Data Sources**, enter a NYC ZIP code, and click **Fetch live rentals**.

The backend returns up to 50 active RentCast rentals for one ZIP per fetch. It keeps responses in memory for 15 minutes and counts attempted requests in a local SQLite database. The default limit is 45 attempts in any rolling 31-day window. Set `RENTCAST_REQUEST_LIMIT` to a lower number if other tools use the same RentCast account. RentCast can charge for account usage above its plan allowance, including calls made outside FindHousing.

GitHub Pages serves the demo. Live fetches use the local API and require an active RentCast key. The API key and usage database stay outside Git.

## Share a shortlist

Open the FindHousing shortlist invite, then choose **Save to Shared** in a demo listing’s details. **Shared** shows the list and lets you copy the invite. Anyone with that invite can add or remove demo listings. Edits sync while the app is open. Use the refresh button to check immediately.

The database stores demo listing IDs and checks the invite against a server-side hash. The existing personal **Saved Properties** list stays in the browser.
