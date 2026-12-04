export interface RentalListing {
  id: string;
  propertyId: string | null;
  type: 'rent';
  source: 'demo' | 'rentcast';
  address: string;
  neighborhood: string | null;
  borough: string;
  coordinates: [number, number] | null;
  rent: number;
  bedrooms: number | null;
  bathrooms: number | null;
  squareFeet: number | null;
  noFee: boolean | null;
  photo: string | null;
  observedAt?: string;
  checkedAt?: string;
  availability?: 'active' | 'inactive' | 'unknown';
}

const samples: (Omit<RentalListing, 'type' | 'source' | 'propertyId' | 'photo'> & { photo: string })[] = [
  { id: 'a', address: '18 Wythe Avenue #4B', neighborhood: 'Williamsburg', borough: 'Brooklyn', coordinates: [40.719, -73.961], rent: 3450, bedrooms: 1, bathrooms: 1, squareFeet: 680, noFee: true, photo: '0' },
  { id: 'b', address: '214 Carlton Avenue #2', neighborhood: 'Fort Greene', borough: 'Brooklyn', coordinates: [40.688, -73.971], rent: 3850, bedrooms: 2, bathrooms: 1, squareFeet: 840, noFee: true, photo: '1' },
  { id: 'c', address: '45 West 73rd Street #5A', neighborhood: 'Upper West Side', borough: 'Manhattan', coordinates: [40.778, -73.978], rent: 3200, bedrooms: 1, bathrooms: 1, squareFeet: 595, noFee: false, photo: '2' },
  { id: 'd', address: '27-18 41st Avenue #8C', neighborhood: 'Long Island City', borough: 'Queens', coordinates: [40.751, -73.938], rent: 2950, bedrooms: 0, bathrooms: 1, squareFeet: 485, noFee: true, photo: '3' },
  { id: 'e', address: '66 East 7th Street #3', neighborhood: 'East Village', borough: 'Manhattan', coordinates: [40.727, -73.986], rent: 3650, bedrooms: 1, bathrooms: 1, squareFeet: null, noFee: false, photo: '4' },
  { id: 'f', address: '35-09 30th Avenue #4', neighborhood: 'Astoria', borough: 'Queens', coordinates: [40.766, -73.916], rent: 2750, bedrooms: 2, bathrooms: 1, squareFeet: 755, noFee: true, photo: '5' },
  { id: 'g', address: '142 West 121st Street #2', neighborhood: 'Harlem', borough: 'Manhattan', coordinates: [40.807, -73.951], rent: 3050, bedrooms: 2, bathrooms: 1, squareFeet: 810, noFee: true, photo: '2' },
  { id: 'h', address: '87 Prospect Park West #3F', neighborhood: 'Park Slope', borough: 'Brooklyn', coordinates: [40.666, -73.975], rent: 4250, bedrooms: 2, bathrooms: 2, squareFeet: 960, noFee: false, photo: '3' },
  { id: 'i', address: '328 Alexander Avenue #3A', neighborhood: 'Mott Haven', borough: 'Bronx', coordinates: [40.81, -73.921], rent: 2450, bedrooms: 1, bathrooms: 1, squareFeet: 630, noFee: true, photo: '4' },
  { id: 'j', address: '58 Bay Street Landing #5', neighborhood: 'St. George', borough: 'Staten Island', coordinates: [40.637, -74.075], rent: 2350, bedrooms: 1, bathrooms: 1, squareFeet: 690, noFee: true, photo: '5' },
  { id: 'k', address: '108 Franklin Street #2R', neighborhood: 'Greenpoint', borough: 'Brooklyn', coordinates: [40.733, -73.958], rent: 3600, bedrooms: 1, bathrooms: 1, squareFeet: 720, noFee: false, photo: '1' },
  { id: 'l', address: '19 West 20th Street #6', neighborhood: 'Flatiron', borough: 'Manhattan', coordinates: [40.74, -73.992], rent: 5100, bedrooms: 3, bathrooms: 2, squareFeet: 1200, noFee: false, photo: '0' },
];

export const listings: RentalListing[] = samples.map(({ photo, ...sample }) => ({
  ...sample,
  propertyId: `property-${sample.id}`,
  type: 'rent',
  source: 'demo',
  photo: `${import.meta.env.BASE_URL}photos/${photo}.jpg`,
}));

export const dollars = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  maximumFractionDigits: 0,
});
