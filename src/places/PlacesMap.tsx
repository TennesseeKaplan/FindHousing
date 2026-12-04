import { useEffect, useRef } from 'react';
import L from 'leaflet';
import type { FeatureCollection, Geometry } from 'geojson';
import 'leaflet/dist/leaflet.css';
import { geographyLabel, metricBreaks, metrics, outlineWidths, places, points } from './data';
import churches from './churches.json';
import type { CountyProperties, Demographic, Metric, MetricsSnapshot, Place } from './data';

export type CountyCollection = FeatureCollection<Geometry, CountyProperties>;

export interface MapLayers {
  election: boolean;
  metrics: boolean;
  outdoors: boolean;
  churches: boolean;
  demographics: boolean;
}

export type MapFocus = { type: 'overview' | 'results' } | { type: 'county'; id: string; popup?: L.LatLng };

const coastBounds = L.latLngBounds([37.4, -126], [49.1, -117]);
const nationalBounds = L.latLngBounds([24.4, -125], [49.4, -66.8]);
const stateLabels: [[number, number], string][] = [
  [[47.15, -120.4], 'WA'], [[44.05, -120.75], 'OR'], [[38.0, -120.3], 'CA'],
];

export function PlacesMap({ counties, snapshot, matches, layers, metric, demographic, winner, selected, focus, mobileView, region, onState, onSelect, onDetails }: {
  counties: CountyCollection | null;
  snapshot: MetricsSnapshot | null;
  matches: Place[];
  layers: MapLayers;
  metric: Metric;
  demographic: Demographic;
  winner: string;
  selected: string | null;
  focus: MapFocus;
  mobileView: 'map' | 'results';
  region: string;
  onState: (id: string) => void;
  onSelect: (county: CountyProperties, position: L.LatLng) => void;
  onDetails: (countyId: string) => void;
}) {
  const container = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const countyPaths = useRef(new Map<string, L.Polygon>());
  const select = useRef(onSelect);
  const selectState = useRef(onState);
  const lastFocus = useRef<MapFocus | null>(null);

  useEffect(() => { select.current = onSelect; selectState.current = onState; }, [onSelect, onState]);

  useEffect(() => {
    if (!container.current) return;
    const instance = L.map(container.current, {
      scrollWheelZoom: false, zoomControl: false, zoomSnap: 0.25, minZoom: 2, maxZoom: 12,
    }).fitBounds(nationalBounds, { padding: [12, 18] });
    L.control.zoom({ position: 'bottomright' }).addTo(instance);
    map.current = instance;
    instance.attributionControl.setPrefix(false);
    instance.attributionControl.addAttribution(
      '<a href="https://www.census.gov/geographies/mapping-files/time-series/geo/cartographic-boundary.html">Census</a> · <a href="https://doi.org/10.7910/DVN/VOQCHQ">MIT Election Lab</a> · <a href="https://www.openstreetmap.org/copyright">© OpenStreetMap contributors</a>',
    );
    const observer = new ResizeObserver(() => instance.invalidateSize({ pan: false }));
    observer.observe(container.current);
    return () => { observer.disconnect(); instance.remove(); map.current = null; };
  }, []);

  useEffect(() => {
    const instance = map.current;
    if (!instance || !counties) return;
    const layer = L.geoJSON(counties, {
      filter: feature => region !== 'US' || !['AK', 'HI'].includes(feature.properties.id),
      onEachFeature: (feature, countyLayer) => {
        const county = feature.properties;
        const path = countyLayer as L.Polygon;
        countyPaths.current.set(county.id, path);
        path.on('click', (event: L.LeafletMouseEvent) => {
          if (region === 'US') selectState.current(county.id);
          else select.current(county, event.latlng);
        });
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
      element.setAttribute('aria-label', geographyLabel(county));
      element.addEventListener('keydown', event => {
        if (event instanceof KeyboardEvent && (event.key === 'Enter' || event.key === ' ')) {
          event.preventDefault();
          event.stopPropagation();
          const path = countyPaths.current.get(county.id);
          if (region === 'US') selectState.current(county.id);
          else if (path) select.current(county, path.getBounds().getCenter());
        }
      });
    }
    return () => { layer.remove(); countyPaths.current.clear(); };
  }, [counties, region]);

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
      const value = county.housing?.[metric] ?? snapshot?.counties[county.id]?.housing[metric]?.estimate;
      const weight = layers.metrics && value != null
        ? outlineWidths[metricBreaks[metric].filter(limit => value >= limit).length]
        : null;
      path.setStyle({
        opacity: isSelected || weight == null ? 1 : 0.85,
        color: isSelected ? '#1b422f' : weight == null ? '#f5faf3' : '#343a3b',
        weight: weight ?? (isSelected ? 3.5 : 0.85),
        fillColor: useElection ? electionColor : share !== undefined ? `color-mix(in srgb, #faf2df ${share}%, #805031)` : '#a8bc9c',
        fillOpacity: isSelected ? 1 : useElection ? 0.45 + (county.margin ?? 0) * 0.38 : 0.93,
      });
      const element = path.getElement();
      element?.classList.toggle('county-selected', isSelected);
      element?.setAttribute('aria-pressed', String(isSelected));
      const label = document.createElement('span');
      label.textContent = geographyLabel(county);
      if (county.housing && layers.metrics && value != null) {
        label.append(` · ${metrics[metric]} $${value.toLocaleString('en-US')}`);
      }
      if (path.getTooltip()) path.setTooltipContent(label);
      else path.bindTooltip(label, { sticky: true });
    }
    if (selected) countyPaths.current.get(selected)?.bringToFront();
  }, [counties, demographic, layers, metric, selected, snapshot, winner]);

  useEffect(() => {
    const instance = map.current;
    if (!instance || !counties || !container.current?.clientWidth || lastFocus.current === focus) return;
    instance.invalidateSize({ pan: false });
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
      const bounds = region === 'US' ? nationalBounds : region === 'west' ? coastBounds : L.featureGroup([...countyPaths.current.values()]).getBounds();
      if (bounds.isValid()) instance.fitBounds(bounds, { padding: [20, 28], maxZoom: 9, animate: true });
    }
  }, [counties, focus, matches, mobileView, region]);

  useEffect(() => {
    const instance = map.current;
    if (!instance || focus.type !== 'county' || !focus.popup || !counties) return;
    const county = counties.features.find(feature => feature.properties.id === focus.id)?.properties;
    if (!county) return;

    const card = document.createElement('div');
    card.className = 'county-popup-card';
    const title = document.createElement('strong');
    title.textContent = geographyLabel(county);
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
    card.append(title, figures);
    if (county.voteShares) {
      const vote = document.createElement('div');
      vote.className = 'popup-vote';
      const heading = document.createElement('strong');
      heading.textContent = '2024 presidential vote';
      const split = document.createElement('div');
      const { republican, democratic } = county.voteShares;
      split.textContent = `R ${republican.toFixed(1)}% · D ${democratic.toFixed(1)}%`;
      vote.append(heading, split);
      card.append(vote);
      source.textContent += ' · MIT Election Lab';
    }
    card.append(source, details);
    const popup = L.popup({ autoPan: false, maxWidth: 240, className: 'county-popup' })
      .setLatLng(focus.popup)
      .setContent(card)
      .openOn(instance);
    return () => { popup.remove(); };
  }, [counties, focus, snapshot, onDetails]);

  useEffect(() => {
    const instance = map.current;
    if (!instance) return;
    const labels = L.layerGroup().addTo(instance);
    const markers = L.layerGroup();
    for (const [position, abbreviation] of region === 'west' ? stateLabels : []) {
      L.marker(position, {
        interactive: false, keyboard: false,
        icon: L.divIcon({ className: 'place-state-label', html: abbreviation, iconSize: [26, 16] }),
      }).addTo(labels);
    }
    const outdoorPoints = layers.outdoors ? points.map(point => ({ ...point, search: point.name })) : [];
    const churchPoints = layers.churches ? churches.map(point => {
      const town = places.find(place => place.id === point.townId);
      const locality = town ? `${town.name}, ${town.state}` : '';
      return {
        ...point,
        icon: '+',
        description: locality ? `Catholic church in ${locality}.` : 'Catholic church.',
        search: [point.name, locality].filter(Boolean).join(' '),
      };
    }) : [];
    for (const point of [...outdoorPoints, ...churchPoints]) {
      const heading = document.createElement('strong');
      heading.textContent = point.name;
      const description = document.createElement('p');
      description.textContent = point.description;
      const preview = document.createElement('span');
      preview.textContent = point.name;

      const details = document.createElement('div');
      details.append(heading, description);
      const link = document.createElement('a');
      link.href = `https://www.google.com/search?${new URLSearchParams({ q: point.search })}`;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      link.textContent = 'Search on Google';
      details.append(link);

      const marker = L.marker(point.coordinates as [number, number], {
        alt: point.name,
        icon: L.divIcon({
          className: `place-poi${point.icon === '+' ? ' church-poi' : ''}`,
          html: point.icon, iconSize: [14, 14],
        }),
      }).bindTooltip(preview, { direction: 'top', offset: [0, -7], className: 'poi-tooltip' })
        .bindPopup(details, { offset: [0, -5], maxWidth: 240, className: 'poi-popup' })
        .on('popupopen', () => marker.closeTooltip())
        .on('add', () => marker.getElement()?.setAttribute('aria-label', point.name))
        .addTo(markers);
    }
    function showPoints() {
      if (!instance) return;
      if (instance.getZoom() >= 7) markers.addTo(instance);
      else markers.remove();
    }
    showPoints();
    instance.on('zoomend', showPoints);
    return () => { instance.off('zoomend', showPoints); markers.remove(); labels.remove(); };
  }, [layers.outdoors, layers.churches, region]);

  return <div className="places-map" ref={container} role="region" aria-label={region === 'US' ? "United States map with selectable states" : "Map with selectable counties"} />;
}
