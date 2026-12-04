# FindHousing

FindHousing is a local tool for finding and shortlisting NYC rentals. The first milestone uses 12 fictional listings across the five boroughs. A separate nationwide purchase search is planned.

## Run locally

Use Node.js 24 and run these commands from the repository root in PowerShell or a terminal.

```sh
npm ci
npm run dev
```

Open [FindHousing](http://localhost:3000). Search by neighborhood, borough, or address, then filter by rent, bedroom count, or broker fee. Click a price pin to highlight its listing. Open a listing address for details, or click the heart to add it to **Saved Properties**.

The app runs without credentials. Saves stay in the current browser. The street map uses OpenStreetMap when tiles are available and falls back to bundled borough outlines when offline.

## Build and verify

```sh
npm run build
npm run preview
```

Stop the development server before starting the preview on the same port. The build type-checks the React frontend and writes the static app to `dist/`.

The frontend reads a normalized rental fixture in `src/listings.ts`. The [data source notes](docs/data-sources.md) record what the initial provider research found and what needs verification before connecting live listings.
