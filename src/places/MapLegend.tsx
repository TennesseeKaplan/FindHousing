import { useId, useState } from 'react';
import type { ReactNode } from 'react';
import { Button, HTMLSelect, Switch } from '@blueprintjs/core';
import { ageColors, crimeBreaks, crimeSource, currentIncomeSource, civicElectionSource, demographics, election2026Source, electionContests, marketRentSource, metricBreaks, metrics, nationalMedians, populationSource, reverentMassSource, rentColors, rentLabels, rentSources } from './data';
import type { Demographic, DemographicLayer, ElectionContest, Metric } from './data';
import type { MapLayers } from './PlacesMap';

const ageGroups: Demographic[] = ['under18', 'age18to64', 'age65'];
const raceGroups = (Object.keys(demographics) as Demographic[]).filter(value => !ageGroups.includes(value) && value !== 'other');

const mapSources = [
  ['Terrain and water', 'USGS The National Map', 'https://www.usgs.gov/programs/national-geospatial-program/national-map', 'Live tiles'],
  ['County Boundaries', 'U.S. Census Bureau', 'https://www.census.gov/geographies/mapping-files/time-series/geo/cartographic-boundary.2025.html', '2025'],
  ['Rent paid, home values, income fallback', 'American Community Survey', 'https://www.census.gov/programs-surveys/acs/data/summary-file.2024.html', '2020–2024'],
  ['Typical market rent', 'Zillow Research ZORI', marketRentSource, 'October 2026 · covered counties'],
  ['Household income', 'American Community Survey', currentIncomeSource, '2025 · 1-year where published'],
  ['Age and race', 'Census Population Estimates', populationSource, 'Vintage 2025 · July population'],
  ['2026 Senate and governors', 'Call the Map · CC BY 4.0', election2026Source, 'State and county official reporting feeds'],
  ['2026 election data contributor', 'civicAPI', civicElectionSource, 'Some 2026 returns'],
  ['Private employment', 'BLS QCEW', 'https://www.bls.gov/cew/downloadable-data-files.htm', '2025 · selected counties'],
  ['Presidential vote', 'MIT Election Lab', 'https://doi.org/10.7910/DVN/VOQCHQ', '2024 presidential'],
  ['Reported Violent Crime', 'FBI UCR via Probative Growth', crimeSource, '2025 · at least 90% reported coverage'],
  ['New York violent crime', 'NY State DCJS', 'https://data.ny.gov/d/34dd-6g2j', '2024 · NYC boroughs'],
  ['Walkability', 'EPA National Walkability Index', 'https://www.epa.gov/smartgrowth/smart-location-mapping#walkability', '2021 index · county average'],
  ['Outdoor Places', 'USGS GNIS', 'https://www.usgs.gov/us-board-on-geographic-names/download-gnis-data', 'Some locations from the 2021 archive'],
  ['Catholic Churches', 'Reverent Catholic Mass', reverentMassSource, 'U.S. locations from the curated directory'],
] as const;

function LayerRow({ label, enabled, onChange, children }: {
  label: string;
  enabled: boolean;
  onChange: (enabled: boolean) => void;
  children?: ReactNode;
}) {
  const [expanded, setExpanded] = useState(false);
  const id = useId();

  return <div className="layer-row">
    <div className="layer-row-heading">
      <Switch checked={enabled} label={label} onChange={event => onChange(event.currentTarget.checked)} />
      {children && <Button variant="minimal" small icon={expanded ? 'chevron-down' : 'chevron-right'}
        aria-label={`${expanded ? 'Hide' : 'Show'} ${label} options`} aria-expanded={expanded} aria-controls={id}
        onClick={() => setExpanded(current => !current)} />}
    </div>
    {children && <div className="layer-options" id={id} hidden={!expanded}>{children}</div>}
  </div>;
}

