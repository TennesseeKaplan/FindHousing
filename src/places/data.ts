import currentElections from './elections-2026.json';

export const industries = {
  retail: 'Retail trade',
  healthcare: 'Health care',
  manufacturing: 'Manufacturing',
  hospitality: 'Hospitality',
  mining: 'Mining, oil and gas',
  agriculture: 'Agriculture, forestry and fishing',
  utilities: 'Utilities',
  construction: 'Construction',
  wholesale: 'Wholesale trade',
  transportation: 'Transportation and warehousing',
  information: 'Information and media',
  finance: 'Finance and insurance',
  realEstate: 'Real estate and rental services',
  professional: 'Professional and technical services',
  management: 'Company management',
  administrative: 'Administrative and support services',
  education: 'Educational services',
  arts: 'Arts, entertainment and recreation',
  otherServices: 'Other services',
} as const;

export type Industry = keyof typeof industries;
export type Metric = 'home' | 'marketRent' | 'income';

export const metrics: Record<Metric, string> = {
  home: 'Median home value',
  marketRent: 'Monthly rent',
  income: 'Median household income',
};

export interface Observation {
  estimate: number | null;
  marginOfError: number | null;
  period?: string;
}

export interface CountyMetrics {
  housing: Partial<Record<Metric | 'rent', Observation>>;
  privateJobs?: Record<Industry | 'total', number | null>;
}

export interface MetricsSnapshot {
  acs: { period: string };
  qcew: { year: number };
  counties: Record<string, CountyMetrics>;
}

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
}

export const places: Place[] = [
  { id: 'brookings', name: 'Brookings', state: 'OR', county: 'Curry', countyId: '41015', coordinates: [42.0526, -124.2839], coastMiles: 1.2, parish: 'Star of the Sea', parishMiles: 1.1 },
  { id: 'coos-bay', name: 'Coos Bay', state: 'OR', county: 'Coos', countyId: '41011', coordinates: [43.3665, -124.2179], coastMiles: 4.8, parish: 'St. Monica Catholic Church', parishMiles: 0.4 },
  { id: 'crescent-city', name: 'Crescent City', state: 'CA', county: 'Del Norte', countyId: '06015', coordinates: [41.7558, -124.2026], coastMiles: 0.8, parish: 'St. Joseph Catholic Church', parishMiles: 0.9 },
  { id: 'eureka', name: 'Eureka', state: 'CA', county: 'Humboldt', countyId: '06023', coordinates: [40.8021, -124.1637], coastMiles: 3.6, parish: 'St. Bernard Catholic Church', parishMiles: 0.6 },
  { id: 'fort-bragg', name: 'Fort Bragg', state: 'CA', county: 'Mendocino', countyId: '06045', coordinates: [39.4457, -123.8053], coastMiles: 0.7, parish: 'Our Lady of Good Counsel', parishMiles: 0.5 },
  { id: 'newport', name: 'Newport', state: 'OR', county: 'Lincoln', countyId: '41041', coordinates: [44.6368, -124.0535], coastMiles: 0.6, parish: 'Sacred Heart Catholic Church', parishMiles: 0.7 },
  { id: 'astoria', name: 'Astoria', state: 'OR', county: 'Clatsop', countyId: '41007', coordinates: [46.1879, -123.8313], coastMiles: 9.2, parish: 'St. Mary, Star of the Sea', parishMiles: 0.5 },
  { id: 'aberdeen', name: 'Aberdeen', state: 'WA', county: 'Grays Harbor', countyId: '53027', coordinates: [46.9754, -123.8157], coastMiles: 15.8, parish: 'St. Mary Catholic Church', parishMiles: 0.8 },
  { id: 'port-angeles', name: 'Port Angeles', state: 'WA', county: 'Clallam', countyId: '53009', coordinates: [48.1181, -123.4307], coastMiles: 47, parish: 'Queen of Angels Catholic Church', parishMiles: 1.3 },
];

export type PoiType = 'outdoors' | 'church';
export const points: { name: string; description: string; type: PoiType; icon: string; coordinates: [number, number] }[] = [
  // Feature coordinates from the corresponding English Wikipedia articles.
  { name: 'Olympic National Park', description: 'Mountain, rainforest, and Pacific coastline in Washington’s Olympic Peninsula.', type: 'outdoors', icon: '▲', coordinates: [47.96916667, -123.49861111] },
  { name: 'Haystack Rock', description: 'Coastal sea stack off Cannon Beach, Oregon.', type: 'outdoors', icon: '≈', coordinates: [45.88444444, -123.96805556] },
  { name: 'Oregon Dunes National Recreation Area', description: 'A stretch of coastal sand dunes along central Oregon.', type: 'outdoors', icon: '▲', coordinates: [43.72416667, -124.1775] },
  { name: 'Crater Lake', description: 'A deep lake in a volcanic caldera in southern Oregon.', type: 'outdoors', icon: '≈', coordinates: [42.95, -122.1] },
  { name: 'Redwood National and State Parks', description: 'Coast redwood forests and Pacific shoreline in Northern California.', type: 'outdoors', icon: '▲', coordinates: [41.3, -124] },
  { name: 'Mendocino Headlands State Park', description: 'Coastal bluffs and trails around Mendocino, California.', type: 'outdoors', icon: '▲', coordinates: [39.30833333, -123.80555556] },
  { name: 'Mount Shasta', description: 'A volcanic peak in Northern California’s Cascade Range.', type: 'outdoors', icon: '▲', coordinates: [41.40919603, -122.19488836] },
];

