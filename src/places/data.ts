export const industries = {
  retail: 'Retail trade',
  healthcare: 'Health care',
  manufacturing: 'Manufacturing',
  hospitality: 'Hospitality',
  mining: 'Mining',
} as const;

export type Industry = keyof typeof industries;
export type Metric = 'home' | 'rent' | 'income';

export const metrics: Record<Metric, string> = {
  home: 'Median home value',
  rent: 'Median rent',
  income: 'Median household income',
};

export interface Place {
  id: string;
  name: string;
  state: 'WA' | 'OR' | 'CA';
  county: string;
  countyId: string;
  coordinates: [number, number];
  coastMiles: number;
  parish: string;
  parishMiles: number;
  home: number;
  rent: number;
  income: number;
  jobs: Record<Industry, number>;
}

export const places: Place[] = [
  { id: 'brookings', name: 'Brookings', state: 'OR', county: 'Curry', countyId: '41015', coordinates: [42.0526, -124.2839], coastMiles: 1.2, parish: 'Star of the Sea', parishMiles: 1.1, home: 435000, rent: 1270, income: 62000, jobs: { retail: 1380, healthcare: 1550, manufacturing: 340, hospitality: 910, mining: 30 } },
  { id: 'coos-bay', name: 'Coos Bay', state: 'OR', county: 'Coos', countyId: '41011', coordinates: [43.3665, -124.2179], coastMiles: 4.8, parish: 'St. Monica Catholic Church', parishMiles: 0.4, home: 330000, rent: 1170, income: 58000, jobs: { retail: 3850, healthcare: 3640, manufacturing: 1270, hospitality: 2210, mining: 110 } },
  { id: 'crescent-city', name: 'Crescent City', state: 'CA', county: 'Del Norte', countyId: '06015', coordinates: [41.7558, -124.2026], coastMiles: 0.8, parish: 'St. Joseph Catholic Church', parishMiles: 0.9, home: 358000, rent: 1200, income: 56000, jobs: { retail: 1220, healthcare: 1740, manufacturing: 320, hospitality: 1060, mining: 15 } },
  { id: 'eureka', name: 'Eureka', state: 'CA', county: 'Humboldt', countyId: '06023', coordinates: [40.8021, -124.1637], coastMiles: 3.6, parish: 'St. Bernard Catholic Church', parishMiles: 0.6, home: 422000, rent: 1340, income: 65000, jobs: { retail: 6080, healthcare: 7450, manufacturing: 2240, hospitality: 3850, mining: 95 } },
  { id: 'fort-bragg', name: 'Fort Bragg', state: 'CA', county: 'Mendocino', countyId: '06045', coordinates: [39.4457, -123.8053], coastMiles: 0.7, parish: 'Our Lady of Good Counsel', parishMiles: 0.5, home: 549000, rent: 1580, income: 67100, jobs: { retail: 4120, healthcare: 4860, manufacturing: 1650, hospitality: 2540, mining: 140 } },
  { id: 'newport', name: 'Newport', state: 'OR', county: 'Lincoln', countyId: '41041', coordinates: [44.6368, -124.0535], coastMiles: 0.6, parish: 'Sacred Heart Catholic Church', parishMiles: 0.7, home: 475000, rent: 1420, income: 64600, jobs: { retail: 2890, healthcare: 1950, manufacturing: 780, hospitality: 3290, mining: 45 } },
  { id: 'astoria', name: 'Astoria', state: 'OR', county: 'Clatsop', countyId: '41007', coordinates: [46.1879, -123.8313], coastMiles: 9.2, parish: 'St. Mary, Star of the Sea', parishMiles: 0.5, home: 460000, rent: 1360, income: 66800, jobs: { retail: 2570, healthcare: 1840, manufacturing: 1010, hospitality: 3110, mining: 35 } },
  { id: 'aberdeen', name: 'Aberdeen', state: 'WA', county: 'Grays Harbor', countyId: '53027', coordinates: [46.9754, -123.8157], coastMiles: 15.8, parish: 'St. Mary Catholic Church', parishMiles: 0.8, home: 282000, rent: 1090, income: 55300, jobs: { retail: 3480, healthcare: 3620, manufacturing: 1930, hospitality: 2420, mining: 48 } },
  { id: 'port-angeles', name: 'Port Angeles', state: 'WA', county: 'Clallam', countyId: '53009', coordinates: [48.1181, -123.4307], coastMiles: 47, parish: 'Queen of Angels Catholic Church', parishMiles: 1.3, home: 438000, rent: 1290, income: 65400, jobs: { retail: 4330, healthcare: 4180, manufacturing: 1420, hospitality: 2740, mining: 40 } },
];

export type PoiType = 'outdoors' | 'church';
export const points: { name: string; type: PoiType; icon: string; coordinates: [number, number] }[] = [
  { name: 'Olympic National Park', type: 'outdoors', icon: '▲', coordinates: [47.8, -123.6] },
  { name: 'Cannon Beach', type: 'outdoors', icon: '≈', coordinates: [45.885, -123.967] },
  { name: 'Pacific City beach', type: 'outdoors', icon: '≈', coordinates: [45.205, -123.967] },
  { name: 'Oregon Dunes', type: 'outdoors', icon: '▲', coordinates: [43.705, -124.139] },
  { name: 'Crater Lake', type: 'outdoors', icon: '≈', coordinates: [42.944, -122.11] },
  { name: 'Redwood National and State Parks', type: 'outdoors', icon: '▲', coordinates: [41.32, -124.034] },
  { name: 'Mendocino Headlands', type: 'outdoors', icon: '▲', coordinates: [39.305, -123.805] },
  { name: 'Mount Shasta', type: 'outdoors', icon: '▲', coordinates: [41.41, -122.195] },
];

export const demographics = {
  under18: 'Under 18',
  age18to64: 'Age 18–64',
  age65: 'Age 65+',
  hispanic: 'Hispanic or Latino (any race)',
  white: 'White alone (non-Hispanic)',
  black: 'Black alone (non-Hispanic)',
  indigenous: 'American Indian or Alaska Native alone (non-Hispanic)',
  asian: 'Asian alone (non-Hispanic)',
  pacific: 'Native Hawaiian or Pacific Islander alone (non-Hispanic)',
  other: 'Other race alone (non-Hispanic)',
  multiracial: 'Two or more races (non-Hispanic)',
} as const;
export type Demographic = keyof typeof demographics;

export interface CountyProperties {
  id: string;
  name: string;
  winner?: 'Republican' | 'Democratic';
  margin?: number;
  demographics?: Record<Demographic, number>;
}

export interface Search {
  state: string;
  coast: string;
  church: string;
  industry: Industry;
  jobs: string;
  lean: string;
  rent: string;
}

export const emptySearch: Search = {
  state: '', coast: '', church: '', industry: 'retail', jobs: '', lean: '', rent: '',
};

export const coastalSearch: Search = {
  ...emptySearch, coast: '5', church: '10', jobs: '500', lean: 'Republican',
};
