# Data sources

The NYC frontend uses fictional listings, bundled illustrative photos, and a normalized listing interface. It can later read the same shape from a local API.

## Listing feeds

- RentCast documents active and inactive sale and rental records. The sample response includes address, coordinates, beds, baths, square footage, asking rent in the `price` field, status, dates, days on market, and listing history when available. Use a provider adapter and preserve missing fields. [Listing schema](https://developers.rentcast.io/reference/property-listings)
- RentCast documents 50 free monthly requests and an overage fee. It says it does not provide a hard cap. A future adapter can enforce the brief’s default cap of 45 requests per billing month, count attempts before sending requests, and reserve live calls for an explicit refresh. Confirm storage rights, billing settings, and acceptable overage exposure before enabling it. [RentCast billing](https://developers.rentcast.io/reference/billing-and-pricing)
- API.SH advertises a free monthly allowance alongside paid usage. Scavio advertises 50 signup credits and paid plans. Neither listing page establishes the right to store and reuse StreetEasy records for this project. Live StreetEasy access remains unverified. [API.SH](https://api.sh/streeteasy-api) · [Scavio](https://scavio.dev/streeteasy-api)
- NYC Open Data is a candidate for address and building enrichment. Check the terms and coverage of each chosen dataset before integrating it. [NYC Open Data](https://opendata.cityofnewyork.us/)

## Reference projects

- Rental Inbox extracts alerts and ranks merged listings on a map. Synthetic exported messages would let this project evaluate parsing without connecting an account. [Rental Inbox](https://github.com/osaidd/rental-inbox)
- Apartment Search combines CSV and other imports with geocoding and Leaflet commute layers. Its import and visualization separation is a useful pattern for adding manual import. [Apartment Search](https://github.com/dennycheck/apartment-search)
- NYC Apartments stores scraped listings in MySQL and compares them across neighborhoods and time. Its normalized storage and historical analysis inform the case for separate property, listing, and observation records. [NYC Apartments](https://github.com/james-s-roche/nyc-apartments)
- HomeHarvest returns structured property records from scraping. Its code is a reference for provider normalization. Source code availability does not establish rights to collect or store listing data. [HomeHarvest](https://github.com/ZacharyHampton/HomeHarvest)

## Demo assets

- Street tiles are credited to OpenStreetMap contributors. The app requests tiles as the map is viewed. [Attribution](https://www.openstreetmap.org/copyright) · [Tile policy](https://operations.osmfoundation.org/policies/tiles/)
- The offline layer simplifies NYC Department of City Planning borough boundaries distributed through NYC Maps. [Boundary source](https://github.com/dwillis/nyc-maps/blob/master/boroughs.geojson)
- The six apartment photos are illustrative. [Unsplash license](https://unsplash.com/license) · [Photo 1](https://images.unsplash.com/photo-1522708323590-d24dbb6b0267) · [Photo 2](https://images.unsplash.com/photo-1600210492486-724fe5c67fb0) · [Photo 3](https://images.unsplash.com/photo-1616486338812-3dadae4b4ace) · [Photo 4](https://images.unsplash.com/photo-1600607687920-4e2a09cf159d) · [Photo 5](https://images.unsplash.com/photo-1560448204-e02f11c3d0e2) · [Photo 6](https://images.unsplash.com/photo-1502672260266-1c1ef2d93688)

## Local RentCast adapter

The local adapter fetches active long-term listings by ZIP with one explicit request. It stores normalized ZIP results and retrieval times in SQLite. A separate by-ID request records the reported status and check time. The same request ledger covers both actions. Missing coordinates, property IDs, photos, bedroom and bathroom counts, neighborhood, and fee information remain unknown when unavailable. RentCast’s API terms permit storing API data for internal research and incorporating it into an application. The local cache remains outside the public deployment. [RentCast API terms](https://www.rentcast.io/terms-api) [Rental endpoint](https://developers.rentcast.io/reference/rental-listings-long-term)