export const nationalMedians: Partial<Record<Metric, number>> = { home: 332700, income: 84780 };
export const metricBreaks: Record<Metric, [number, number]> = { home: [285000, 385000], marketRent: [1500, 2300], income: [72000, 98000] };
export const ageBreaks = [35, 40, 45];
export const ageColors = ['#f6d77b', '#d8a67d', '#a26a82', '#562455'];
export const walkabilityBreaks = [6, 10, 14];
export const reverentMassSource = 'https://reverentcatholicmass.com/map';

export const nyCrimeSource = 'https://data.ny.gov/d/34dd-6g2j';
export const crimeSource = 'https://doi.org/10.5281/zenodo.24011321';
export const crimeBreaks = [200, 400, 700];
export const minimumCrimeCoverage = 90;

export function geographyLabel(geography: CountyProperties) {
  return geography.label ?? `${geography.name} County`;
}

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
export type DemographicLayer = Demographic | 'medianAge';

export interface CountyProperties {
  id: string;
  name: string;
  label?: string;
  housing?: Partial<Record<Metric, number>>;
  crime?: { rate: number; coverage: number; source?: never } | { rate: number; source: 'ny-dcjs'; coverage?: never };
  state?: string;
  winner?: 'Republican' | 'Democratic';
  margin?: number;
  voteShares?: { republican: number; democratic: number };
  demographics?: Partial<Record<Demographic, number>>;
  demographicVintage?: string;
}

export const electionContests = {
  senate2026: '2026 U.S. Senate', governor2026: '2026 governor', president2024: '2024 presidential vote',
} as const;
export type ElectionContest = keyof typeof electionContests;
export const election2026Source = 'https://callthemap.com/results';
export const texasElectionSource = 'https://electionresults.sos.state.tx.us/results.html';
export const civicElectionSource = 'https://civicapi.org/';
export const election2024Source = 'https://doi.org/10.7910/DVN/VOQCHQ';
export const populationSource = 'https://www.census.gov/data/tables/time-series/demo/popest/2020s-counties-detail.html';
export const marketRentSource = 'https://www.zillow.com/research/market-data/';
export const censusRentSource = 'https://data.census.gov/table/ACSDT5Y2024.B25064';
export const rentColors = { zillow: '#141414', acs: '#1555ac' } as const;
export const rentLabels = { zillow: 'Zillow ZORI · Oct 2026', acs: 'Census rent paid · 2020–2024' } as const;
export const rentSources = { zillow: marketRentSource, acs: censusRentSource } as const;

// Use one rent figure for map patterns, county cards, and filtering.
export function selectedRent(housing?: CountyMetrics['housing']) {
  const market = housing?.marketRent?.estimate;
  if (market != null) return { estimate: market, kind: 'zillow' as const };
  const paid = housing?.rent?.estimate;
  return paid == null ? undefined : { estimate: paid, kind: 'acs' as const };
}

export const currentIncomeSource = 'https://www.census.gov/programs-surveys/acs/news/data-releases/2025/release.html';

type ElectionResult = {
  winner?: string | null;
  margin?: number;
  voteShares?: { republican: number; democratic: number };
  status?: string;
};
const electionData: Record<Exclude<ElectionContest, 'president2024'>, Record<string, number[]>> = currentElections;
const parties = [undefined, 'Democratic', 'Republican', 'Other'];
const statuses = [undefined, 'official', 'final', 'called', 'yes', 'no'];

export function electionFor(contest: ElectionContest, geography: CountyProperties): ElectionResult | undefined {
  if (contest === 'president2024') return geography;
  const result = electionData[contest][geography.id];
  if (!result) return undefined;
  const [party, margin, democratic, republican, status] = result;
  return { winner: parties[party], margin, voteShares: { democratic, republican }, status: statuses[status] };
}

export function currentElectionWinner(contest: Exclude<ElectionContest, 'president2024'>, id: string) {
  return parties[electionData[contest][id]?.[0] ?? 0];
}

export function electionStatus(status?: string) {
  if (status === 'official') return 'Official state returns';
  if (status === 'final') return 'Listed as final';
  if (status === 'called') return 'Race called';
  if (status === 'yes') return 'Reporting marked complete';
  if (status === 'no') return 'Reporting incomplete';
  return 'Reporting status unavailable';
}

export function reportableCrime(county: CountyProperties) {
  const crime = county.crime;
  return crime && (crime.source === 'ny-dcjs' || (crime.coverage ?? 0) >= minimumCrimeCoverage) ? crime : undefined;
}

export interface Search {
  state: string;
  coast: string;
  church: string;
  mappedChurch: string;
  home: string;
  lean: string;
  rent: string;
}

export const emptySearch: Search = {
  state: '', coast: '', church: '', mappedChurch: '', home: '', lean: '', rent: '',
};
