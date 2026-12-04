import { useId, useState } from 'react';
import type { ReactNode } from 'react';
import { Button, Checkbox, HTMLSelect } from '@blueprintjs/core';
import { demographics, industries, metrics } from './data';
import type { Demographic, Industry, Metric } from './data';
import type { MapLayers } from './PlacesMap';

const ageGroups: Demographic[] = ['under18', 'age18to64', 'age65'];
const raceGroups = (Object.keys(demographics) as Demographic[]).filter(value => !ageGroups.includes(value));

function LegendGroup({ label, checked, mixed, defaultOpen = false, onToggle, children }: {
  label: string;
  checked: boolean;
  mixed?: boolean;
  defaultOpen?: boolean;
  onToggle: (enabled: boolean) => void;
  children: ReactNode;
}) {
  const [expanded, setExpanded] = useState(defaultOpen);
  const contentId = useId();
  return <div className="legend-group">
    <div className="legend-group-heading">
      <Checkbox checked={checked} indeterminate={mixed} label={label} onChange={event => onToggle(event.currentTarget.checked)} />
      <Button variant="minimal" small icon={expanded ? 'chevron-down' : 'chevron-right'}
        aria-label={`${expanded ? 'Collapse' : 'Expand'} ${label}`} aria-expanded={expanded}
        aria-controls={contentId} onClick={() => setExpanded(value => !value)} />
    </div>
    <div className="legend-group-content" id={contentId} hidden={!expanded}>{children}</div>
  </div>;
}

export function MapLegend({ layers, onLayer, onOutdoors, metric, onMetric, demographic, onDemographic, industry, onIndustry, winner, onWinner }: {
  layers: MapLayers;
  onLayer: (layer: keyof MapLayers, enabled: boolean) => void;
  onOutdoors: (enabled: boolean) => void;
  metric: Metric;
  onMetric: (metric: Metric) => void;
  demographic: Demographic;
  onDemographic: (demographic: Demographic) => void;
  industry: Industry;
  onIndustry: (industry: Industry) => void;
  winner: string;
  onWinner: (winner: string) => void;
}) {
  const [open, setOpen] = useState(true);
  const active = Object.values(layers).filter(Boolean).length;
  function chooseDemographic(value: Demographic) {
    onLayer('demographics', true);
    onDemographic(value);
  }

  function demographicGroup(label: string, values: Demographic[]) {
    return <LegendGroup label={label} checked={layers.demographics && values.includes(demographic)}
      onToggle={enabled => {
        if (enabled) chooseDemographic(values.includes(demographic) ? demographic : values[0]);
        else onLayer('demographics', false);
      }}>
      <div className="legend-options">
        {values.map(value => <Button key={value} variant="minimal" small
          active={layers.demographics && demographic === value}
          aria-pressed={layers.demographics && demographic === value}
          text={demographics[value]} onClick={() => chooseDemographic(value)} />)}
      </div>
    </LegendGroup>;
  }

  return <aside className="map-legend" aria-label="Map legend">
    <Button icon="layers" endIcon={open ? 'chevron-up' : 'chevron-down'} className="legend-trigger"
      aria-expanded={open} aria-controls="place-legend-controls" onClick={() => setOpen(value => !value)} text={`Layers · ${active}`} />
    <div className="legend-controls" id="place-legend-controls" hidden={!open}>
      <LegendGroup label="Election results" checked={layers.election} defaultOpen onToggle={enabled => onLayer('election', enabled)}>
        <div className="legend-election">
          {['Democratic', 'Republican'].map(party => <button key={party} type="button"
            aria-pressed={layers.election && winner === party} onClick={() => {
              onLayer('election', true);
              onWinner(layers.election && winner === party ? '' : party);
            }}>
            <i className={party === 'Democratic' ? 'legend-dem' : 'legend-rep'} />{party}
          </button>)}
        </div>
      </LegendGroup>
      <LegendGroup label="Housing and income" checked={layers.metrics} onToggle={enabled => onLayer('metrics', enabled)}>
        <HTMLSelect aria-label="Housing label" fill value={metric} onChange={event => {
          onLayer('metrics', true);
          onMetric(event.currentTarget.value as Metric);
        }}>
          {Object.entries(metrics).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </HTMLSelect>
      </LegendGroup>
      <LegendGroup label="Demographics" checked={layers.demographics} onToggle={enabled => onLayer('demographics', enabled)}>
        <div className="legend-nested">
          {demographicGroup('Age', ageGroups)}
          {demographicGroup('Race and Hispanic origin', raceGroups)}
        </div>
      </LegendGroup>
      <LegendGroup label="Local jobs" checked={layers.industry} onToggle={enabled => onLayer('industry', enabled)}>
        <HTMLSelect aria-label="Mapped jobs by industry" fill value={industry} onChange={event => {
          onLayer('industry', true);
          onIndustry(event.currentTarget.value as Industry);
        }}>
          {Object.entries(industries).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </HTMLSelect>
      </LegendGroup>
      <LegendGroup label="Points of interest" checked={layers.outdoors && layers.churches}
        mixed={layers.outdoors !== layers.churches} onToggle={onOutdoors}>
        <Checkbox checked={layers.outdoors} label="Outdoor places" onChange={event => onLayer('outdoors', event.currentTarget.checked)} />
        <Checkbox checked={layers.churches} label="Catholic churches" onChange={event => onLayer('churches', event.currentTarget.checked)} />
      </LegendGroup>
    </div>
  </aside>;
}
