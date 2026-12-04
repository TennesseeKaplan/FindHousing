import { useEffect, useRef } from 'react';
import L from 'leaflet';
import type { FeatureCollection, Geometry } from 'geojson';
import 'leaflet/dist/leaflet.css';
import { crimeBreaks, geographyLabel, metricBreaks, metrics, minimumCrimeCoverage } from './data';
import type { CountyProperties, Demographic, Metric, MetricsSnapshot } from './data';

export type CountyCollection = FeatureCollection<Geometry, CountyProperties>;

export interface MapLayers {
  election: boolean;
  metrics: boolean;
  outdoors: boolean;
  churches: boolean;
  demographics: boolean;
  crime: boolean;
}

export type MapFocus = { type: 'overview' } | { type: 'county'; id: string; popup?: L.LatLng };

const nationalBounds = L.latLngBounds([24.4, -125], [49.4, -66.8]);
type MapPoint = [name: string, category: string, latitude: number, longitude: number];

export function PlacesMap({ counties, snapshot, layers, metric, demographic, winner, selected, focus, mobileView, region, onState, onSelect, onDetails }: {
  counties: CountyCollection | null;
  snapshot: MetricsSnapshot | null;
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
    for (const [pane, order] of [['housingDots', 410], ['crimeHatch', 420]] as const) {
      const overlay = instance.createPane(pane);
      overlay.style.zIndex = String(order);
      overlay.style.pointerEvents = 'none';
    }
    L.control.zoom({ position: 'bottomright' }).addTo(instance);
    map.current = instance;
    instance.attributionControl.setPrefix(false);
    instance.attributionControl.addAttribution(
      '<a href="https://www.census.gov/geographies/mapping-files/time-series/geo/cartographic-boundary.html">Census</a> · <a href="https://doi.org/10.7910/DVN/VOQCHQ">MIT Election Lab</a> · <a href="https://www.usgs.gov/us-board-on-geographic-names/download-gnis-data">USGS GNIS</a>',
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
      path.setStyle({
        color: isSelected ? '#1b422f' : '#f5faf3',
        weight: isSelected ? 3.5 : 0.85,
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
    } else {
      const bounds = region === 'US' ? nationalBounds : L.featureGroup([...countyPaths.current.values()]).getBounds();
      if (bounds.isValid()) instance.fitBounds(bounds, { padding: [20, 28], maxZoom: 9, animate: true });
    }
  }, [counties, focus, mobileView, region]);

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
    if (county.crime && county.crime.coverage >= minimumCrimeCoverage) {
      const crime = document.createElement('p');
      crime.textContent = `Violent crime (2025): ${county.crime.rate.toLocaleString()} per 100,000`;
      card.append(crime);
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
    if (!instance || !counties || region === 'US') return;
    const namespace = 'http://www.w3.org/2000/svg';
    const overlays: { pane: string; enabled: boolean; minimumZoom: number; spacings: number[]; bucket: (county: CountyProperties) => number }[] = [
      {
        pane: 'housingDots', enabled: layers.metrics, minimumZoom: 6, spacings: [17, 12, 8],
        bucket: county => {
          const value = snapshot?.counties[county.id]?.housing[metric]?.estimate;
          return value == null ? -1 : metricBreaks[metric].filter(limit => value >= limit).length;
        },
      },
      {
        pane: 'crimeHatch', enabled: layers.crime, minimumZoom: 0, spacings: [20, 14, 9, 6],
        bucket: county => county.crime && county.crime.coverage >= minimumCrimeCoverage
          ? crimeBreaks.filter(limit => county.crime!.rate >= limit).length : -1,
      },
    ];
    const cleanups = overlays.filter(overlay => overlay.enabled).map(({ pane, minimumZoom, spacings, bucket }) => {
      const renderer = L.svg({ pane }).addTo(instance);
      const definitions = document.createElementNS(namespace, 'defs');
      spacings.forEach((spacing, index) => {
        const pattern = document.createElementNS(namespace, 'pattern');
        pattern.id = `${pane}-${index}`;
        pattern.setAttribute('patternUnits', 'userSpaceOnUse');
        pattern.setAttribute('width', String(spacing));
        pattern.setAttribute('height', String(spacing));
        if (pane === 'crimeHatch') {
          const hatch = document.createElementNS(namespace, 'path');
          hatch.setAttribute('d', `M0 0L${spacing} ${spacing}M0 ${spacing}L${spacing} 0`);
          hatch.setAttribute('stroke', '#ad152c');
          hatch.setAttribute('stroke-width', '0.9');
          pattern.append(hatch);
        } else {
          const dot = document.createElementNS(namespace, 'circle');
          dot.setAttribute('cx', String(spacing / 2));
          dot.setAttribute('cy', String(spacing / 2));
          dot.setAttribute('r', '1.1');
          dot.setAttribute('fill', '#142d2e');
          pattern.append(dot);
        }
        definitions.append(pattern);
      });
      instance.getPane(pane)?.querySelector('svg')?.prepend(definitions);
      const overlay = L.geoJSON(counties, {
        pane, interactive: false,
        filter: feature => bucket(feature.properties) >= 0,
        style: feature => ({
          renderer, stroke: false, fill: true, fillOpacity: pane === 'crimeHatch' ? 0.7 : 0.8,
          fillColor: feature ? `url(#${pane}-${bucket(feature.properties)})` : undefined,
        }),
      });
      function show() {
        if (!instance) return;
        if (instance.getZoom() >= minimumZoom) overlay.addTo(instance);
        else overlay.remove();
      }
      show();
      instance.on('zoomend', show);
      return () => { instance.off('zoomend', show); overlay.remove(); renderer.remove(); };
    });
    return () => cleanups.forEach(cleanup => cleanup());
  }, [counties, snapshot, layers.metrics, layers.crime, metric, region]);

  useEffect(() => {
    const instance = map.current;
    if (!instance || region === 'US' || (!layers.outdoors && !layers.churches)) return;
    const controller = new AbortController();
    const markers = L.layerGroup().addTo(instance);
    let points: MapPoint[] = [];
    let openPoint: L.Marker | null = null;

    function showPoints() {
      if (!instance) return;
      for (const marker of markers.getLayers()) {
        if (marker !== openPoint || instance.getZoom() < 7) markers.removeLayer(marker);
      }
      if (instance.getZoom() < 7) return;
      const bounds = instance.getBounds();
      const occupied = new Set<string>();
      for (const [name, category, lat, lng] of points) {
        const church = category === 'Church';
        if ((church ? !layers.churches : !layers.outdoors) || !bounds.contains([lat, lng])) continue;
        const pixel = instance.latLngToContainerPoint([lat, lng]);
        const cell = `${Math.floor(pixel.x / 38)}:${Math.floor(pixel.y / 38)}:${church}`;
        if (occupied.has(cell)) continue;
        occupied.add(cell);
        if (openPoint?.getLatLng().equals([lat, lng])) continue;

        const description = document.createElement('p');
        description.textContent = `${category} listed by USGS in ${region}.${['Church', 'Park', 'Trail'].includes(category) ? ' Archival location, last updated in 2021.' : ''}`;
        const heading = document.createElement('strong');
        heading.textContent = name;
        const preview = document.createElement('span');
        preview.textContent = name;
        const details = document.createElement('div');
        const link = document.createElement('a');
        link.href = `https://www.google.com/search?${new URLSearchParams({ q: `${name} ${region}` })}`;
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        link.textContent = 'Search on Google';
        details.append(heading, description, link);
        const icon = church ? '+' : ['Lake', 'Beach', 'Falls', 'Bay', 'Reservoir'].includes(category) ? '≈' : '▲';
        const marker = L.marker([lat, lng], {
          alt: name,
          icon: L.divIcon({ className: `place-poi${church ? ' church-poi' : ''}`, html: icon, iconSize: [14, 14] }),
        }).bindTooltip(preview, { direction: 'top', offset: [0, -7], className: 'poi-tooltip' })
          .bindPopup(details, { offset: [0, -5], maxWidth: 250, className: 'poi-popup' })
          .on('popupopen', () => { openPoint = marker; marker.closeTooltip(); })
          .on('popupclose', () => { if (openPoint === marker) openPoint = null; })
          .on('add', () => marker.getElement()?.setAttribute('aria-label', name));
        markers.addLayer(marker);
        if (occupied.size >= 160) break;
      }
    }

    fetch(`./place-points/${region}.json`, { signal: controller.signal }).then(response => {
      if (!response.ok) throw new Error('Could not load points of interest');
      return response.json() as Promise<MapPoint[]>;
    }).then(entries => { points = entries; showPoints(); }).catch(() => {});
    instance.on('moveend zoomend', showPoints);
    return () => {
      controller.abort();
      instance.off('moveend zoomend', showPoints);
      markers.remove();
    };
  }, [layers.outdoors, layers.churches, region]);

  return <div className="places-map" ref={container} role="region" aria-label={region === 'US' ? "United States map with selectable states" : "Map with selectable counties"} />;
}
