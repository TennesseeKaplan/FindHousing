import { useEffect, useRef } from 'react';
import L from 'leaflet';
import type { FeatureCollection, Geometry } from 'geojson';
import 'leaflet/dist/leaflet.css';
import { demographics, points } from './data';
import type { CountyProperties, Demographic, Industry, Metric, MetricsSnapshot, Place } from './data';

export type CountyCollection = FeatureCollection<Geometry, CountyProperties>;

export interface MapLayers {
  election: boolean;
  metrics: boolean;
  outdoors: boolean;
  churches: boolean;
  industry: boolean;
  demographics: boolean;
}

const coastBounds = L.latLngBounds([37.4, -126], [49.1, -117]);

export function PlacesMap({ counties, snapshot, matches, layers, metric, demographic, industry, selected, onSelect }: {
  counties: CountyCollection | null;
  snapshot: MetricsSnapshot | null;
  matches: Place[];
  layers: MapLayers;
  metric: Metric;
  demographic: Demographic;
  industry: Industry;
  selected: string | null;
  onSelect: (id: string) => void;
}) {
  const container = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const select = useRef(onSelect);

  useEffect(() => { select.current = onSelect; }, [onSelect]);

  useEffect(() => {
    if (!container.current) return;
    const instance = L.map(container.current, {
      scrollWheelZoom: false, zoomSnap: 0.25, minZoom: 3, maxZoom: 12,
    }).fitBounds(coastBounds, { padding: [12, 18] });
    map.current = instance;
    instance.attributionControl.setPrefix(false);
    instance.attributionControl.addAttribution(
      '<a href="https://www.census.gov/geographies/mapping-files/time-series/geo/cartographic-boundary.html">U.S. Census boundaries</a> · <a href="https://doi.org/10.7910/DVN/VOQCHQ">MIT Election Lab</a>',
    );
    const observer = new ResizeObserver(() => instance.invalidateSize({ pan: false }));
    observer.observe(container.current);
    return () => { observer.disconnect(); instance.remove(); map.current = null; };
  }, []);

  useEffect(() => {
    const instance = map.current;
    if (!instance) return;
    const countyIndex = new Map(counties?.features.map(feature => [feature.properties.id, feature.properties]));
    const visible = new Set(matches.map(place => place.countyId));
    const layer = L.layerGroup().addTo(instance);
    if (counties) L.geoJSON(counties, {
      style: feature => {
        const county = feature?.properties as CountyProperties | undefined;
        const winner = county?.winner;
        const active = county ? visible.has(county.id) : false;
        const demographicShare = layers.demographics ? county?.demographics?.[demographic] : undefined;
        const demographicColor = demographicShare === undefined ? '#dce5da'
          : `hsl(42 62% ${92 - demographicShare * 0.5}%)`;
        const tint = winner === 'Republican' ? '#d78075' : winner === 'Democratic' ? '#719bc6' : '#dce5dd';
        return {
          color: '#ffffff', weight: active ? 1.4 : 0.75,
          fillColor: layers.election ? tint : demographicColor,
          fillOpacity: active ? 0.95 : layers.election ? 0.38 + (county?.margin ?? 0) * 0.38 : 0.8,
        };
      },
      onEachFeature: (feature, countyLayer) => {
        const county = feature.properties as CountyProperties;
        const label = document.createElement('span');
        label.textContent = layers.election && county.winner
          ? `${county.name} County · ${county.winner} +${((county.margin ?? 0) * 100).toFixed(1)} pp`
          : `${county.name} County`;
        if (layers.demographics && county.demographics) {
          label.append(` · ${demographics[demographic]} ${county.demographics[demographic].toFixed(1)}%`);
        }
        countyLayer.bindTooltip(label, { sticky: true });
      },
    }).addTo(layer);

    for (const [position, abbreviation] of [
      [[47.15, -120.4], 'WA'], [[44.05, -120.75], 'OR'], [[38.0, -120.3], 'CA'],
    ] as [[number, number], string][]) {
      L.marker(position, {
        interactive: false, keyboard: false,
        icon: L.divIcon({ className: 'place-state-label', html: abbreviation, iconSize: [26, 16] }),
      }).addTo(layer);
    }

    if (layers.outdoors) {
      for (const point of points) {
        L.marker(point.coordinates, {
          icon: L.divIcon({ className: 'place-poi', html: point.icon, iconSize: [21, 21] }),
          title: point.name,
        }).bindTooltip(point.name).addTo(layer);
      }
    }
    for (const place of matches) {
      const countyMetrics = snapshot?.counties[place.countyId];
      const jobs = countyMetrics?.privateJobs?.[industry];
      if (layers.industry && jobs != null) {
        L.circleMarker(place.coordinates, {
          radius: 11 + Math.min(20, Math.sqrt(jobs) / 4),
          color: '#8e5926', weight: 1.5, fillColor: '#eeb973', fillOpacity: 0.38, interactive: false,
        }).addTo(layer);
      }
      if (layers.churches) {
        const parish: [number, number] = [place.coordinates[0] - 0.018, place.coordinates[1] + 0.024];
        L.marker(parish, {
          icon: L.divIcon({ className: 'place-poi church-poi', html: '✚', iconSize: [19, 19] }),
          title: place.parish,
        }).bindTooltip(place.parish).addTo(layer);
      }
      const value = countyMetrics?.housing[metric]?.estimate;
      const hasMetric = layers.metrics && value != null;
      const demographicValue = layers.demographics ? countyIndex.get(place.countyId)?.demographics?.[demographic] : undefined;
      const label = value == null ? '' : value >= 10000 ? `$${Math.round(value / 1000)}k` : `$${value.toLocaleString('en-US')}`;
      L.marker(place.coordinates, {
        icon: L.divIcon({
          className: `place-pin ${selected === place.id ? 'place-pin-selected' : ''} ${hasMetric || demographicValue !== undefined ? '' : 'place-dot'}`,
          html: [hasMetric ? label : '', demographicValue === undefined ? '' : `<span class="demographic-pin">${demographicValue.toFixed(1)}%</span>`].join(''),
          iconSize: hasMetric && demographicValue !== undefined ? [105, 27] : hasMetric || demographicValue !== undefined ? [67, 27] : [13, 13],
        }),
        title: `View ${place.name}, ${place.state}`,
        zIndexOffset: selected === place.id ? 1000 : 200,
      }).on('click', () => select.current(place.id)).addTo(layer);
    }
    return () => { layer.remove(); };
  }, [counties, snapshot, matches, layers, metric, demographic, industry, selected]);

  return <div className="places-map" ref={container} role="region" aria-label="West Coast map with county and place layers" />;
}
