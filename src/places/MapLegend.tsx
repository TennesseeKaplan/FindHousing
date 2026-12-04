import { useState } from 'react';
import { Button, Checkbox, HTMLSelect } from '@blueprintjs/core';
import { demographics, industries, metrics } from './data';
import type { Demographic, Industry, Metric } from './data';
import type { MapLayers } from './PlacesMap';

const ageGroups: Demographic[] = ['under18', 'age18to64', 'age65'];
const raceGroups = (Object.keys(demographics) as Demographic[]).filter(value => !ageGroups.includes(value));

export function MapLegend({ layers, onLayer, metric, onMetric, demographic, onDemographic, industry, onIndustry, winner, onWinner }: {
  layers: MapLayers;
  onLayer: (layer: keyof MapLayers, enabled: boolean) => void;
  metric: Metric;
  onMetric: (metric: Metric) => void;
  demographic: Demographic;
  onDemographic: (demographic: Demographic) => void;
  industry: Industry;
  onIndustry: (industry: Industry) => void;
  winner: string;
  onWinner: (winner: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const active = Object.values(layers).filter(Boolean).length;
  const toggle = (layer: keyof MapLayers, label: string) => <Checkbox checked={layers[layer]} label={label}
    onChange={event => onLayer(layer, event.currentTarget.checked)} />;
  const demographicChoices = (items: Demographic[]) => items.map(value => <Button key={value} variant="minimal"
    small active={layers.demographics && demographic === value} aria-pressed={layers.demographics && demographic === value}
    text={demographics[value]} onClick={() => { onLayer('demographics', true); onDemographic(value); }} />);

  return <aside className="map-legend" aria-label="Map legend">
    <Button icon="layers" className="legend-trigger" aria-expanded={open} aria-controls="place-legend-controls"
      onClick={() => setOpen(value => !value)} text={`Layers · ${active}`} />
    <div className="legend-controls" id="place-legend-controls" hidden={!open}>
      <details open>
        <summary>Election results</summary>
        {toggle('election', 'Show 2024 county winners')}
        <div className="legend-election">
          {['Democratic', 'Republican'].map(party => <button key={party} type="button" disabled={!layers.election}
            aria-pressed={winner === party} onClick={() => onWinner(winner === party ? '' : party)}>
            <i className={party === 'Democratic' ? 'legend-dem' : 'legend-rep'} />{party}
          </button>)}
        </div>
      </details>
      <details>
        <summary>Housing and income</summary>
        {toggle('metrics', 'Show housing and income')}
        <HTMLSelect aria-label="Housing label" fill value={metric} onChange={event => onMetric(event.currentTarget.value as Metric)}>
          {Object.entries(metrics).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </HTMLSelect>
      </details>
      <details>
        <summary>Demographics</summary>
        {toggle('demographics', 'Show demographics')}
        <details className="legend-nested">
          <summary>Age</summary>
          <div className="legend-options">{demographicChoices(ageGroups)}</div>
        </details>
        <details className="legend-nested">
          <summary>Race and Hispanic origin</summary>
          <div className="legend-options">{demographicChoices(raceGroups)}</div>
        </details>
      </details>
      <details>
        <summary>Local jobs</summary>
        {toggle('industry', 'Show local jobs')}
        <HTMLSelect aria-label="Mapped jobs by industry" fill value={industry} onChange={event => onIndustry(event.currentTarget.value as Industry)}>
          {Object.entries(industries).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </HTMLSelect>
      </details>
      <details>
        <summary>Points of interest</summary>
        {toggle('outdoors', 'Outdoor places')}
        {toggle('churches', 'Catholic churches')}
      </details>
    </div>
  </aside>;
}
