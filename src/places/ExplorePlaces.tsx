import { useCallback, useEffect, useMemo, useState } from 'react';
import { Button, Callout, Dialog, DialogBody, HTMLSelect, InputGroup, Tag } from '@blueprintjs/core';
import { Icon } from '../icons';
import metricsUrl from './county-metrics.json?url';
import countySnapshotUrl from './west-coast-counties.geojson?url';
import { demographics, emptySearch, geographyLabel, industries, metrics, places } from './data';
import type { CountyMetrics, CountyProperties, Demographic, Industry, Metric, Place, MetricsSnapshot, Search } from './data';
import { PlacesMap } from './PlacesMap';
import type { CountyCollection, MapFocus, MapLayers } from './PlacesMap';
import { MapLegend } from './MapLegend';
import { parsePlaceQuery } from './query';
import walkabilityData from './walkability.json';
import photoData from './photos.json';
import churches from './churches.json';
import './places.css';

const dollars = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  maximumFractionDigits: 0,
});

const initialLayers: MapLayers = { election: true, metrics: true, outdoors: true, churches: false, demographics: false };
const photos: Record<string, { title: string; url: string; credit: string; license: string; licenseUrl: string }> = photoData;
const censusSource = 'https://www.census.gov/programs-surveys/acs/data/summary-file.2024.html';
const walkSource = 'https://www.epa.gov/smartgrowth/smart-location-mapping#walkability';
const walkability: Record<string, { score: number; blockGroup: string }> = walkabilityData;
const townsWithMappedChurches = new Set(churches.map(church => church.townId));
const jobsSource = 'https://www.bls.gov/cew/downloadable-data-files.htm';

function Source({ href, children }: { href: string; children: string }) {
  return <a href={href} target="_blank" rel="noreferrer" className="places-source">{children}</a>;
}

function formatMoney(value: number | null | undefined) {
  return value == null ? 'Unavailable' : dollars.format(value);
}

function Facts({ county, showMargins = false }: { county?: CountyMetrics; showMargins?: boolean }) {
  return <dl className="place-facts">
    {(Object.keys(metrics) as Metric[]).map(metric => {
      const observation = county?.housing[metric];
      return <div key={metric}>
        <dt>{metrics[metric]}</dt>
        <dd>{formatMoney(observation?.estimate)}</dd>
        {showMargins && observation?.marginOfError != null && <small>±{dollars.format(observation.marginOfError)}</small>}
      </div>;
    })}
  </dl>;
}

