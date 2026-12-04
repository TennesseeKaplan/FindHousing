import { useId, useState } from 'react';
import type { ReactNode } from 'react';
import { Button, HTMLSelect, Switch } from '@blueprintjs/core';
import { crimeBreaks, crimeSource, demographics, metricBreaks, metrics, nationalMedians } from './data';
import type { Demographic, Metric } from './data';
import type { MapLayers } from './PlacesMap';

const ageGroups: Demographic[] = ['under18', 'age18to64', 'age65'];
const raceGroups = (Object.keys(demographics) as Demographic[]).filter(value => !ageGroups.includes(value));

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

export function MapLegend({ layers, onLayer, metric, onMetric, demographic, onDemographic, winner, onWinner, region, zoom, pickerOpen, onPicker }: {
  layers: MapLayers;
  region: string;
  zoom: number;
  pickerOpen: boolean;
  onPicker: (open: boolean) => void;
  onLayer: (layer: keyof MapLayers, enabled: boolean) => void;
  metric: Metric;
  onMetric: (metric: Metric) => void;
  demographic: Demographic;
  onDemographic: (demographic: Demographic) => void;
  winner: string;
  onWinner: (winner: string) => void;
}) {

  const [keyOpen, setKeyOpen] = useState(true);
  const isAge = ageGroups.includes(demographic);

  function chooseDemographic(value: Demographic) {
    onLayer('demographics', true);
    onDemographic(value);
  }

  return <>
    <aside className="layer-picker" aria-label="Map layers">
      <Button icon="layers" endIcon={pickerOpen ? 'chevron-up' : 'chevron-down'} className="layer-trigger"
        aria-expanded={pickerOpen} aria-controls="place-layer-controls" onClick={() => onPicker(!pickerOpen)} text="Layers" />
      <div className="layer-controls" id="place-layer-controls" hidden={!pickerOpen}>
        <p className="layer-section-label">County shading</p>
        <LayerRow label="Election results" enabled={layers.election} onChange={enabled => onLayer('election', enabled)}>
          <HTMLSelect aria-label="Show county winners" fill value={winner} onChange={event => {
            onLayer('election', true);
            onWinner(event.currentTarget.value);
          }}>
            <option value="">Both parties</option><option>Democratic</option><option>Republican</option>
          </HTMLSelect>
        </LayerRow>
        <LayerRow label="Demographics" enabled={layers.demographics} onChange={enabled => onLayer('demographics', enabled)}>
          <div className="layer-tabs" role="group" aria-label="Demographic type">
            <button type="button" aria-pressed={isAge} onClick={() => chooseDemographic(isAge ? demographic : 'age65')}>Age</button>
            <button type="button" aria-pressed={!isAge} onClick={() => chooseDemographic(isAge ? 'white' : demographic)}>Race and origin</button>
          </div>
          <HTMLSelect aria-label="Demographic measure" fill value={demographic} onChange={event => chooseDemographic(event.currentTarget.value as Demographic)}>
            {(isAge ? ageGroups : raceGroups).map(value => <option key={value} value={value}>{demographics[value]}</option>)}
          </HTMLSelect>
        </LayerRow>
        <p className="layer-section-label">Map overlays</p>
        <LayerRow label="Housing and income" enabled={layers.metrics} onChange={enabled => onLayer('metrics', enabled)}>
          <HTMLSelect aria-label="Housing label" fill value={metric} onChange={event => {
            onLayer('metrics', true);
            onMetric(event.currentTarget.value as Metric);
          }}>
            {Object.entries(metrics).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </HTMLSelect>
        </LayerRow>
        <LayerRow label="Reported violent crime" enabled={layers.crime} onChange={enabled => onLayer('crime', enabled)} />
        <LayerRow label="Outdoor places" enabled={layers.outdoors} onChange={enabled => onLayer('outdoors', enabled)} />
        <LayerRow label="Churches" enabled={layers.churches} onChange={enabled => onLayer('churches', enabled)} />
      </div>
    </aside>

    <aside className="map-key" aria-label="Map legend">
      <button type="button" aria-expanded={keyOpen} aria-controls="map-key-items" onClick={() => setKeyOpen(value => !value)}>
        Legend<span aria-hidden="true">{keyOpen ? '−' : '+'}</span>
      </button>
      <div id="map-key-items" className="map-key-items" hidden={!keyOpen}>
        {layers.election && <>
          {(!winner || winner === 'Democratic') && <span><i className="key-dem" />Democratic winner</span>}
          {(!winner || winner === 'Republican') && <span><i className="key-rep" />Republican winner</span>}
        </>}
        {layers.demographics && <div className="map-key-ramp">
          <span>{demographics[demographic]}</span>
          <i aria-hidden="true" /><div><span>0% · lower</span><span>100% · higher</span></div>
        </div>}
        {layers.metrics && region !== 'US' && zoom >= 6 && <div className="map-key-outlines">
          <span>{metrics[metric]}</span>
          <small>U.S. median ${nationalMedians[metric].toLocaleString('en-US')}</small>
            <small>Denser dots show higher values.</small>
            <small>Tier breaks at ${metricBreaks[metric][0].toLocaleString()} and ${metricBreaks[metric][1].toLocaleString()}</small>
        </div>}
        {layers.crime && <div className="map-key-outlines">
          <span>Reported violent crime · 2025</span>
          {region === 'US' ? <small>Choose a state to see county rates.</small> : <>
            <small>Offenses per 100,000</small>
            {[
              `Under ${crimeBreaks[0]}`,
              `${crimeBreaks[0]}–${crimeBreaks[1] - 1}`,
              `${crimeBreaks[1]}–${crimeBreaks[2] - 1}`,
              `${crimeBreaks[2]} and up`,
            ].map((label, index) => <span key={label}>
              <i className="crime-key-swatch" style={{ backgroundSize: `${[10, 8, 5, 3][index]}px ${[10, 8, 5, 3][index]}px` }} />{label}
            </span>)}
            <small>Blank means unavailable or coverage below 90%.</small>
          </>}
          <small><a href={crimeSource} target="_blank" rel="noreferrer">FBI UCR · Probative Growth</a></small>
        </div>}
        {layers.outdoors && region !== 'US' && zoom >= 7 && <span><i className="key-outdoors">▲</i>Outdoor places</span>}
        {layers.churches && region !== 'US' && zoom >= 7 && <span><i className="key-church">✚</i>Churches</span>}
        {!layers.election && !layers.demographics && (region === 'US' || (!layers.crime && (!layers.metrics || zoom < 6) && (zoom < 7 || (!layers.outdoors && !layers.churches)))) && <span><i className="key-base" />County boundaries</span>}
      </div>
    </aside>
  </>;
}