export function MapLegend({ layers, onLayer, metric, onMetric, demographic, onDemographic, winner, onWinner, contest, onContest, region, zoom, pickerOpen, onPicker }: {
  layers: MapLayers;
  region: string;
  zoom: number;
  pickerOpen: boolean;
  onPicker: (open: boolean) => void;
  onLayer: (layer: keyof MapLayers, enabled: boolean) => void;
  metric: Metric;
  onMetric: (metric: Metric) => void;
  demographic: DemographicLayer;
  onDemographic: (demographic: DemographicLayer) => void;
  winner: string;
  contest: ElectionContest;
  onContest: (value: ElectionContest) => void;
  onWinner: (winner: string) => void;
}) {

  const [keyOpen, setKeyOpen] = useState(true);
  const [tab, setTab] = useState<'layers' | 'sources'>('layers');
  const [race, setRace] = useState<Demographic>('white');
  const isAge = demographic === 'medianAge';

  function chooseDemographic(value: DemographicLayer) {
    onLayer('demographics', true);
    onDemographic(value);
  }

  return <>
    <aside className="layer-picker" aria-label="Map Layers">
      <Button icon="layers" endIcon={pickerOpen ? 'chevron-up' : 'chevron-down'} className="layer-trigger"
        aria-expanded={pickerOpen} aria-controls="place-layer-controls" onClick={() => onPicker(!pickerOpen)} text="Layers" />
      <div className="layer-controls" id="place-layer-controls" hidden={!pickerOpen}>
        <div className="layer-tabs source-tabs" role="tablist" aria-label="Layer Information" onKeyDown={event => {
          if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
          event.preventDefault();
          const next = event.key === 'Home' ? 'layers' : event.key === 'End' ? 'sources' : tab === 'layers' ? 'sources' : 'layers';
          setTab(next);
          event.currentTarget.querySelector<HTMLButtonElement>(`#map-tab-${next}`)?.focus();
        }}>
          {(['layers', 'sources'] as const).map(id => <button key={id} type="button" role="tab" id={`map-tab-${id}`}
            aria-selected={tab === id} aria-controls={`map-panel-${id}`} tabIndex={tab === id ? 0 : -1}
            onClick={() => setTab(id)}>{id === 'layers' ? 'Layers' : 'Sources'}</button>)}
        </div>
        <div role="tabpanel" id="map-panel-layers" aria-labelledby="map-tab-layers" hidden={tab !== 'layers'}>
        <p className="layer-section-label">County Shading</p>
        <LayerRow label="Election Results" enabled={layers.election} onChange={enabled => onLayer('election', enabled)}>
          <HTMLSelect aria-label="Map Election Contest" fill value={contest} onChange={event => {
            onLayer('election', true);
            onContest(event.currentTarget.value as ElectionContest);
          }}>
            {Object.entries(electionContests).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
          </HTMLSelect>
          <HTMLSelect aria-label="Show Election Winners" fill value={winner} onChange={event => {
            onLayer('election', true);
            onWinner(event.currentTarget.value);
          }}>
            <option value="">Both Parties</option><option>Democratic</option><option>Republican</option>
          </HTMLSelect>
        </LayerRow>
        <LayerRow label="Demographics" enabled={layers.demographics} onChange={enabled => onLayer('demographics', enabled)}>
          <div className="layer-tabs" role="group" aria-label="Demographic Type">
            <button type="button" aria-pressed={isAge} onClick={() => chooseDemographic('medianAge')}>Age</button>
            <button type="button" aria-pressed={!isAge} onClick={() => chooseDemographic(race)}>Race</button>
          </div>
          {isAge ? <small>Median Age · Census Vintage 2025.</small> :
            <HTMLSelect aria-label="Race and Hispanic Origin" fill value={race} onChange={event => {
              const selected = event.currentTarget.value as Demographic;
              setRace(selected);
              chooseDemographic(selected);
            }}>
              {raceGroups.map(value => <option key={value} value={value}>{demographics[value]}</option>)}
            </HTMLSelect>}
        </LayerRow>
        <p className="layer-section-label">Map Overlays</p>
        <LayerRow label="Housing and Income" enabled={layers.metrics} onChange={enabled => onLayer('metrics', enabled)}>
          <HTMLSelect aria-label="Housing Measure" fill value={metric} onChange={event => {
            onLayer('metrics', true);
            onMetric(event.currentTarget.value as Metric);
          }}>
            {Object.entries(metrics).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </HTMLSelect>
        </LayerRow>
        <LayerRow label="Walkability" enabled={layers.walkability} onChange={enabled => onLayer('walkability', enabled)} />
        <LayerRow label="Reported Violent Crime" enabled={layers.crime} onChange={enabled => onLayer('crime', enabled)} />
        <LayerRow label="Outdoor Places" enabled={layers.outdoors} onChange={enabled => onLayer('outdoors', enabled)} />
        <LayerRow label="Catholic Churches" enabled={layers.churches} onChange={enabled => onLayer('churches', enabled)}>
          <a href={reverentMassSource} target="_blank" rel="noreferrer">Reverent Catholic Mass directory</a>
        </LayerRow>
        </div>
        <div role="tabpanel" id="map-panel-sources" aria-labelledby="map-tab-sources" hidden={tab !== 'sources'}>
          <table className="map-source-table">
            <thead><tr><th scope="col">Data</th><th scope="col">Source and Vintage</th></tr></thead>
            <tbody>{mapSources.map(([label, source, href, vintage]) => <tr key={label}>
              <th scope="row">{label}</th>
              <td><a href={href} target="_blank" rel="noreferrer">{source}</a><small>{vintage}</small></td>
            </tr>)}</tbody>
          </table>
        </div>
      </div>
    </aside>

    <aside className="map-key" aria-label="Map Legend">
      <button type="button" aria-expanded={keyOpen} aria-controls="map-key-items" onClick={() => setKeyOpen(value => !value)}>
        Legend<span aria-hidden="true">{keyOpen ? '−' : '+'}</span>
      </button>
      <div id="map-key-items" className="map-key-items" hidden={!keyOpen}>
        {layers.election && <>
          <span>{electionContests[contest]}</span>
          {contest !== 'president2024' && <small>Purple marks other winners. Neutral means no mapped winner.</small>}
          {(!winner || winner === 'Democratic') && <span><i className="key-dem" />Democratic winner</span>}
          {(!winner || winner === 'Republican') && <span><i className="key-rep" />Republican winner</span>}
        </>}
        {layers.demographics && (demographic === 'medianAge'
          ? <div className="map-key-outlines">
            <span>Median Age</span><small>Census Vintage 2025</small>
            {['Under 35', '35–39', '40–44', '45 and up'].map((label, index) =>
              <span key={label}><i className="age-key-swatch" style={{ background: ageColors[index] }} />{label}</span>)}
          </div>
          : <div className="map-key-ramp">
            <span>{demographics[demographic]}</span>
            <i aria-hidden="true" /><div><span>0% · lower</span><span>100% · higher</span></div>
          </div>)}
        {layers.metrics && (region === 'US' ? metric === 'marketRent' : zoom >= 6) && <div className="map-key-outlines">
          <span>{metrics[metric]}</span>
          {metric === 'marketRent'
            ? <>
              {(['zillow', 'acs'] as const).map(kind => <span key={kind}>
                <i className="rent-key-dot" style={{ backgroundColor: rentColors[kind] }} aria-hidden="true" />
                <a href={rentSources[kind]} target="_blank" rel="noreferrer">{rentLabels[kind]}</a>
              </span>)}
              <small>Census fills gaps in Zillow coverage. Blank means neither source has a figure.</small>
            </>
            : nationalMedians[metric] != null && <small>U.S. median ${nationalMedians[metric]?.toLocaleString('en-US')}</small>}
          {metric === 'income' && <small>ACS 2025 where available. Earlier figures elsewhere.</small>}
            <small>Denser dots show higher values.</small>
            <small>Tier breaks at ${metricBreaks[metric][0].toLocaleString()} and ${metricBreaks[metric][1].toLocaleString()}</small>
        </div>}
        {layers.crime && <div className="map-key-outlines">
          <span>Reported Violent Crime</span>
          <small>2025 nationally · NYC 2024</small>
          <>
            <small>Offenses per 100,000</small>
            {[
              `Under ${crimeBreaks[0]}`,
              `${crimeBreaks[0]}–${crimeBreaks[1] - 1}`,
              `${crimeBreaks[1]}–${crimeBreaks[2] - 1}`,
              `${crimeBreaks[2]} and up`,
            ].map((label, index) => <span key={label}>
              <i className="crime-key-swatch" style={{ backgroundSize: `${[10, 8, 5, 3][index]}px ${[10, 8, 5, 3][index]}px` }} />{label}
            </span>)}
            <span><i className="crime-key-swatch crime-key-ny" />NYC boroughs · NY State, 2024</span>
            <small>Red shows the 2025 FBI-based rates. Blanks mean unavailable or coverage below 90%.</small>
          </>
          <small><a href={crimeSource} target="_blank" rel="noreferrer">FBI UCR · Probative Growth</a></small>
        </div>}
        {layers.walkability && <div className="map-key-outlines">
          <span>Walkability · EPA</span><small>Denser green hatches show higher scores</small>
          {['Under 6', '6 to under 10', '10 to under 14', '14 and up'].map((label, index) =>
            <span key={label}><i className="walk-key-swatch" style={{ backgroundSize: `${[9, 7, 5, 3][index]}px ${[9, 7, 5, 3][index]}px` }} />{label}</span>)}
        </div>}
        {layers.outdoors && region !== 'US' && zoom >= 7 && <span><i className="key-outdoors">▲</i>Outdoor Places</span>}
        {layers.churches && <div className="map-key-outlines">
          <span><i className="key-church church-key-swatch">✚</i>Catholic Churches</span>
          {zoom < 7 && <small>Nearby locations are grouped.</small>}
          <small>Provided by <a href={reverentMassSource} target="_blank" rel="noreferrer">Reverent Catholic Mass</a></small>
        </div>}
        {!layers.election && !layers.demographics && !layers.crime && !layers.walkability && (region === 'US' || ( (!layers.metrics || zoom < 6) && (zoom < 7 || (!layers.outdoors && !layers.churches)))) && <span><i className="key-base" />County Boundaries</span>}
      </div>
    </aside>
  </>;
}
