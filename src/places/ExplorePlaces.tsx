import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { flushSync } from 'react-dom';
import { Button, Callout, Dialog, DialogBody, HTMLSelect, InputGroup } from '@blueprintjs/core';
import { Icon } from '../icons';
import metricsUrl from './county-metrics.json?url';
import countyIndex from './county-index.json';
import { crimeSource, demographics, geographyLabel, industries, metrics, minimumCrimeCoverage } from './data';
import type { CountyMetrics, CountyProperties, Demographic, Industry, Metric, MetricsSnapshot } from './data';
import { PlacesMap } from './PlacesMap';
import type { CountyCollection, MapFocus, MapLayers } from './PlacesMap';
import { MapLegend } from './MapLegend';
import './places.css';

const money = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
const censusSource = 'https://www.census.gov/programs-surveys/acs/data/summary-file.2024.html';
const initialLayers: MapLayers = {
  election: true, metrics: true, outdoors: true, churches: false, demographics: false, crime: false,
};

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
  const [region, setRegion] = useState('US');
  const [states, setStates] = useState<CountyCollection | null>(null);
  const [regional, setRegional] = useState<{ region: string; counties: CountyCollection } | null>(null);
  const [snapshot, setSnapshot] = useState<MetricsSnapshot | null>(null);
  const [mapError, setMapError] = useState(false);
  const [regionError, setRegionError] = useState(false);
  const [query, setQuery] = useState('');
  const [limit, setLimit] = useState(40);
  const [layers, setLayers] = useState(initialLayers);
  const [demographic, setDemographic] = useState<Demographic>('white');
  const [metric, setMetric] = useState<Metric>('rent');
  const [winner, setWinner] = useState('');
  const [mobileView, setMobileView] = useState<'map' | 'results'>('map');
  const [activeCountyId, setActiveCountyId] = useState<string | null>(null);
  const [focus, setFocus] = useState<MapFocus>({ type: 'overview' });
  const [detailsId, setDetailsId] = useState<string | null>(null);
  const showCountyDetails = useCallback((id: string) => setDetailsId(id), []);

  useEffect(() => {
    const controller = new AbortController();
    const reportError = () => { if (!controller.signal.aborted) setMapError(true); };
    loadJson<CountyCollection>('./place-geography/states.geojson', controller.signal).then(setStates).catch(reportError);
    loadJson<MetricsSnapshot>(metricsUrl, controller.signal).then(setSnapshot).catch(reportError);
    return () => controller.abort();
  }, []);

  useEffect(() => {
    if (region === 'US') return;
    const controller = new AbortController();
    loadJson<CountyCollection>(`./place-geography/${region}.geojson`, controller.signal)
      .then(counties => setRegional({ region, counties }))
      .catch(() => { if (!controller.signal.aborted) setRegionError(true); });
    return () => controller.abort();
  }, [region]);

  const mapGeography = region === 'US' ? states : regional?.region === region ? regional.counties : null;
  const stateOptions = (states?.features.map(feature => feature.properties) ?? [])
    .sort((a, b) => a.name.localeCompare(b.name));
  const regionName = stateOptions.find(state => state.id === region)?.name ?? 'United States';
  const stateNames = new Map(stateOptions.map(state => [state.id, state.name]));
  const countyProperties = region === 'US' ? [] : mapGeography?.features.map(feature => feature.properties) ?? [];
  const activeCounty = countyProperties.find(county => county.id === activeCountyId);
  const activeRent = activeCounty ? snapshot?.counties[activeCounty.id]?.housing.rent?.estimate : undefined;
  const detailCounty = countyProperties.find(county => county.id === detailsId);
  const detailMetrics = detailCounty ? snapshot?.counties[detailCounty.id] : undefined;
  const tokens = query.toLowerCase().trim().split(/[\s,]+/).filter(Boolean);
  const countyResults = countyIndex.filter(([, name, state]) => {
    if (region !== 'US' && state !== region) return false;
    const terms = `${name} ${state} ${stateNames.get(state) ?? ''}`.toLowerCase();
    return tokens.every(token => terms.includes(token));
  }).sort((a, b) => a[1].localeCompare(b[1]));

  function browseRegion(next: string) {
    setRegionError(false);
    setLayerPickerOpen(false);
    setRegion(next);
    setQuery('');
    setLimit(40);
    setActiveCountyId(null);
    setDetailsId(null);
    setFocus({ type: 'overview' });
    setMobileView('map');
  }

  function selectCounty(county: CountyProperties, popup: Extract<MapFocus, { type: 'county' }>['popup']) {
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

  function changeLayer(layer: keyof MapLayers, enabled: boolean) {
    setLayers(current => ({
      ...current,
      [layer]: enabled,
      ...(enabled && layer === 'election' ? { demographics: false } : {}),
      ...(enabled && layer === 'demographics' ? { election: false } : {}),
    }));
  }

  const countyDetails = detailCounty && <>
        <h3>Housing and income <Source href={censusSource}>ACS ’20–’24</Source></h3>
        <Facts county={detailMetrics} />
        <h3>Reported violent crime, 2025 <Source href={crimeSource}>FBI UCR · Probative Growth</Source></h3>
        {detailCounty.crime && detailCounty.crime.coverage >= minimumCrimeCoverage
          ? <p>{detailCounty.crime.rate.toLocaleString()} reported offenses per 100,000 residents served by reporting agencies. Those agencies cover {detailCounty.crime.coverage}% of residents.</p>
          : <p>Rate unavailable{detailCounty.crime ? ` · ${detailCounty.crime.coverage}% reporting coverage` : ''}. The map requires at least {minimumCrimeCoverage}% reporting coverage.</p>}
        {detailCounty.voteShares && <>
          <h3>2024 presidential vote <Source href="https://doi.org/10.7910/DVN/VOQCHQ">MIT Election Lab</Source></h3>
          <dl className="place-facts">
            <div><dt>Republican</dt><dd>{detailCounty.voteShares.republican.toFixed(1)}%</dd></div>
            <div><dt>Democratic</dt><dd>{detailCounty.voteShares.democratic.toFixed(1)}%</dd></div>
          </dl>
        </>}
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
          <Source href={censusSource}>ACS ’20–’24</Source>
          <dl className="place-facts">{Object.entries(demographics).map(([id, label]) => {
            const value = detailCounty.demographics?.[id as Demographic];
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
        <Button variant="minimal" icon="zoom-to-fit" text="Reset to U.S." onClick={() => browseRegion('US')} />
      </nav>
      <div className="places-workspace" data-mobile-view={mobileView}>
        <section className="places-map-panel" aria-label="Map and layers">
          <div className="places-map-toolbar">
            <label className="places-map-region">Map region
              <HTMLSelect value={region} onChange={event => browseRegion(event.currentTarget.value)}>
                <option value="US">United States</option>
                {stateOptions.map(state => <option key={state.id} value={state.id}>{state.name}</option>)}
              </HTMLSelect>
            </label>
            <Button className="places-desktop-reset" variant="minimal" icon="zoom-to-fit" text="Reset to U.S." onClick={() => browseRegion('US')} />
          </div>
          {(mapError || regionError) && <Callout intent="warning">Map boundaries or statistics could not be loaded.</Callout>}
          <div className="places-map-frame">
            <PlacesMap counties={mapGeography} region={region} onState={browseRegion} snapshot={snapshot} layers={layers} metric={metric}
              demographic={demographic} winner={winner} selected={activeCountyId} focus={focus} mobileView={mobileView}
              onSelect={selectCounty} onDetails={showCountyDetails} mobile={mobile} onZoom={setZoom} />
            <MapLegend layers={layers} onLayer={changeLayer} region={region} zoom={zoom}
              pickerOpen={layerPickerOpen} onPicker={setLayerPickerOpen}
              metric={metric} onMetric={setMetric} demographic={demographic} onDemographic={setDemographic}
              winner={winner} onWinner={setWinner} />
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
              <div><h2>{geographyLabel(activeCounty)}</h2><span>Median rent {activeRent == null ? 'unavailable' : money.format(activeRent)}</span></div>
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
            <span role="status">{region === 'US' && !tokens.length ? 'Choose a state or find a county' : `${countyResults.length.toLocaleString()} counties and equivalents`}</span></div></div>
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
            {region === 'US' && !tokens.length ? stateOptions.map(state =>
              <Button key={state.id} variant="minimal" alignText="left" text={state.name} onClick={() => browseRegion(state.id)} />)
              : countyResults.slice(0, limit).map(([id, label, state]) =>
                <Button key={id} variant="minimal" alignText="left" active={id === activeCountyId}
                  text={region === 'US' ? `${label}, ${state}` : label} onClick={() => findCounty(id, state)} />)}
            {(region !== 'US' || tokens.length > 0) && countyResults.length > limit &&
              <Button variant="minimal" text="Show more counties" onClick={() => setLimit(current => current + 40)} />}
          </div>
        </section>
      </div>
    </main>

    {!mobile && <Dialog className="place-dialog" isOpen={Boolean(detailCounty)} onClose={() => setDetailsId(null)}
      title={detailCounty ? geographyLabel(detailCounty) : 'County details'}>
      {detailCounty && <DialogBody>{countyDetails}</DialogBody>}
    </Dialog>}
  </div>;
}
