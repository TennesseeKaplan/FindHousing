import { useEffect, useMemo, useState } from 'react';
import { Button, Callout, Checkbox, Dialog, DialogBody, HTMLSelect, InputGroup, Tag } from '@blueprintjs/core';
import { Icon } from '../icons';
import { dollars } from '../listings';
import { coastalSearch, demographics, emptySearch, industries, metrics, places } from './data';
import type { Demographic, Industry, Metric, Place, Search } from './data';
import { PlacesMap } from './PlacesMap';
import type { CountyCollection, MapLayers } from './PlacesMap';
import './places.css';

const initialLayers: MapLayers = { election: true, metrics: true, outdoors: true, churches: false, industry: false, demographics: false };
const layerLabels: Record<keyof MapLayers, string> = {
  election: 'Election results', metrics: 'Housing & income', outdoors: 'Outdoor places', churches: 'Catholic churches', industry: 'Industry jobs', demographics: 'Demographics',
};

function Facts({ place }: { place: Place }) {
  return <dl className="place-facts">
    <div><dt>Home value</dt><dd>{dollars.format(place.home)}</dd></div>
    <div><dt>Monthly rent</dt><dd>{dollars.format(place.rent)}</dd></div>
    <div><dt>Household income</dt><dd>{dollars.format(place.income)}</dd></div>
  </dl>;
}