export function ExplorePlaces() {
  const [region, setRegion] = useState('US');
  const [states, setStates] = useState<CountyCollection | null>(null);
  const [regional, setRegional] = useState<{ region: string; counties: CountyCollection } | null>(null);
  const [regionError, setRegionError] = useState(false);
  const [counties, setCounties] = useState<CountyCollection | null>(null);
  const [snapshot, setSnapshot] = useState<MetricsSnapshot | null>(null);
  const [mapError, setMapError] = useState(false);
  const [query, setQuery] = useState('');
  const [parsed, setParsed] = useState<ReturnType<typeof parsePlaceQuery> | null>(null);
  const [draft, setDraft] = useState<Search>(emptySearch);
  const [search, setSearch] = useState<Search>(emptySearch);
  const [layers, setLayers] = useState(initialLayers);
  const [demographic, setDemographic] = useState<Demographic>('white');
  const [metric, setMetric] = useState<Metric>('rent');
  const [winner, setWinner] = useState('');
  const [sort, setSort] = useState('default');
  const [mobileView, setMobileView] = useState<'map' | 'results'>('map');
  const [activeCountyId, setActiveCountyId] = useState<string | null>(null);
  const [focus, setFocus] = useState<MapFocus>({ type: 'overview' });
  const [selected, setSelected] = useState<string | null>(null);
  const [compared, setCompared] = useState<string[]>([]);
  const [compareOpen, setCompareOpen] = useState(false);
  const [singleResult, setSingleResult] = useState(false);
  const showCountyDetails = useCallback((id: string) => setSelected(`county:${id}`), []);

  useEffect(() => {
    const controller = new AbortController();
    fetch(countySnapshotUrl, { signal: controller.signal })
      .then(response => {
        if (!response.ok) throw new Error('Could not load county boundaries');
        return response.json();
      }).then(setCounties).catch(() => { if (!controller.signal.aborted) setMapError(true); });
    fetch(`${import.meta.env.BASE_URL}place-geography/states.geojson`, { signal: controller.signal })
      .then(response => {
        if (!response.ok) throw new Error('Could not load state boundaries');
        return response.json();
      }).then(setStates).catch(() => { if (!controller.signal.aborted) setMapError(true); });
    fetch(metricsUrl, { signal: controller.signal })
      .then(response => {
        if (!response.ok) throw new Error('Could not load county metrics');
        return response.json();
      }).then(setSnapshot).catch(() => { if (!controller.signal.aborted) setMapError(true); });
    return () => controller.abort();
  }, []);

  useEffect(() => {
    if (region === 'US' || region === 'west') return;
    const controller = new AbortController();
    fetch(`${import.meta.env.BASE_URL}place-geography/${region}.geojson`, { signal: controller.signal })
      .then(response => {
        if (!response.ok) throw new Error('Could not load state counties');
        return response.json();
      }).then(counties => setRegional({ region, counties }))
      .catch(() => { if (!controller.signal.aborted) setRegionError(true); });
    return () => controller.abort();
  }, [region]);

  const mapGeography = region === 'US' ? states : region === 'west' ? counties
    : regional?.region === region ? regional.counties : null;
  const countyIndex = useMemo(() => new Map(
    [...counties?.features ?? [], ...regional?.counties.features ?? []]
      .map(feature => [feature.properties.id, feature.properties]),
  ), [counties, regional]);
  const stateOptions = states?.features.map(feature => feature.properties)
    .sort((a, b) => a.name.localeCompare(b.name)) ?? [];

  function browseRegion(next: string) {
    setRegionError(false);
    setRegion(next);
    setActiveCountyId(null);
    setSingleResult(false);
    setFocus({ type: 'overview' });
  }

  function matchingPlaces(next: Search) {
    return places.filter(place =>
    (!next.state || place.state === next.state) &&
    (!next.coast || place.coastMiles <= Number(next.coast)) &&
    (!next.church || place.parishMiles <= Number(next.church)) &&
    (!next.mappedChurch || townsWithMappedChurches.has(place.id)) &&
    (!next.lean || countyIndex.get(place.countyId)?.winner === next.lean) &&
    (!next.rent || (snapshot?.counties[place.countyId]?.housing.rent?.estimate ?? Infinity) <= Number(next.rent)) &&
    (!next.home || (snapshot?.counties[place.countyId]?.housing.home?.estimate ?? Infinity) <= Number(next.home))
    );
  }

  function orderedPlaces(next: Search, order: string) {
    const results = matchingPlaces(next);
    if (order === 'walkability') return results.sort((a, b) =>
      (walkability[b.id]?.score ?? 0) - (walkability[a.id]?.score ?? 0));
    if (order === 'rent' || order === 'home') return results.sort((a, b) =>
      (snapshot?.counties[a.countyId]?.housing[order]?.estimate ?? Infinity) -
      (snapshot?.counties[b.countyId]?.housing[order]?.estimate ?? Infinity));
    return results;
  }

  function changeLayer(layer: keyof MapLayers, enabled: boolean) {
    setLayers(current => ({
      ...current,
      [layer]: enabled,
      ...(enabled && layer === 'election' ? { demographics: false } : {}),
      ...(enabled && layer === 'demographics' ? { election: false } : {}),
    }));
  }

  function matchReasons(place: Place) {
    const county = snapshot?.counties[place.countyId];
    const reasons = [];
    if (search.rent) reasons.push(`${formatMoney(county?.housing.rent?.estimate)} median rent`);
    if (search.home) reasons.push(`${formatMoney(county?.housing.home?.estimate)} median home value`);
    if (search.coast) reasons.push(`${place.coastMiles} mi to coast (sample)`);
    if (search.mappedChurch) reasons.push('Mapped Catholic church');
    if (search.church) reasons.push(`${place.parishMiles} mi to church (sample)`);
    if (search.lean) reasons.push(`${search.lean} won in 2024`);
    return reasons;
  }

  const found = orderedPlaces(search, sort);
  const detail = places.find(place => place.id === selected);
  const detailCounty = countyIndex.get(detail?.countyId ?? (selected?.startsWith('county:') ? selected.slice(7) : ''));
  const detailMetrics = detailCounty ? snapshot?.counties[detailCounty.id] : undefined;
  const localJobs = detailMetrics?.privateJobs;
  const leadingIndustries = (Object.entries(industries) as [Industry, string][])
    .filter(([key]) => (localJobs?.[key] ?? 0) > 0)
    .sort(([a], [b]) => (localJobs?.[b] ?? 0) - (localJobs?.[a] ?? 0))
    .slice(0, 3);
  const activeCounty = countyIndex.get(activeCountyId ?? '');
  const activeTown = found.find(place => place.countyId === activeCountyId);
  const resultIndex = found.findIndex(place => place.countyId === activeCountyId);
  const countyOnly = singleResult && activeCounty && !activeTown;
  const visiblePlaces = singleResult ? (activeTown ? [activeTown] : []) : found;
  const comparison = places.filter(place => compared.includes(place.id));
  const filtersActive = Boolean(search.state || search.coast || search.church || search.mappedChurch || search.home || search.lean || search.rent);

  function field<K extends keyof Search>(key: K, value: Search[K]) {
    setDraft(previous => ({ ...previous, [key]: value }));
  }

  function apply(next: Search, order = sort) {
    setSort(order);
    setDraft(next);
    setSearch(next);
    setSelected(null);
    setSingleResult(false);
    const reset = next === emptySearch;
    setRegion(reset ? 'US' : 'west');
    setFocus({ type: reset ? 'overview' : 'results' });
    setActiveCountyId(reset ? null : orderedPlaces(next, order)[0]?.countyId ?? null);
    setWinner('');
    if (next.church || next.mappedChurch) changeLayer('churches', true);
    if (next.lean) changeLayer('election', true);
    if (!reset) setMobileView('results');
  }

  function runQuery() {
    const result = parsePlaceQuery(query);
    setParsed(result);
    if (result.recognized.length) apply(result.search, result.order);
  }

  function clearSearch() {
    setQuery('');
    setParsed(null);
    apply(emptySearch, 'default');
  }

  function selectCounty(county: CountyProperties, popup: Extract<MapFocus, { type: 'county' }>['popup']) {
    setSingleResult(true);
    setActiveCountyId(county.id);
    setFocus({ type: 'county', id: county.id, popup });
  }

  function selectResult(index: number) {
    const place = found[index];
    if (!place) return;
    setRegion('west');
    setSingleResult(true);
    setActiveCountyId(place.countyId);
    setFocus({ type: 'county', id: place.countyId });
  }

  return <div className="places-app">
    <header className="places-header">
      <span className="places-brand-icon"><Icon name="logo" size={23} /></span>
      <span className="places-brand">Explore Places</span>
    </header>
    <main className="places-main">
      <div className="places-intro">
        <div>
          <div className="location-label"><Icon name="pin" size={14} /> U.S. COUNTY MAP</div>
          <h1>Find a place to call home.</h1>
          <p>Explore U.S. counties and compare towns in the West Coast pilot.</p>
        </div>
        <Tag className="snapshot-tag" icon="lab-test" minimal>West Coast town search · sample distances</Tag>
      </div>

      <div className="places-filters">
        <form className="places-query" onSubmit={event => { event.preventDefault(); runQuery(); }}>
          <label>Describe where you want to live
            <InputGroup value={query} placeholder="Walkable Oregon towns with rent under $1,500" onChange={event => { setQuery(event.currentTarget.value); setParsed(null); }} />
          </label>
          <Button type="submit" className="primary" intent="primary" icon="search" text="Find places" disabled={!query.trim() || !counties || !snapshot} />
        </form>
        {parsed && <div className="places-query-feedback" aria-live="polite">
          {parsed.recognized.length > 0
            ? <ul aria-label="Applied search filters">{parsed.recognized.map((term, index) => <li key={index}>{term}</li>)}</ul>
            : <p>Try a state, county election winner, rent or home value cap, or walkability.</p>}
          {parsed.unmatched.length > 0 && <p>Not applied: {parsed.unmatched.join(' · ')}</p>}
          {parsed.recognized.length > 0 && <details><summary>Parsed parameters</summary>
            <pre>{JSON.stringify({
              filters: Object.fromEntries(Object.entries(parsed.search).filter(([, value]) => value)),
              sort: parsed.order,
            }, null, 2)}</pre>
          </details>}
        </div>}
        <div className="places-query-tools">
          <Button type="button" variant="minimal" icon="selection" text="Try the coastal search" disabled={!counties || !snapshot} onClick={() => {
            const example = 'Republican, within 5 miles of the Pacific coast and within 10 miles of a Catholic church';
            const result = parsePlaceQuery(example);
            setQuery(example);
            setParsed(result);
            apply(result.search, result.order);
          }} />
          {(filtersActive || sort !== 'default' || query) && <Button type="button" variant="minimal" text="Clear search" onClick={clearSearch} />}
        </div>
        <details className="places-advanced">
          <summary>Fine-tune filters</summary>
          <form onSubmit={event => { event.preventDefault(); setParsed(null); apply(draft); }}>
        <div className="places-filter-fields">
          <label>Region<HTMLSelect value={draft.state} onChange={e => field('state', e.currentTarget.value)}>
            <option value="">All three states</option><option value="WA">Washington</option><option value="OR">Oregon</option><option value="CA">California</option>
          </HTMLSelect></label>
          <label>Pacific coast · sample miles<InputGroup type="number" min="0" step="any" placeholder="Max miles" value={draft.coast} onChange={e => field('coast', e.currentTarget.value)} /></label>
          <label>Catholic church · sample miles<InputGroup type="number" min="0" step="any" placeholder="Max miles" value={draft.church} onChange={e => field('church', e.currentTarget.value)} /></label>
          <label>2024 county winner<HTMLSelect value={draft.lean} onChange={e => field('lean', e.currentTarget.value)}>
            <option value="">Either party</option><option>Republican</option><option>Democratic</option>
          </HTMLSelect></label>
          <label>Median home value<InputGroup type="number" min="0" step="any" placeholder="Max dollars" value={draft.home} onChange={e => field('home', e.currentTarget.value)} /></label>
          <label>County gross rent<InputGroup type="number" min="0" step="any" placeholder="Max dollars" value={draft.rent} onChange={e => field('rent', e.currentTarget.value)} /></label>
        </div>
        <div className="places-filter-actions">
          <Button type="submit" className="primary" intent="primary" text="Apply filters" disabled={(Boolean(draft.lean) && !counties) || (Boolean(draft.home || draft.rent) && !snapshot)} />
        </div>
          </form>
        </details>
      </div>

      <div className="places-view-switch" role="group" aria-label="Explore Places view">
        <Button variant="minimal" icon="map" text="Map" aria-pressed={mobileView === 'map'} onClick={() => setMobileView('map')} />
        <Button variant="minimal" icon="list" text={`Results (${found.length})`} aria-pressed={mobileView === 'results'} onClick={() => setMobileView('results')} />
      </div>
      <div className="places-workspace" data-mobile-view={mobileView}>
        <section className="places-map-panel" aria-label="Map and layers">
          <label className="places-map-region">Map region
            <HTMLSelect value={region} onChange={event => browseRegion(event.currentTarget.value)}>
              <option value="US">United States</option>
              <option value="west">West Coast pilot</option>
              {stateOptions.map(state => <option key={state.id} value={state.id}>{state.name}</option>)}
            </HTMLSelect>
          </label>
          {(mapError || regionError) && <Callout intent="warning">Map boundaries or statistics could not be loaded.</Callout>}
          <div className="places-map-frame">
            <PlacesMap counties={mapGeography} region={region} onState={browseRegion} snapshot={snapshot} matches={found} layers={layers} metric={metric}
              demographic={demographic} winner={winner} selected={activeCountyId} focus={focus} mobileView={mobileView} onSelect={selectCounty} onDetails={showCountyDetails} />
            <MapLegend layers={layers} onLayer={changeLayer}
              metric={metric} onMetric={setMetric} demographic={demographic} onDemographic={setDemographic}
              winner={winner} onWinner={setWinner} />
            {activeCounty && <div className="map-selection-label">{geographyLabel(activeCounty)}</div>}
            <Button className="map-fit-button" icon="zoom-to-fit" small text={filtersActive && found.length ? 'Fit results' : 'Reset map'}
              onClick={() => {
                if (filtersActive && found.length) setRegion('west');
                setFocus({ type: filtersActive && found.length ? 'results' : 'overview' });
              }} />
          </div>
        </section>

        <section className="places-results" aria-label="Matching places">
          <div className="places-results-heading">
            <div><h2>Places to explore</h2><span role="status">{found.length} {found.length === 1 ? 'town' : 'towns'}{filtersActive ? ' match' : ' in the pilot'}</span></div>
            <Button variant="outlined" icon="comparison" text={`Compare (${compared.length})`} disabled={compared.length < 2} onClick={() => setCompareOpen(true)} />
          </div>
          {found.length > 1 && !singleResult && <label className="result-order">Sort by
            <HTMLSelect aria-label="Sort places" value={sort} onChange={event => {
              const order = event.currentTarget.value;
              setSort(order);
              if (filtersActive) setActiveCountyId(orderedPlaces(search, order)[0]?.countyId ?? null);
            }}>
              <option value="default">Pilot order</option><option value="rent">Lowest median rent</option>
              <option value="home">Lowest median home value</option><option value="walkability">Most walkable town centers</option>
            </HTMLSelect>
          </label>}
          {found.length > 0 && <div className="results-stepper">
            <Button variant="minimal" small icon="chevron-left" aria-label="Previous place" disabled={resultIndex < 1} onClick={() => selectResult(resultIndex - 1)} />
            <span aria-live="polite">{activeTown ? `${resultIndex + 1} of ${found.length} · ${activeTown.name}` : 'Browse results'}</span>
            <Button variant="minimal" small icon="chevron-right" aria-label="Next place" disabled={resultIndex >= found.length - 1} onClick={() => selectResult(resultIndex + 1)} />
          </div>}
          {singleResult && <Button className="back-to-results" variant="minimal" icon="arrow-left" small text="All results"
            onClick={() => { setSingleResult(false); setActiveCountyId(null); setFocus({ type: filtersActive ? 'results' : 'overview' }); }} />}
          {countyOnly && <div className="county-summary">
            <strong>{geographyLabel(activeCounty)}</strong>
            <Facts county={snapshot?.counties[activeCounty.id]} />
            <Button variant="minimal" small text="County details" onClick={() => showCountyDetails(activeCounty.id)} />
          </div>}
          <div className="place-cards">
            {visiblePlaces.map(place => {
              const county = countyIndex.get(place.countyId);
              const observed = snapshot?.counties[place.countyId];
              const reasons = matchReasons(place);
              const inCompare = compared.includes(place.id);
              const photo = photos[place.id];
              const active = place.countyId === activeCountyId;
              return <article key={place.id} className={`place-card ${active ? 'place-card-active' : ''}`}>
                {photo && <img className="place-card-photo" loading="lazy" src={`../place-photos/${place.id}.webp`} alt={photo.title} />}
                <div className="place-card-content">
                <div className="place-card-title"><h3><button className="place-title-button" onClick={() => selectResult(found.indexOf(place))}>{place.name}, {place.state}</button></h3>
                  {county?.winner && <span title={`${county.winner} county win, 2024 · MIT Election Lab`} className={`winner-badge ${county.winner === 'Republican' ? 'winner-rep' : 'winner-dem'}`}>{county.winner === 'Republican' ? 'R' : 'D'} +{((county.margin ?? 0) * 100).toFixed(1)}</span>}
                </div>
                <p>{place.county} County · {place.coastMiles} mi to coast <span className="places-source">Sample</span></p>
                <Facts county={observed} />
                <Source href={censusSource}>ACS ’20–’24</Source>
                <div className="place-card-actions">
                  <span className="places-walkability">Walkability <strong>{walkability[place.id]?.score.toFixed(1) ?? '—'}/20</strong> <Source href={walkSource}>EPA</Source></span>
                  <div className="place-card-buttons">
                  {singleResult && <Button variant="minimal" small text="Details" onClick={() => setSelected(place.id)} />}
                  <Button variant="minimal" small icon={inCompare ? 'tick' : 'plus'} aria-pressed={inCompare} disabled={!inCompare && compared.length >= 3}
                    aria-label={`${inCompare ? 'Remove' : 'Compare'} ${place.name}`} onClick={() => setCompared(current => inCompare ? current.filter(id => id !== place.id) : [...current, place.id])} />
                  </div>
                </div>
                {reasons.length > 0 && <p className="place-match-reasons"><strong>Matched</strong> {reasons.join(' · ')}</p>}
                {photo && <a className="places-source photo-source" href={photo.url} target="_blank" rel="noreferrer"
                  title="Original photograph and license · resized and cropped">© {photo.credit} · {photo.license}</a>}
                </div>
              </article>;
            })}
            {!found.length && !countyOnly && <Callout icon="search" title="No towns match">Widen your distance, job, or budget limits to see more of the pilot.</Callout>}
          </div>
        </section>
      </div>
      <p className="places-footnote">County housing and income use ACS 2020–2024 estimates. Walkability is the EPA index for the block group around each town point. Points of interest and distances are illustrative.</p>
    </main>

    <Dialog className="place-dialog" isOpen={Boolean(detailCounty)} onClose={() => setSelected(null)}
      title={detail ? `${detail.name}, ${detail.state}` : detailCounty ? geographyLabel(detailCounty) : 'Place details'}>
      {detailCounty && <DialogBody>
        {detail && <p className="place-detail-context">{geographyLabel(detailCounty)} · {detail.coastMiles} mi to the Pacific coast · {detail.parishMiles} mi to {detail.parish} <span className="places-source">Sample distances</span></p>}
        <h3>Housing and income <Source href={censusSource}>ACS ’20–’24</Source></h3>
        <Facts county={detailMetrics} showMargins />
        {detail && walkability[detail.id] && <>
          <h3>Town-center walkability <Source href={walkSource}>EPA 2021</Source></h3>
          <p className="place-detail-context"><strong>{walkability[detail.id].score.toFixed(1)} / 20</strong> · EPA National Walkability Index for block group {walkability[detail.id].blockGroup}.</p>
        </>}
        <h3>Local economy <Source href={jobsSource}>BLS ’25</Source></h3>
        {leadingIndustries.length ? <p className="place-detail-context">
          The largest reported private industries in {geographyLabel(detailCounty)} are {new Intl.ListFormat('en-US').format(leadingIndustries.map(([, label]) => label.toLowerCase()))}.
        </p> : <p className="place-detail-context">County industry data is unavailable in this snapshot.</p>}
        {localJobs && <details className="place-economy-details">
        <summary>See employment by industry</summary>
        <p className="place-detail-context">Workplace jobs at private employers. Share is the percentage of all private jobs in the county.</p>
        <div className="place-jobs-heading" aria-hidden="true"><span>Industry</span><span>Jobs</span><span>Share</span></div>
        <dl className="place-jobs">
          {Object.entries(industries).map(([id, label]) => {
            const count = detailMetrics?.privateJobs?.[id as Industry];
            const total = detailMetrics?.privateJobs?.total;
            const share = count != null && total ? 100 * count / total : undefined;
            return <div key={id}><dt>{label}</dt><dd>{count?.toLocaleString('en-US') ?? 'Unavailable'}</dd>
              <dd className="job-share" aria-label={share === undefined ? 'Share unavailable' : `${share.toFixed(1)}% of private jobs`}>{share === undefined ? '—' : `${share.toFixed(1)}%`}</dd></div>;
          })}
        </dl>
        </details>}
        {detailCounty.voteShares && <>
          <h3>2024 presidential vote <Source href="https://doi.org/10.7910/DVN/VOQCHQ">MIT Election Lab</Source></h3>
          <dl className="place-facts">
            <div><dt>Republican</dt><dd>{detailCounty.voteShares.republican.toFixed(1)}%</dd></div>
            <div><dt>Democratic</dt><dd>{detailCounty.voteShares.democratic.toFixed(1)}%</dd></div>
          </dl>
        </>}
        <details className="place-economy-details">
        <summary>County demographics</summary>
        <Source href={censusSource}>ACS ’20–’24</Source>
        <dl className="place-facts">
          {Object.entries(demographics).map(([id, label]) => {
            const value = detailCounty.demographics?.[id as Demographic];
            return <div key={id}><dt>{label}</dt><dd>{value === undefined ? 'Unavailable' : `${value.toFixed(1)}%`}</dd></div>;
          })}
        </dl>
        </details>
        {detail && <p><a href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(detail.coordinates.join(','))}`} target="_blank" rel="noreferrer">Open town in Google Maps</a></p>}
      </DialogBody>}
    </Dialog>
    <Dialog className="place-dialog" isOpen={compareOpen} onClose={() => setCompareOpen(false)} title="Compare towns">
      <DialogBody><div className="places-compare-scroll"><table className="places-compare">
        <thead><tr><th scope="col">Measure</th>{comparison.map(place => <th key={place.id} scope="col">{place.name}</th>)}</tr></thead>
        <tbody>
          {(Object.keys(metrics) as Metric[]).map(id => <tr key={id}><th scope="row">{metrics[id]}</th>{comparison.map(place => <td key={place.id}>{formatMoney(snapshot?.counties[place.countyId]?.housing[id]?.estimate)}</td>)}</tr>)}
          <tr><th scope="row">Pacific coast</th>{comparison.map(place => <td key={place.id}>{place.coastMiles} mi</td>)}</tr>
          <tr><th scope="row">Catholic church</th>{comparison.map(place => <td key={place.id}>{place.parishMiles} mi</td>)}</tr>
          <tr><th scope="row">Town-center walkability</th>{comparison.map(place => <td key={place.id}>{walkability[place.id] ? `${walkability[place.id].score.toFixed(1)} / 20` : 'Unavailable'}</td>)}</tr>
          <tr><th scope="row">2024 county winner</th>{comparison.map(place => <td key={place.id}>{countyIndex.get(place.countyId)?.winner ?? 'Unavailable'}</td>)}</tr>
        </tbody>
      </table></div></DialogBody>
    </Dialog>
  </div>;
}
