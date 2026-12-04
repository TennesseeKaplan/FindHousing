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

export type MapFocus = { type: 'overview' | 'results' } | { type: 'county'; id: string; popup?: L.LatLng };

const coastBounds = L.latLngBounds([37.4, -126], [49.1, -117]);
const stateLabels: [[number, number], string][] = [
  [[47.15, -120.4], 'WA'], [[44.05, -120.75], 'OR'], [[38.0, -120.3], 'CA'],
];

export function PlacesMap({ counties, snapshot, matches, layers, metric, demographic, industry, winner, selected, focus, onSelect, onDetails }: {
  counties: CountyCollection | null;
  snapshot: MetricsSnapshot | null;
  matches: Place[];
  layers: MapLayers;
  metric: Metric;
  demographic: Demographic;
  industry: Industry;
  winner: string;
  selected: string | null;
  focus: MapFocus;
  onSelect: (county: CountyProperties, position: L.LatLng) => void;
  onDetails: (countyId: string) => void;
}) {
  const container = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const countyPaths = useRef(new Map<string, L.Polygon>());
  const select = useRef(onSelect);
  const lastFocus = useRef<MapFocus | null>(null);

  useEffect(() => { select.current = onSelect; }, [onSelect]);

  useEffect(() => {
    if (!container.current) return;
    const instance = L.map(container.current, {
      scrollWheelZoom: false, zoomControl: false, zoomSnap: 0.25, minZoom: 3, maxZoom: 12,
    }).fitBounds(coastBounds, { padding: [12, 18] });
    L.control.zoom({ position: 'bottomright' }).addTo(instance);
    map.current = instance;
    instance.attributionControl.setPrefix(false);
    instance.attributionControl.addAttribution(
      '<a href="https://www.census.gov/geographies/mapping-files/time-series/geo/cartographic-boundary.html">Census</a> · <a href="https://doi.org/10.7910/DVN/VOQCHQ">MIT Election Lab</a>',
    );
    const observer = new ResizeObserver(() => instance.invalidateSize({ pan: false }));
    observer.observe(container.current);
    return () => { observer.disconnect(); instance.remove(); map.current = null; };
  }, []);

  useEffect(() => {
    const instance = map.current;
    if (!instance || !counties) return;
    const layer = L.geoJSON(counties, {
      onEachFeature: (feature, countyLayer) => {
        const county = feature.properties;
        const path = countyLayer as L.Polygon;
        countyPaths.current.set(county.id, path);
        path.on('click', (event: L.LeafletMouseEvent) => select.current(county, event.latlng));
      },
    }).addTo(instance);
    for (const feature of counties.features) {
      const county = feature.properties;
      const element = countyPaths.current.get(county.id)?.getElement();
      if (!element) continue;
      element.classList.add('county-shape');
      element.setAttribute('data-county-id', county.id);
      element.setAttribute('tabindex', '0');
      element.setAttribute('role', 'button');
      element.setAttribute('aria-label', `${county.name} County`);
      element.addEventListener('keydown', event => {
        if (event instanceof KeyboardEvent && (event.key === 'Enter' || event.key === ' ')) {
          event.preventDefault();
          event.stopPropagation();
          const path = countyPaths.current.get(county.id);
          if (path) select.current(county, path.getBounds().getCenter());
        }
      });
    }
    return () => { layer.remove(); countyPaths.current.clear(); };
  }, [counties]);

  useEffect(() => {
    if (!counties) return;
    for (const feature of counties.features) {
      const county = feature.properties;
      const path = countyPaths.current.get(county.id);
      if (!path) continue;
      const isSelected = county.id === selected;
      const share = layers.demographics ? county.demographics?.[demographic] : undefined;
      const electionColor = county.winner === 'Republican' ? '#d77568' : county.winner === 'Democratic' ? '#719cc7' : '#a8bc9c';
      const useElection = layers.election && (!winner || county.winner === winner);
      path.setStyle({
        color: isSelected ? '#1b422f' : '#f5faf3',
        weight: isSelected ? 3.5 : 0.85,
        fillColor: useElection ? electionColor : share !== undefined ? `hsl(43 64% ${89 - share * 0.5}%)` : '#a8bc9c',
        fillOpacity: isSelected ? 1 : useElection ? 0.45 + (county.margin ?? 0) * 0.38 : 0.93,
      });
      const element = path.getElement();
      element?.classList.toggle('county-selected', isSelected);
      element?.setAttribute('aria-pressed', String(isSelected));
      const label = document.createElement('span');
      label.textContent = `${county.name} County`;
      if (useElection && county.winner) label.append(` · ${county.winner} +${((county.margin ?? 0) * 100).toFixed(1)} pp`);
      if (share !== undefined) label.append(` · ${demographics[demographic]} ${share.toFixed(1)}%`);
      if (path.getTooltip()) path.setTooltipContent(label);
      else path.bindTooltip(label, { sticky: true });
    }
    if (selected) countyPaths.current.get(selected)?.bringToFront();
  }, [counties, demographic, layers, selected, winner]);

  useEffect(() => {
    const instance = map.current;
    if (!instance || !counties || lastFocus.current === focus) return;
    lastFocus.current = focus;
    instance.stop();
    instance.closePopup();
    if (focus.type === 'county') {
      const bounds = countyPaths.current.get(focus.id)?.getBounds();
      if (bounds?.isValid()) instance.fitBounds(bounds, { maxZoom: 9, padding: [34, 44], animate: true });
    } else if (focus.type === 'results' && matches.length) {
      const bounds = L.latLngBounds(matches.map(place => place.coordinates));
      if (matches.length === 1) {
        const county = countyPaths.current.get(matches[0].countyId);
        if (county) bounds.extend(county.getBounds());
      }
      instance.fitBounds(bounds, { maxZoom: 9, padding: [45, 52], animate: true });
    } else if (focus.type === 'overview') {
      instance.fitBounds(coastBounds, { padding: [12, 18], animate: true });
    }
  }, [counties, focus, matches]);

  useEffect(() => {
    const instance = map.current;
    if (!instance || focus.type !== 'county' || !focus.popup || !counties) return;
    const county = counties.features.find(feature => feature.properties.id === focus.id)?.properties;
    if (!county) return;

    const card = document.createElement('div');
    card.className = 'county-popup-card';
    const title = document.createElement('strong');
    title.textContent = `${county.name} County`;
    const figures = document.createElement('dl');
    const housing = snapshot?.counties[focus.id]?.housing;
    for (const [label, value] of [
      ['Median rent', housing?.rent?.estimate],
      ['Median home value', housing?.home?.estimate],
    ] as const) {
      const term = document.createElement('dt');
      const estimate = document.createElement('dd');
      term.textContent = label;
      estimate.textContent = value == null ? 'Unavailable' : `$${value.toLocaleString('en-US')}`;
      figures.append(term, estimate);
    }
    const source = document.createElement('small');
    source.textContent = 'ACS ’20–’24';
    const details = document.createElement('button');
    details.type = 'button';
    details.textContent = 'County details';
    details.addEventListener('click', () => onDetails(focus.id));
    card.append(title, figures, source, details);
    const popup = L.popup({ autoPan: false, maxWidth: 240, className: 'county-popup' })
      .setLatLng(focus.popup)
      .setContent(card)
      .openOn(instance);
    return () => { popup.remove(); };
  }, [counties, focus, snapshot, onDetails]);

  useEffect(() => {
    const instance = map.current;
    if (!instance) return;
    const countyIndex = new Map(counties?.features.map(feature => [feature.properties.id, feature.properties]));
    const layer = L.layerGroup().addTo(instance);
    function mark(coordinates: [number, number], className: string, html: string, size: [number, number]) {
      L.marker(coordinates, {
        interactive: false, keyboard: false,
        icon: L.divIcon({ className, html, iconSize: size }),
      }).addTo(layer);
    }
    for (const [position, abbreviation] of stateLabels) mark(position, 'place-state-label', abbreviation, [26, 16]);
    if (layers.outdoors) {
      for (const point of points) mark(point.coordinates, 'place-poi', point.icon, [21, 21]);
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
      if (layers.churches) mark([place.coordinates[0] - 0.018, place.coordinates[1] + 0.024], 'place-poi church-poi', '✚', [19, 19]);
      const value = layers.metrics ? countyMetrics?.housing[metric]?.estimate : undefined;
      const share = layers.demographics ? countyIndex.get(place.countyId)?.demographics?.[demographic] : undefined;
      const price = value == null ? '' : value >= 10000 ? `$${Math.round(value / 1000)}k` : `$${value.toLocaleString('en-US')}`;
      const demographicLabel = share === undefined ? '' : `<span class="demographic-pin">${share.toFixed(1)}%</span>`;
      const size: [number, number] = price && demographicLabel ? [106, 27] : price || demographicLabel ? [67, 27] : [10, 10];
      mark(place.coordinates, `place-pin ${price || demographicLabel ? '' : 'place-dot'}`, price + demographicLabel, size);
    }
    return () => { layer.remove(); };
  }, [counties, snapshot, matches, layers, metric, demographic, industry]);

  return <div className="places-map" ref={container} role="region" aria-label="West Coast map with selectable counties" />;
}