export function ExplorePlaces() {
  const [counties, setCounties] = useState<CountyCollection | null>(null);
  const [mapError, setMapError] = useState(false);
  const [draft, setDraft] = useState<Search>(emptySearch);
  const [search, setSearch] = useState<Search>(emptySearch);
  const [layers, setLayers] = useState(initialLayers);
  const [demographic, setDemographic] = useState<Demographic>('age65');
  const [metric, setMetric] = useState<Metric>('home');
  const [selected, setSelected] = useState<string | null>(null);
  const [compared, setCompared] = useState<string[]>([]);
  const [compareOpen, setCompareOpen] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    fetch(`${import.meta.env.BASE_URL}west-coast-counties.geojson`, { signal: controller.signal })
      .then(response => {
        if (!response.ok) throw new Error('Could not load county boundaries');
        return response.json();
      }).then(setCounties).catch(() => { if (!controller.signal.aborted) setMapError(true); });
    return () => controller.abort();
  }, []);

  const countyIndex = useMemo(() => new Map(counties?.features.map(feature => [feature.properties.id, feature.properties])), [counties]);
  const found = useMemo(() => places.filter(place =>
    (!search.state || place.state === search.state) &&
    (!search.coast || place.coastMiles <= Number(search.coast)) &&
    (!search.church || place.parishMiles <= Number(search.church)) &&
    (!search.jobs || place.jobs[search.industry] >= Number(search.jobs)) &&
    (!search.lean || countyIndex.get(place.countyId)?.winner === search.lean) &&
    (!search.rent || place.rent <= Number(search.rent))
  ), [search, countyIndex]);
  const detail = places.find(place => place.id === selected);
  const comparison = places.filter(place => compared.includes(place.id));
  const filtersActive = Boolean(search.state || search.coast || search.church || search.jobs || search.lean || search.rent);

  function field<K extends keyof Search>(key: K, value: Search[K]) {
    setDraft(previous => ({ ...previous, [key]: value }));
  }

  function apply(next: Search) {
    setDraft(next);
    setSearch(next);
    setSelected(null);
    if (next.church || next.jobs || next.lean) setLayers(current => ({
      ...current, churches: current.churches || Boolean(next.church),
      industry: current.industry || Boolean(next.jobs), election: current.election || Boolean(next.lean),
    }));
  }

  const homeLink = new URL(window.location.href);
  homeLink.searchParams.delete('view');
  return <div className="places-app">
    <header className="header places-header">
      <a className="brand" href={homeLink.href} aria-label="FindHousing home"><span className="brand-icon"><Icon name="logo" size={23} /></span>FindHousing<span className="brand-dot">.</span></a>
      <nav aria-label="Main navigation">
        <a className="bp6-button bp6-minimal" href={homeLink.href}>NYC Rentals</a>
        <Button variant="minimal" icon="map" aria-current="page" text="Explore Places" />
      </nav>
    </header>
    <main className="places-main">
      <div className="places-intro">
        <div>
          <div className="location-label"><Icon name="pin" size={14} /> WEST COAST PILOT</div>
          <h1>Find a place to call home.</h1>
          <p>Compare towns by cost, surroundings, and local employment.</p>
        </div>
        <Tag className="snapshot-tag" icon="lab-test" minimal>Prototype · sample estimates</Tag>
      </div>

      <form className="places-filters" onSubmit={event => { event.preventDefault(); apply(draft); }}>
        <div className="places-filter-fields">
          <label>Region<HTMLSelect value={draft.state} onChange={e => field('state', e.currentTarget.value)}>
            <option value="">All three states</option><option value="WA">Washington</option><option value="OR">Oregon</option><option value="CA">California</option>
          </HTMLSelect></label>
          <label>Pacific coast<InputGroup type="number" min="0" step="any" placeholder="Max miles" value={draft.coast} onChange={e => field('coast', e.currentTarget.value)} /></label>
          <label>Catholic church<InputGroup type="number" min="0" step="any" placeholder="Max miles" value={draft.church} onChange={e => field('church', e.currentTarget.value)} /></label>
          <label>Industry<HTMLSelect value={draft.industry} onChange={e => field('industry', e.currentTarget.value as Industry)}>
            {Object.entries(industries).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
          </HTMLSelect></label>
          <label>County jobs<InputGroup type="number" min="0" step="1" placeholder="Minimum" value={draft.jobs} onChange={e => field('jobs', e.currentTarget.value)} /></label>
          <label>2024 county winner<HTMLSelect value={draft.lean} onChange={e => field('lean', e.currentTarget.value)}>
            <option value="">Either party</option><option>Republican</option><option>Democratic</option>
          </HTMLSelect></label>
          <label>Monthly rent<InputGroup type="number" min="0" step="any" placeholder="Max dollars" value={draft.rent} onChange={e => field('rent', e.currentTarget.value)} /></label>
        </div>
        <div className="places-filter-actions">
          <Button type="button" variant="minimal" icon="selection" text="Try the coastal search" disabled={!counties} onClick={() => apply(coastalSearch)} />
          {filtersActive && <Button type="button" variant="minimal" text="Clear filters" onClick={() => apply(emptySearch)} />}
          <Button type="submit" className="primary" intent="primary" icon="search" text="Find places" disabled={Boolean(draft.lean) && !counties} />
        </div>
      </form>

      <div className="places-workspace">
        <section className="places-map-panel" aria-label="Map and layers">
          <div className="places-layers">
            <div className="places-switches">
              {(Object.keys(layerLabels) as (keyof MapLayers)[]).map(layer => <Checkbox
                key={layer} checked={layers[layer]} label={layerLabels[layer]}
                onChange={e => { const checked = e.currentTarget.checked; setLayers(current => ({ ...current, [layer]: checked })); }}
              />)}
            </div>
            <div className="places-layer-selects">
              {layers.metrics && <HTMLSelect aria-label="Housing label" value={metric} onChange={e => setMetric(e.currentTarget.value as Metric)}>
                {Object.entries(metrics).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </HTMLSelect>}
              {layers.demographics && <HTMLSelect aria-label="Demographic label" value={demographic} onChange={e => setDemographic(e.currentTarget.value as Demographic)}>
                {Object.entries(demographics).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </HTMLSelect>}
            </div>
          </div>
          {mapError && <Callout intent="warning">County boundaries and county statistics could not be loaded.</Callout>}
          <div className="places-map-frame">
            <PlacesMap counties={counties} matches={found} layers={layers} metric={metric} demographic={demographic} industry={search.industry} selected={selected} onSelect={setSelected} />
            <div className="places-legend">
              {layers.election && <><strong>2024 county winner</strong><span><i className="legend-dem" />Democratic</span><span><i className="legend-rep" />Republican</span></>}
              {layers.industry && <span><i className="legend-jobs" />{industries[search.industry]} jobs · sample</span>}
              {layers.demographics && <span><i className="legend-demo" />{demographics[demographic]} · ACS 2020–24</span>}
            </div>
          </div>
        </section>

        <section className="places-results" aria-label="Matching places">
          <div className="places-results-heading">
            <div><h2>Places to explore</h2><span role="status">{found.length} {found.length === 1 ? 'town' : 'towns'}{filtersActive ? ' match' : ' in the pilot'}</span></div>
            <Button variant="outlined" icon="comparison" text={`Compare (${compared.length})`} disabled={compared.length < 2} onClick={() => setCompareOpen(true)} />
          </div>
          <div className="place-cards">
            {found.map(place => {
              const county = countyIndex.get(place.countyId);
              const inCompare = compared.includes(place.id);
              return <article key={place.id} className="place-card">
                <div className="place-card-title"><h3><button className="place-title-button" onClick={() => setSelected(place.id)}>{place.name}, {place.state}</button></h3>
                  {county?.winner && <span className={`winner-badge ${county.winner === 'Republican' ? 'winner-rep' : 'winner-dem'}`}>{county.winner === 'Republican' ? 'R' : 'D'} +{((county.margin ?? 0) * 100).toFixed(1)}</span>}
                </div>
                <p>{place.county} County · {place.coastMiles} mi to coast</p>
                <Facts place={place} />
                <div className="place-card-actions">
                  <span>{filtersActive && search.jobs ? `${place.jobs[search.industry].toLocaleString('en-US')} county jobs` : `Catholic church · ${place.parishMiles} mi`}</span>
                  <Button variant="minimal" small icon={inCompare ? 'tick' : 'plus'} aria-pressed={inCompare} disabled={!inCompare && compared.length >= 3}
                    aria-label={`${inCompare ? 'Remove' : 'Compare'} ${place.name}`} onClick={() => setCompared(current => inCompare ? current.filter(id => id !== place.id) : [...current, place.id])} />
                </div>
              </article>;
            })}
            {!found.length && <Callout icon="search" title="No towns match">Widen your distance, job, or budget limits to see more of the pilot.</Callout>}
          </div>
        </section>
      </div>
      <p className="places-footnote">County boundaries, election results, and demographics use published data. Housing values, jobs, places of interest, and distances are illustrative.</p>
    </main>

    <Dialog className="housing-dialog place-dialog" isOpen={Boolean(detail)} onClose={() => setSelected(null)} title={detail ? `${detail.name}, ${detail.state}` : 'Place details'}>
      {detail && <DialogBody>
        <p>{detail.county} County · {detail.coastMiles} mi to Pacific coast · {detail.parishMiles} mi to {detail.parish}</p>
        <Facts place={detail} />
        <h3>Industry employment · sample</h3>
        <dl className="place-facts">
          {Object.entries(industries).map(([id, label]) => <div key={id}><dt>{label}</dt><dd>{detail.jobs[id as Industry].toLocaleString('en-US')}</dd></div>)}
        </dl>
        <h3>County demographics</h3>
        <p>2020–2024 American Community Survey 5-year estimates</p>
        <dl className="place-facts">
          {Object.entries(demographics).map(([id, label]) => {
            const value = countyIndex.get(detail.countyId)?.demographics?.[id as Demographic];
            return <div key={id}><dt>{label}</dt><dd>{value === undefined ? 'Unavailable' : `${value.toFixed(1)}%`}</dd></div>;
          })}
        </dl>
        <p><a href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(detail.coordinates.join(','))}`} target="_blank" rel="noreferrer">Open town in Google Maps</a></p>
      </DialogBody>}
    </Dialog>
    <Dialog className="housing-dialog place-dialog" isOpen={compareOpen} onClose={() => setCompareOpen(false)} title="Compare towns">
      <DialogBody><div className="places-compare-scroll"><table className="places-compare">
        <thead><tr><th scope="col">Measure</th>{comparison.map(place => <th key={place.id} scope="col">{place.name}</th>)}</tr></thead>
        <tbody>
          {(Object.keys(metrics) as Metric[]).map(id => <tr key={id}><th scope="row">{metrics[id]}</th>{comparison.map(place => <td key={place.id}>{dollars.format(place[id])}</td>)}</tr>)}
          <tr><th scope="row">Pacific coast</th>{comparison.map(place => <td key={place.id}>{place.coastMiles} mi</td>)}</tr>
          <tr><th scope="row">Catholic church</th>{comparison.map(place => <td key={place.id}>{place.parishMiles} mi</td>)}</tr>
          <tr><th scope="row">{industries[search.industry]} jobs</th>{comparison.map(place => <td key={place.id}>{place.jobs[search.industry].toLocaleString('en-US')}</td>)}</tr>
          <tr><th scope="row">2024 county winner</th>{comparison.map(place => <td key={place.id}>{countyIndex.get(place.countyId)?.winner ?? 'Unavailable'}</td>)}</tr>
        </tbody>
      </table></div></DialogBody>
    </Dialog>
  </div>;
}
