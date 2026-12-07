import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { flushSync } from 'react-dom';
import { Button, Callout, Dialog, DialogBody, HTMLSelect, InputGroup } from '@blueprintjs/core';
import { Icon } from '../icons';
import metricsUrl from './county-metrics.json?url';
import countyIndex from './county-index.json';
import rawFacets from './county-facets.json';
import walkability from './county-walkability.json';
import medianAges from './median-ages.json';
import { civicElectionSource, crimeSource, currentElectionWinner, currentIncomeSource, demographics, election2024Source, election2026Source, electionContests, electionFor, electionStatus, geographyLabel, industries, marketRentSource, metrics, minimumCrimeCoverage, nyCrimeSource, populationSource, reportableCrime, streetEasySource } from './data';
import type { CountyMetrics, CountyProperties, Demographic, DemographicLayer, ElectionContest, Industry, Metric, MetricsSnapshot } from './data';
import { PlacesMap } from './PlacesMap';
import type { CountyCollection, MapFocus, MapLayers } from './PlacesMap';
import { MapLegend } from './MapLegend';
import './places.css';

const money = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
const walkabilitySource = 'https://www.epa.gov/smartgrowth/smart-location-mapping#walkability';
const countyWalkability: Record<string, number> = walkability;
const medianAge: Record<string, number> = medianAges;
const censusSource = 'https://www.census.gov/programs-surveys/acs/data/summary-file.2024.html';
const initialLayers: MapLayers = {
  election: true, metrics: true, outdoors: true, churches: false, demographics: false, crime: false, walkability: false,
};

const facets: Record<string, { winner: string | null; crime: number | null; churches: number; outdoors: number }> = rawFacets;
const filterDefaults = { contest: 'senate2026' as ElectionContest, winner: '', marketRent: 6000, income: 0, rent: 5000, home: 1500000, crime: 2000, churches: 0, outdoors: 0 };
type CountyFilters = typeof filterDefaults;
const numberFilters = [
  { key: 'income', label: 'Minimum median household income', min: 0, max: 200000, step: 5000, money: true },
  { key: 'marketRent', label: 'Maximum typical market rent', min: 0, max: 6000, step: 100, money: true },
  { key: 'rent', label: 'Maximum median monthly rent paid', min: 0, max: 5000, step: 100, money: true },
  { key: 'home', label: 'Maximum median home value', min: 0, max: 1500000, step: 25000, money: true },
  { key: 'crime', label: 'Maximum reported violent offenses per 100,000', min: 0, max: 2000, step: 25, money: false },
  { key: 'churches', label: 'Minimum mapped Catholic churches', min: 0, max: 25, step: 1, money: false },
  { key: 'outdoors', label: 'Minimum mapped outdoor places', min: 0, max: 50, step: 1, money: false },
] as const;
const formatFilter = (value: number, currency: boolean) => currency ? money.format(value) : value.toLocaleString();
const isRestricted = (filters: CountyFilters) => Object.keys(filterDefaults).some(key => key !== 'contest' && filters[key as keyof CountyFilters] !== filterDefaults[key as keyof CountyFilters]);

function Source({ href, children }: { href: string; children: string }) {
  return <a href={href} target="_blank" rel="noreferrer" className="places-source">{children}</a>;
}

function Facts({ county }: { county?: CountyMetrics }) {
  return <dl className="place-facts">
    {(Object.keys(metrics) as Metric[]).map(metric => {
      const observation = county?.housing[metric];
      return <div key={metric}>
        <dt>{metrics[metric]}</dt>
        <dd>{observation?.estimate == null ? 'Unavailable' : money.format(observation.estimate)}</dd>
        {observation?.estimate != null &&
          <small><Source href={metric === 'marketRent' ? marketRentSource : observation.period ? currentIncomeSource : censusSource}>
            {metric === 'marketRent' ? 'Zillow ZORI · Oct 2026' : observation.period ? 'ACS 2025 · 1-year' : 'ACS 2020–2024 · 5-year'}
          </Source></small>}
      </div>;
    })}
  </dl>;
}

async function loadJson<T>(url: string, signal: AbortSignal): Promise<T> {
  const response = await fetch(url, { signal });
  if (!response.ok) throw new Error(`Could not load map data (${response.status})`);
  return response.json();
}

const mobileQuery = '(max-width: 750px)';
function subscribeToMobile(callback: () => void) {
  const media = window.matchMedia(mobileQuery);
  media.addEventListener('change', callback);
  return () => media.removeEventListener('change', callback);
}

export function ExplorePlaces() {
  const mobile = useSyncExternalStore(subscribeToMobile, () => window.matchMedia(mobileQuery).matches);
  const [zoom, setZoom] = useState(2);
  const [layerPickerOpen, setLayerPickerOpen] = useState(false);
  const searchInput = useRef<HTMLInputElement>(null);
  const swipeStart = useRef<number | null>(null);
  const [filterOpen, setFilterOpen] = useState(false);
  const [draftFilters, setDraftFilters] = useState<CountyFilters>(filterDefaults);
  const [filters, setFilters] = useState<CountyFilters>(filterDefaults);
  const [highlight, setHighlight] = useState<CountyCollection | null>(null);
  const [highlightPending, setHighlightPending] = useState(false);
  const [region, setRegion] = useState('US');
  const [states, setStates] = useState<CountyCollection | null>(null);
  const [regional, setRegional] = useState<{ region: string; counties: CountyCollection } | null>(null);
  const [overview, setOverview] = useState<CountyCollection | null>(null);
  const [snapshot, setSnapshot] = useState<MetricsSnapshot | null>(null);
  const [mapError, setMapError] = useState(false);
  const [regionError, setRegionError] = useState(false);
  const [query, setQuery] = useState('');
  const [limit, setLimit] = useState(40);
  const [layers, setLayers] = useState(initialLayers);
  const [demographic, setDemographic] = useState<DemographicLayer>('white');
  const [metric, setMetric] = useState<Metric>('marketRent');
  const [contest, setContest] = useState<ElectionContest>('senate2026');
  const [winner, setWinner] = useState('');
  const [mobileView, setMobileView] = useState<'map' | 'results'>('map');
  const [activeCountyId, setActiveCountyId] = useState<string | null>(null);
  const [focus, setFocus] = useState<MapFocus>({ type: 'overview' });
  const [detailsId, setDetailsId] = useState<string | null>(null);
  const showCountyDetails = useCallback((id: string) => setDetailsId(id), []);

  useEffect(() => {
    const controller = new AbortController();
    const reportError = () => { if (!controller.signal.aborted) setMapError(true); };
    loadJson<CountyCollection>('./place-geography/states.geojson?v=2025-demographics', controller.signal).then(setStates).catch(reportError);
    loadJson<MetricsSnapshot>(metricsUrl, controller.signal).then(setSnapshot).catch(reportError);
    return () => controller.abort();
  }, []);

  useEffect(() => {
    if (region !== 'US' || overview || (!layers.crime && !layers.walkability && (!layers.metrics || metric !== 'marketRent'))) return;
    const controller = new AbortController();
    loadJson<CountyCollection>('./place-geography/county-overview.geojson', controller.signal).then(setOverview)
      .catch(() => { if (!controller.signal.aborted) setMapError(true); });
    return () => controller.abort();
  }, [layers.crime, layers.metrics, layers.walkability, metric, overview, region]);

  useEffect(() => {
    if (region === 'US') return;
    const controller = new AbortController();
    loadJson<CountyCollection>(`./place-geography/${region}.geojson?v=2025-demographics`, controller.signal)
      .then(counties => setRegional({ region, counties }))
      .catch(() => { if (!controller.signal.aborted) setRegionError(true); });
    return () => controller.abort();
  }, [region]);

  const filtering = isRestricted(filters);
  const matching = useMemo(() => {
    if (!filtering) return null;
    return new Set(countyIndex.filter(([id]) => {
      const { winner, crime, churches, outdoors } = facets[id];
      const housing = snapshot?.counties[id]?.housing;
      const electionWinner = filters.contest === 'president2024' ? winner : currentElectionWinner(filters.contest, id);
      return (!filters.winner || electionWinner === filters.winner)
        && (filters.marketRent === filterDefaults.marketRent || (housing?.marketRent?.estimate ?? Infinity) <= filters.marketRent)
        && (filters.income === filterDefaults.income || (housing?.income?.estimate ?? -1) >= filters.income)
        && (filters.rent === filterDefaults.rent || (housing?.rent?.estimate ?? Infinity) <= filters.rent)
        && (filters.home === filterDefaults.home || (housing?.home?.estimate ?? Infinity) <= filters.home)
        && (filters.crime === filterDefaults.crime || (crime ?? Infinity) <= filters.crime)
        && (churches ?? 0) >= filters.churches && (outdoors ?? 0) >= filters.outdoors;
    }).map(([id]) => id));
  }, [filtering, filters, snapshot]);

  useEffect(() => {
    if (!matching || region !== 'US') return;
    const controller = new AbortController();
    const stateIds = new Set(countyIndex.filter(([id]) => matching.has(id)).map(([, , state]) => state));
    Promise.all([...stateIds].map(state => loadJson<CountyCollection>(`./place-geography/${state}.geojson?v=2025-demographics`, controller.signal)))
      .then(collections => {
        if (controller.signal.aborted) return;
        setHighlight({ type: 'FeatureCollection', features: collections.flatMap(collection =>
          collection.features.filter(feature => matching.has(feature.properties.id))) });
        setHighlightPending(false);
      }).catch(() => {
        if (controller.signal.aborted) return;
        setRegionError(true);
        setHighlightPending(false);
      });
    return () => controller.abort();
  }, [matching, region]);

  const mapGeography = region === 'US' ? filtering ? highlight : states : regional?.region === region ? regional.counties : null;
  const stateOptions = (states?.features.map(feature => feature.properties) ?? [])
    .sort((a, b) => a.name.localeCompare(b.name));
  const regionName = stateOptions.find(state => state.id === region)?.name ?? 'United States';
  const stateNames = new Map(stateOptions.map(state => [state.id, state.name]));
  const countyProperties = region === 'US' ? [] : mapGeography?.features.map(feature => feature.properties) ?? [];
  const activeCounty = countyProperties.find(county => county.id === activeCountyId);
  const activeRent = activeCounty ? snapshot?.counties[activeCounty.id]?.housing.marketRent?.estimate : undefined;
  const detailCounty = countyProperties.find(county => county.id === detailsId);
  const detailCrime = detailCounty ? reportableCrime(detailCounty) : undefined;
  const detailWalkability = detailCounty ? countyWalkability[detailCounty.id] : undefined;
  const detailMetrics = detailCounty ? snapshot?.counties[detailCounty.id] : undefined;
  const tokens = query.toLowerCase().trim().split(/[\s,]+/).filter(Boolean);
  const countyResults = countyIndex.filter(([id, name, state]) => {
    if (region !== 'US' && state !== region) return false;
    if (matching && !matching.has(id)) return false;
    const terms = `${name} ${state} ${stateNames.get(state) ?? ''}`.toLowerCase();
    return tokens.every(token => terms.includes(token));
  }).sort((a, b) => a[1].localeCompare(b[1]));

  function browseRegion(next: string, keepViewport = false) {
    setRegionError(false);
    setLayerPickerOpen(false);
    if (next === 'US' && filtering) setHighlightPending(true);
    setRegion(next);
    setQuery('');
    setLimit(40);
    setActiveCountyId(null);
    setDetailsId(null);
    setFocus({ type: keepViewport ? 'viewport' : 'overview' });
    setMobileView('map');
  }

  function selectCounty(county: CountyProperties, popup: Extract<MapFocus, { type: 'county' }>['popup']) {
    if (region === 'US' && county.state) {
      findCounty(county.id, county.state);
      return;
    }
    setDetailsId(null);
    setActiveCountyId(county.id);
    setFocus({ type: 'county', id: county.id, popup });
  }

  function findCounty(id: string, state: string) {
    setRegionError(false);
    if (state !== region) {
      setRegion(state);
      setQuery('');
      setLimit(40);
    }
    setDetailsId(null);
    setLayerPickerOpen(false);
    setActiveCountyId(id);
    setFocus({ type: 'county', id });
    setMobileView('map');
  }

  function applyFilters(next: CountyFilters) {
    browseRegion('US');
    setHighlight(null);
    setHighlightPending(isRestricted(next));
    setFilters({ ...next });
    setDraftFilters(next);
    setFilterOpen(false);
  }

  function changeLayer(layer: keyof MapLayers, enabled: boolean) {
    setLayers(current => ({
      ...current,
      [layer]: enabled,
      ...(enabled && layer === 'election' ? { demographics: false } : {}),
      ...(enabled && layer === 'demographics' ? { election: false } : {}),
    }));
  }

  const countyDetails = detailCounty && <>
        <h3>Housing and income</h3>
        <Facts county={detailMetrics} />
        {detailMetrics?.askingRent != null && <p className="county-data-note">
          Median asking rent <strong>{money.format(detailMetrics.askingRent)}</strong> <Source href={streetEasySource}>StreetEasy · Nov 2026</Source>
        </p>}
        <p className="county-data-note">Median rent paid is the Census estimate for renter-occupied homes paying cash rent in 2020–2024. It includes applicable utilities and comes from existing tenancies.</p>
        <h3>Walkability <Source href={walkabilitySource}>EPA 2021</Source></h3>
        {detailWalkability == null ? <p>County score unavailable.</p> : <p>
          <strong>{detailWalkability.toFixed(1)} / 20</strong> · Population-weighted average of EPA block-group scores. Walkability can vary within the county.
        </p>}
        <h3>Reported violent crime, {detailCrime?.source === 'ny-dcjs' ? '2024' : '2025'} <Source href={detailCrime?.source === 'ny-dcjs' ? nyCrimeSource : crimeSource}>
          {detailCrime?.source === 'ny-dcjs' ? 'NY State DCJS' : 'FBI UCR · Probative Growth'}
        </Source></h3>
        {detailCrime?.source === 'ny-dcjs'
          ? <p>{detailCrime.rate.toLocaleString()} reported violent offenses per 100,000 residents. This is the New York State borough rate for 2024.</p>
          : detailCrime ? <p>{detailCrime.rate.toLocaleString()} reported offenses per 100,000 residents served by reporting agencies. Those agencies cover {detailCrime.coverage}% of residents.</p>
          : <p>{detailCounty.crime
            ? `Reporting agencies cover ${detailCounty.crime.coverage}% of residents, below the ${minimumCrimeCoverage}% required to show a rate.`
            : 'The source has no usable county rate for 2025.'}</p>}
        {(Object.keys(electionContests) as ElectionContest[]).map(race => {
          const result = electionFor(race, detailCounty);
          if (!result?.voteShares) return null;
          return <section key={race}>
            <h3>{electionContests[race]} <Source href={race === 'president2024' ? election2024Source : election2026Source}>
              {race === 'president2024' ? 'MIT Election Lab' : 'Call the Map'}
            </Source></h3>
            <dl className="place-facts">
              <div><dt>Republican</dt><dd>{result.voteShares.republican.toFixed(1)}%</dd></div>
              <div><dt>Democratic</dt><dd>{result.voteShares.democratic.toFixed(1)}%</dd></div>
            </dl>
            {race !== 'president2024' && <small>{electionStatus(result.status)} · <Source href={civicElectionSource}>civicAPI</Source></small>}
          </section>;
        })}
        {detailMetrics?.privateJobs && <details className="place-economy-details">
          <summary>Local economy</summary>
          <p>Largest reported private employers by industry in 2025. <Source href="https://www.bls.gov/cew/downloadable-data-files.htm">BLS QCEW</Source></p>
          <dl className="place-facts">{(Object.entries(industries) as [Industry, string][])
            .filter(([industry]) => detailMetrics.privateJobs?.[industry] != null)
            .sort(([a], [b]) => (detailMetrics.privateJobs?.[b] ?? 0) - (detailMetrics.privateJobs?.[a] ?? 0))
            .slice(0, 4).map(([industry, label]) =>
              <div key={industry}><dt>{label}</dt><dd>{detailMetrics.privateJobs?.[industry]?.toLocaleString()} jobs</dd></div>)}</dl>
        </details>}
        <details className="place-economy-details">
          <summary>County demographics</summary>
          {medianAge[detailCounty.id] != null && <p>Median age <strong>{medianAge[detailCounty.id].toFixed(1)} years</strong></p>}
          <Source href={detailCounty.demographicVintage ? populationSource : censusSource}>
            {detailCounty.demographicVintage ? 'Census Vintage 2025' : 'ACS 2020–2024'}
          </Source>
          <dl className="place-facts">{Object.entries(demographics).map(([id, label]) => {
            const value = detailCounty.demographics?.[id as Demographic];
            if (value === undefined && detailCounty.demographicVintage) return null;
            return <div key={id}><dt>{label}</dt><dd>{value === undefined ? 'Unavailable' : `${value.toFixed(1)}%`}</dd></div>;
          })}</dl>
        </details>
  </>;

  return <div className="places-app">
    <header className="places-header">
      <span className="places-brand-icon"><Icon name="logo" size={23} /></span>
      <span className="places-brand">Explore Places</span>
    </header>
    <main className="places-main">
      <div className="places-intro"><div><h1>Find a place to call home.</h1>
        <p>Explore housing, demographics, and local conditions across U.S. counties.</p></div></div>

      <nav className="places-mobile-nav" aria-label="Map tools">
        <Button variant="minimal" icon="map" text="Map" aria-pressed={mobileView === 'map'} onClick={() => setMobileView('map')} />
        <Button variant="minimal" icon="search" text="Search" aria-pressed={mobileView === 'results'} onClick={() => {
          flushSync(() => {
            setLayerPickerOpen(false);
            setMobileView('results');
          });
          searchInput.current?.focus();
        }} />
        <Button variant="minimal" icon="layers" text="Layers" aria-expanded={layerPickerOpen} aria-controls="place-layer-controls" onClick={() => {
          setMobileView('map');
          setLayerPickerOpen(open => !open);
        }} />
        <Button variant="minimal" icon="zoom-to-fit" text="Reset to U.S." onClick={() => applyFilters(filterDefaults)} />
      </nav>
      <div className="narrow-search-bar">
        <Button icon="filter" text="Narrow your search" onClick={() => { setDraftFilters(isRestricted(filters) ? filters : { ...filters, contest }); setFilterOpen(true); }} />
        {filtering && <><span role="status">{matching?.size.toLocaleString()} matching counties nationwide</span>
          <Button variant="minimal" text="Clear filters" onClick={() => applyFilters(filterDefaults)} /></>}
      </div>
      <div className="places-workspace" data-mobile-view={mobileView}>
        <section className="places-map-panel" aria-label="Map and layers">
          <div className="places-map-toolbar">
            <label className="places-map-region">Map region
              <HTMLSelect value={region} onChange={event => browseRegion(event.currentTarget.value)}>
                <option value="US">United States</option>
                {stateOptions.map(state => <option key={state.id} value={state.id}>{state.name}</option>)}
              </HTMLSelect>
            </label>
            <Button className="places-desktop-reset" variant="minimal" icon="zoom-to-fit" text="Reset to U.S." onClick={() => applyFilters(filterDefaults)} />
          </div>
          {region === 'US' && highlightPending && <div className="county-filter-status" role="status">Loading matching county shapes…</div>}
          {(mapError || regionError) && <Callout intent="warning">Map boundaries or statistics could not be loaded.</Callout>}
          <div className="places-map-frame">
            <PlacesMap counties={mapGeography} region={region} onState={browseRegion} snapshot={snapshot} layers={layers} metric={metric}
              demographic={demographic} contest={contest} winner={winner} selected={activeCountyId} focus={focus} mobileView={mobileView}
              onSelect={selectCounty} onDetails={showCountyDetails} mobile={mobile} onZoom={setZoom}
              matching={matching} overview={overview} contextStates={region !== 'US' || filtering ? states : null} states={states} />
            <MapLegend layers={layers} onLayer={changeLayer} region={region} zoom={zoom}
              pickerOpen={layerPickerOpen} onPicker={setLayerPickerOpen}
              metric={metric} onMetric={setMetric} demographic={demographic} onDemographic={setDemographic}
              winner={winner} onWinner={setWinner} contest={contest} onContest={setContest} />
          </div>
          {mobile && activeCounty && <section className="county-sheet" aria-label="Selected county">
            <div className="county-sheet-handle" aria-hidden="true"
              onPointerDown={event => {
                swipeStart.current = event.clientY;
                event.currentTarget.setPointerCapture(event.pointerId);
              }}
              onPointerCancel={() => { swipeStart.current = null; }}
              onPointerUp={event => {
                const start = swipeStart.current;
                swipeStart.current = null;
                if (start === null) return;
                if (start - event.clientY > 24) showCountyDetails(activeCounty.id);
                if (event.clientY - start > 24) setDetailsId(null);
              }}><span /></div>
            <div className="county-sheet-summary">
              <div><h2>{geographyLabel(activeCounty)}</h2><span>Typical market rent {activeRent == null ? 'unavailable' : money.format(activeRent)}</span></div>
              <Button variant="minimal" aria-controls="mobile-county-details" aria-expanded={Boolean(detailCounty)}
                text={detailCounty ? 'Collapse' : 'Full details'} onClick={() => setDetailsId(detailCounty ? null : activeCounty.id)} />
              <Button variant="minimal" icon="cross" aria-label="Close county sheet" onClick={() => {
                setDetailsId(null);
                setActiveCountyId(null);
              }} />
            </div>
            <div className="county-sheet-details" id="mobile-county-details" hidden={!detailCounty}>{countyDetails}</div>
          </section>}
        </section>

        <section className="places-results" aria-label="Counties">
          <div className="places-results-heading"><div><h2>{regionName}</h2>
            <span role="status">{region === 'US' && !tokens.length && !filtering ? 'Choose a state or find a county' : `${countyResults.length.toLocaleString()} counties and equivalents`}</span></div></div>
          <div className="county-search">
            <InputGroup inputRef={searchInput} leftIcon="search" aria-label="Find a county" placeholder={region === 'US' ? 'County or state name' : `Search ${regionName} counties`}
              value={query} onChange={event => { setQuery(event.currentTarget.value); setLimit(40); }} />
          </div>
          {activeCounty && <div className="county-summary">
            <strong>{geographyLabel(activeCounty)}</strong>
            <Facts county={snapshot?.counties[activeCounty.id]} />
            <Button variant="minimal" small text="County details" onClick={() => showCountyDetails(activeCounty.id)} />
          </div>}
          <div className="county-search-results">
            {filtering && countyResults.length === 0 && <p>No counties match these filters in this view.</p>}
            {region === 'US' && !tokens.length && !filtering ? stateOptions.map(state =>
              <Button key={state.id} variant="minimal" alignText="left" text={state.name} onClick={() => browseRegion(state.id)} />)
              : countyResults.slice(0, limit).map(([id, label, state]) =>
                <Button key={id} variant="minimal" alignText="left" active={id === activeCountyId}
                  text={region === 'US' ? `${label}, ${state}` : label} onClick={() => findCounty(id, state)} />)}
            {(region !== 'US' || tokens.length > 0 || filtering) && countyResults.length > limit &&
              <Button variant="minimal" text="Show more counties" onClick={() => setLimit(current => current + 40)} />}
          </div>
        </section>
      </div>
    </main>

    <Dialog className="place-dialog county-filter-dialog" isOpen={filterOpen} onClose={() => setFilterOpen(false)} title="Narrow your search">
      <DialogBody>
        <form onSubmit={event => { event.preventDefault(); applyFilters(draftFilters); }}>
          <label>Election contest
            <HTMLSelect value={draftFilters.contest} onChange={event => {
              const selected = event.currentTarget.value as ElectionContest;
              setDraftFilters(old => ({ ...old, contest: selected }));
            }}>
              {Object.entries(electionContests).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
            </HTMLSelect>
          </label>
          <label>Election winner
            <HTMLSelect value={draftFilters.winner} onChange={event => setDraftFilters(old => ({ ...old, winner: event.currentTarget.value }))}>
              <option value="">Either party</option><option>Republican</option><option>Democratic</option>
            </HTMLSelect>
          </label>
          {numberFilters.map(field => {
            const value = draftFilters[field.key];
            return <label className="county-filter-slider" key={field.key}>
              <span>{field.label} <output>{value === filterDefaults[field.key] ? 'Any' : formatFilter(value, field.money)}</output></span>
              <input type="range" min={field.min} max={field.max} step={field.step} value={value}
                aria-label={field.label} aria-valuetext={value === filterDefaults[field.key] ? 'Any' : formatFilter(value, field.money)}
                onChange={event => { const next = event.currentTarget.valueAsNumber; setDraftFilters(old => ({ ...old, [field.key]: next })); }} />
            </label>;
          })}
          <p>Crime filters use reported rates where available. NYC borough rates are from 2024, and other county rates are from 2025. Point counts reflect mapped locations.</p>
          <div className="county-filter-actions">
            <Button type="button" variant="minimal" text="Reset choices" onClick={() => setDraftFilters(filterDefaults)} />
            <Button type="submit" intent="primary" text="Show matching counties" disabled={!snapshot} />
          </div>
        </form>
      </DialogBody>
    </Dialog>
    {!mobile && <Dialog className="place-dialog" isOpen={Boolean(detailCounty)} onClose={() => setDetailsId(null)}
      title={detailCounty ? geographyLabel(detailCounty) : 'County details'}>
      {detailCounty && <DialogBody>{countyDetails}</DialogBody>}
    </Dialog>}
  </div>;
}
