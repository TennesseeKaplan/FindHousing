import { useEffect, useRef } from 'react';
import L from 'leaflet';
import type { FeatureCollection, Geometry, Position } from 'geojson';
import 'leaflet/dist/leaflet.css';
import { ageBreaks, ageColors, crimeBreaks, electionContests, electionFor, electionStatus, geographyLabel, metricBreaks, metrics, nyCrimeSource, reportableCrime, rentColors, rentLabels, selectedRent, texasElectionSource, reverentMassSource, walkabilityBreaks } from './data';
import type { CountyProperties, DemographicLayer, ElectionContest, Metric, MetricsSnapshot } from './data';

import walkability from './county-walkability.json';
import medianAges from './median-ages.json';
const countyWalkability: Record<string, number> = walkability;
const medianAge: Record<string, number> = medianAges;

export type CountyCollection = FeatureCollection<Geometry, CountyProperties>;

export interface MapLayers {
  election: boolean;
  metrics: boolean;
  outdoors: boolean;
  churches: boolean;
  demographics: boolean;
  crime: boolean;
  walkability: boolean;
}

export type MapFocus = { type: 'overview' | 'viewport' } | { type: 'county'; id: string; popup?: L.LatLng };

const nationalBounds = L.latLngBounds([24.4, -125], [49.4, -66.8]);
type MapPoint = [name: string, category: string, latitude: number, longitude: number, state?: string];

function containsPoint(ring: Position[], longitude: number, latitude: number) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [x, y] = ring[i];
    const [previousX, previousY] = ring[j];
    if ((y > latitude) !== (previousY > latitude)
      && longitude < (previousX - x) * (latitude - y) / (previousY - y) + x) inside = !inside;
  }
  return inside;
}

function stateAt(states: CountyCollection, center: L.LatLng) {
  const longitude = ((center.lng + 360) % 360 + 360) % 360 - 360;
  return states.features.find(({ geometry }) => {
    const polygons = geometry.type === 'Polygon' ? [geometry.coordinates]
      : geometry.type === 'MultiPolygon' ? geometry.coordinates : [];
    return polygons.some(([outline, ...holes]) => containsPoint(outline, longitude, center.lat)
      && !holes.some(hole => containsPoint(hole, longitude, center.lat)));
  })?.properties.id;
}

function pointDetails([name, category, , , state]: MapPoint, region: string) {
  const fragment = document.createDocumentFragment();
  const description = document.createElement('p');
  const archived = ['Park', 'Trail'].includes(category);
  const church = category === 'Reverent Catholic Mass';
  description.textContent = church
    ? `Catholic church in ${state ?? region} listed by Reverent Catholic Mass.`
    : `${category} listed by USGS in ${region}.${archived ? ' Archival location, last updated in 2021.' : ''}`;
  const link = document.createElement('a');
  link.href = `https://www.google.com/search?${new URLSearchParams({ q: `${name} ${state ?? region}` })}`;
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  link.textContent = 'Search on Google';
  fragment.append(description, link);
  if (church) {
    const source = document.createElement('a');
    source.href = reverentMassSource;
    source.target = '_blank';
    source.rel = 'noopener noreferrer';
    source.textContent = 'Reverent Catholic Mass';
    const attribution = document.createElement('small');
    attribution.className = 'poi-source';
    attribution.append('Provided by ', source);
    fragment.append(attribution);
  }
  return fragment;
}

export function PlacesMap({ counties, snapshot, layers, metric, demographic, contest, winner, selected, focus, mobileView, region, pointRegion, onState, onSelect, onDetails, mobile, onZoom, matching, overview, contextStates, states }: {
  counties: CountyCollection | null;
  snapshot: MetricsSnapshot | null;
  layers: MapLayers;
  metric: Metric;
  demographic: DemographicLayer;
  winner: string;
  contest: ElectionContest;
  selected: string | null;
  focus: MapFocus;
  mobileView: 'map' | 'results';
  mobile: boolean;
  onZoom: (zoom: number) => void;
  matching: Set<string> | null;
  contextStates: CountyCollection | null;
  overview: CountyCollection | null;
  states: CountyCollection | null;
  region: string;
  pointRegion?: string;
  onState: (id: string, keepViewport?: boolean) => void;
  onSelect: (county: CountyProperties, position: L.LatLng) => void;
  onDetails: (countyId: string) => void;
}) {
  const container = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const countyPaths = useRef(new Map<string, L.Polygon>());
  const select = useRef(onSelect);
  const selectState = useRef(onState);
  const lastFocus = useRef<MapFocus | null>(null);
  const pointCache = useRef(new Map<string, Promise<MapPoint[]>>());

  useEffect(() => { select.current = onSelect; selectState.current = onState; }, [onSelect, onState]);

  useEffect(() => {
    if (!container.current) return;
    const instance = L.map(container.current, {
      scrollWheelZoom: false, zoomControl: false, zoomSnap: 0.25, minZoom: 2, maxZoom: 15,
    }).fitBounds(nationalBounds, { padding: [12, 18] });
    L.tileLayer('https://basemap.nationalmap.gov/arcgis/rest/services/USGSTopo/MapServer/tile/{z}/{y}/{x}', {
      attribution: '<a href="https://www.usgs.gov/programs/national-geospatial-program/national-map">USGS The National Map</a>',
      className: 'terrain-basemap', maxNativeZoom: 16, maxZoom: 15, updateWhenIdle: true, keepBuffer: 1,
    }).addTo(instance);
    const reportZoom = () => onZoom(instance.getZoom());
    instance.on('zoomend', reportZoom);
    reportZoom();
    for (const [pane, order] of [['walkabilityHatch', 405], ['housingDots', 410], ['crimeHatch', 420]] as const) {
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
  }, [onZoom]);

  useEffect(() => {
    const instance = map.current;
    if (!instance || !states || matching) return;
    let userPanning = false;
    const start = () => { userPanning = true; };
    const update = () => {
      if (!userPanning) return;
      userPanning = false;
      if (instance.getZoom() < 5.5) return;
      const next = stateAt(states, instance.getCenter());
      if (next && next !== region) selectState.current(next, true);
    };
    instance.on('dragstart', start);
    instance.on('moveend', update);
    return () => { instance.off('dragstart', start); instance.off('moveend', update); };
  }, [states, region, matching]);

  useEffect(() => {
    const instance = map.current;
    if (!instance || !contextStates) return;
    const outline = L.geoJSON(contextStates, {
      interactive: region !== 'US',
      filter: feature => feature.properties.id !== region && (region !== 'US' || !['AK', 'HI'].includes(feature.properties.id)),
      style: { fill: region !== 'US', fillColor: '#596b66', fillOpacity: 0.01, color: '#596b66', weight: 1, opacity: 0.65, className: 'neighbor-state' },
      onEachFeature: (feature, layer) => {
        if (region === 'US') return;
        const state = feature.properties;
        const label = document.createElement('span');
        label.textContent = state.name;
        (layer as L.Path).on('add', () => (layer as L.Path).getElement()?.setAttribute('data-state-id', state.id));
        layer.bindTooltip(label, { sticky: true }).on('click', () => selectState.current(state.id));
      },
    }).addTo(instance);
    outline.bringToBack();
    return () => { outline.remove(); };
  }, [contextStates, region]);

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
          if (region === 'US' && county.id.length === 2) selectState.current(county.id);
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
          if (region === 'US' && county.id.length === 2) selectState.current(county.id);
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
      const isMatch = matching?.has(county.id);
      const dimmed = matching != null && !isMatch && !isSelected;
      const share = layers.demographics && demographic !== 'medianAge' ? county.demographics?.[demographic] : undefined;
      const age = layers.demographics && demographic === 'medianAge' ? medianAge[county.id] : undefined;
      const ageColor = age == null ? undefined : ageColors[ageBreaks.filter(limit => age >= limit).length];
      const election = electionFor(contest, county);
      const electionColor = election?.winner === 'Republican' ? '#d77568'
        : election?.winner === 'Democratic' ? '#719cc7' : election?.winner === 'Other' ? '#b586bc' : '#a8bc9c';
      const useElection = layers.election && Boolean(election?.winner) && (!winner || election?.winner === winner);
      const value = county.housing?.[metric] ?? snapshot?.counties[county.id]?.housing[metric]?.estimate;
      path.setStyle({
        color: isSelected ? '#123e37' : isMatch ? '#12635a' : '#f5faf3',
        weight: isSelected ? 3.5 : isMatch ? 2.2 : 0.85,
        fillColor: region === 'US' && isMatch ? '#31b19a' : useElection ? electionColor : share !== undefined ? `color-mix(in srgb, #fff4d9 ${share}%, #532713)` : ageColor ?? '#a8bc9c',
        fillOpacity: dimmed ? 0.05 : region === 'US' && isMatch ? 0.72 : share !== undefined || ageColor ? 0.92 : isSelected ? 0.42 : useElection ? 0.29 + (election?.margin ?? 0) * 0.22 : 0.13,
      });
      const element = path.getElement();
      element?.classList.toggle('county-selected', isSelected);
      element?.setAttribute('aria-pressed', String(isSelected));
      const label = document.createElement('span');
      label.textContent = geographyLabel(county);
      if (layers.election && election?.winner && election.voteShares) {
        label.append(` · ${electionContests[contest]} · ${election.winner} · D ${election.voteShares.democratic.toFixed(1)}% / R ${election.voteShares.republican.toFixed(1)}%`);
        if (contest !== 'president2024') label.append(` · ${electionStatus(election.status)}`);
      }
      if (contest === 'senate2026' && county.id === 'TX' && layers.election && election?.status === 'official') {
        const official = document.createElement('a');
        official.href = texasElectionSource;
        official.textContent = 'Texas Secretary of State';
        official.target = '_blank';
        official.rel = 'noreferrer';
        label.append(' · ', official);
      }
      if (age != null) label.append(` · Median age ${age.toFixed(1)}`);
      if (county.housing && layers.metrics && value != null) {
        label.append(` · ${metrics[metric]} $${value.toLocaleString('en-US')}`);
      }
      if (path.getTooltip()) path.setTooltipContent(label);
      else path.bindTooltip(label, { sticky: true });
    }
    if (selected) countyPaths.current.get(selected)?.bringToFront();
  }, [counties, contest, demographic, layers, matching, metric, region, selected, snapshot, winner]);

  useEffect(() => {
    const instance = map.current;
    if (!instance || !counties || !container.current?.clientWidth || lastFocus.current === focus) return;
    instance.invalidateSize({ pan: false });
    lastFocus.current = focus;
    instance.stop();
    instance.closePopup();
    if (focus.type === 'county') {
      const bounds = countyPaths.current.get(focus.id)?.getBounds();
      if (bounds?.isValid()) instance.fitBounds(bounds, { maxZoom: 9, padding: mobile ? [19, 27] : [34, 44], animate: true });
    } else if (focus.type === 'overview') {
      const geometryBounds = L.featureGroup([...countyPaths.current.values()]).getBounds();
      const onlyNoncontiguousMatches = matching && counties.features.length > 0
        && counties.features.every(feature => feature.properties.state === 'AK' || feature.properties.state === 'HI');
      const bounds = region === 'US' && !onlyNoncontiguousMatches ? nationalBounds : geometryBounds;
      if (bounds.isValid()) instance.fitBounds(bounds, { padding: [20, 28], maxZoom: 9, animate: true });
    }
  }, [counties, focus, matching, mobile, mobileView, region]);

  useEffect(() => {
    const instance = map.current;
    if (!instance || mobile || focus.type !== 'county' || !focus.popup || !counties) return;
    const county = counties.features.find(feature => feature.properties.id === focus.id)?.properties;
    if (!county) return;

    const card = document.createElement('div');
    card.className = 'county-popup-card';
    const title = document.createElement('strong');
    title.textContent = geographyLabel(county);
    const figures = document.createElement('dl');
    const housing = snapshot?.counties[focus.id]?.housing;
    const rent = selectedRent(housing);
    for (const [label, value] of [
      ['Monthly Rent', rent?.estimate],
      ['Median Home Value', housing?.home?.estimate],
    ] as const) {
      const term = document.createElement('dt');
      const estimate = document.createElement('dd');
      term.textContent = label;
      estimate.textContent = value == null ? 'Unavailable' : `$${value.toLocaleString('en-US')}`;
      figures.append(term, estimate);
    }
    const source = document.createElement('small');
    source.textContent = rent ? `Rent: ${rentLabels[rent.kind]}` : 'ACS 2020–2024';
    const details = document.createElement('button');
    details.type = 'button';
    details.textContent = 'County Details';
    details.addEventListener('click', () => onDetails(focus.id));
    card.append(title, figures);
    const election = electionFor(contest, county);
    if (election?.voteShares) {
      const vote = document.createElement('div');
      vote.className = 'popup-vote';
      const heading = document.createElement('strong');
      heading.textContent = electionContests[contest];
      const split = document.createElement('div');
      const { republican, democratic } = election.voteShares;
      split.textContent = `R ${republican.toFixed(1)}% · D ${democratic.toFixed(1)}%`;
      vote.append(heading, split);
      card.append(vote);
      source.textContent += contest === 'president2024' ? ' · MIT Election Lab' : ' · Call the Map / civicAPI';
    }
    const observation = reportableCrime(county);
    if (observation) {
      const crime = document.createElement('p');
      const stateRate = observation.source === 'ny-dcjs';
      crime.textContent = `Violent crime (${stateRate ? '2024' : '2025'}): ${observation.rate.toLocaleString()} per 100,000`;
      if (stateRate) {
        const attribution = document.createElement('a');
        attribution.href = nyCrimeSource;
        attribution.target = '_blank';
        attribution.rel = 'noopener noreferrer';
        attribution.textContent = 'NY State DCJS';
        crime.append(' · ', attribution);
      }
      card.append(crime);
    }
    card.append(source, details);
    const popup = L.popup({ autoPan: false, maxWidth: 240, className: 'county-popup' })
      .setLatLng(focus.popup)
      .setContent(card)
      .openOn(instance);
    return () => { popup.remove(); };
  }, [contest, counties, focus, mobile, snapshot, onDetails]);

  useEffect(() => {
    const instance = map.current;
    const polygons = region === 'US' ? overview : counties;
    if (!instance || !polygons) return;
    const namespace = 'http://www.w3.org/2000/svg';
    const housingSpacing = region === 'US' ? [10, 8, 5] : [17, 12, 8];
    const overlays: { pane: string; enabled: boolean; minimumZoom: number; spacings: number[]; bucket: (county: CountyProperties) => number }[] = [
      {
        pane: 'housingDots', enabled: layers.metrics && (region !== 'US' || metric === 'marketRent'), minimumZoom: region === 'US' ? 0 : 6, spacings: metric === 'marketRent' ? [...housingSpacing, ...housingSpacing] : housingSpacing,
        bucket: county => {
          const housing = snapshot?.counties[county.id]?.housing;
          const rent = metric === 'marketRent' ? selectedRent(housing) : undefined;
          const value = metric === 'marketRent' ? rent?.estimate : housing?.[metric]?.estimate;
          if (value == null) return -1;
          const tier = metricBreaks[metric].filter(limit => value >= limit).length;
          return tier + (rent?.kind === 'acs' ? housingSpacing.length : 0);
        },
      },
      {
        pane: 'crimeHatch', enabled: layers.crime, minimumZoom: 0, spacings: region === 'US' ? [12, 9, 6, 4, 12, 9, 6, 4] : [20, 14, 9, 6, 20, 14, 9, 6],
        bucket: county => {
          const crime = reportableCrime(county);
          return crime ? crimeBreaks.filter(limit => crime.rate >= limit).length + (crime.source === 'ny-dcjs' ? crimeBreaks.length + 1 : 0) : -1;
        },
      },
      {
        pane: 'walkabilityHatch', enabled: layers.walkability, minimumZoom: 0, spacings: region === 'US' ? [15, 11, 8, 5] : [22, 16, 11, 7],
        bucket: county => {
          const score = countyWalkability[county.id];
          return score == null ? -1 : walkabilityBreaks.filter(limit => score >= limit).length;
        },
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
          hatch.setAttribute('stroke', index > crimeBreaks.length ? '#681ba3' : '#ad152c');
          hatch.setAttribute('stroke-width', '0.9');
          pattern.append(hatch);
        } else if (pane === 'walkabilityHatch') {
          const hatch = document.createElementNS(namespace, 'path');
          hatch.setAttribute('d', `M0 ${spacing}L${spacing} 0`);
          hatch.setAttribute('stroke', '#008b37');
          hatch.setAttribute('stroke-width', '1.35');
          pattern.append(hatch);
        } else {
          const dot = document.createElementNS(namespace, 'circle');
          dot.setAttribute('cx', String(spacing / 2));
          dot.setAttribute('cy', String(spacing / 2));
          dot.setAttribute('r', '1.1');
          dot.setAttribute('fill', metric === 'marketRent' ? rentColors[index < housingSpacing.length ? 'zillow' : 'acs'] : '#142d2e');
          pattern.append(dot);
        }
        definitions.append(pattern);
      });
      instance.getPane(pane)?.querySelector('svg')?.prepend(definitions);
      const overlay = L.geoJSON(polygons, {
        pane, interactive: false,
        filter: feature => (!matching || matching.has(feature.properties.id)) && bucket(feature.properties) >= 0,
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
  }, [counties, overview, snapshot, layers.metrics, layers.crime, layers.walkability, matching, metric, region]);

  useEffect(() => {
    const instance = map.current;
    if (!instance) return;
    const cache = pointCache.current;
    const visibleLayers = [
      ...(layers.churches ? [{ key: 'churches', url: './church-points.json', church: true }] : []),
      ...(layers.outdoors && pointRegion && pointRegion !== 'US' ? [{ key: pointRegion, url: `./place-points/${pointRegion}.json?v=reverent-mass`, church: false }] : []),
    ];
    const cleanups = visibleLayers.map(({ key, url, church }) => {
      const markers = L.layerGroup().addTo(instance);
      let disposed = false;
      let requested = false;
      let points: MapPoint[] | null = null;
      let openPoint: L.Marker | null = null;

      function showPoints() {
        if (!instance || disposed) return;
        const zoom = instance.getZoom();
        const visible = church || zoom >= 7;
        for (const marker of markers.getLayers()) {
          if (marker !== openPoint || !visible) markers.removeLayer(marker);
        }
        if (!visible) return;
        if (!points) {
          if (requested) return;
          requested = true;
          let pending = cache.get(key);
          if (!pending) {
            pending = fetch(url).then(response => {
              if (!response.ok) throw new Error('Could not load points of interest');
              return response.json() as Promise<MapPoint[]>;
            }).catch(error => { cache.delete(key); throw error; });
            cache.set(key, pending);
          }
          pending.then(entries => {
            points = church ? entries : entries.filter(([, category]) => category !== 'Reverent Catholic Mass');
            showPoints();
          }).catch(() => { requested = false; });
          return;
        }
        const bounds = instance.getBounds();
        const cells = new Map<string, MapPoint[]>();
        const viewportSize = instance.getSize();
        const targetSpacing = church && zoom < 7 ? 90 : 86;
        const size = Math.max(targetSpacing, Math.ceil(Math.sqrt(viewportSize.x * viewportSize.y / 140)));
        for (const point of points) {
          const [, , lat, lng] = point;
          if (!bounds.contains([lat, lng])) continue;
          const pixel = instance.latLngToContainerPoint([lat, lng]);
          const cell = `${Math.floor(pixel.x / size)}:${Math.floor(pixel.y / size)}`;
          const group = cells.get(cell);
          if (group) group.push(point);
          else cells.set(cell, [point]);
        }

        for (const group of cells.values()) {
          const [name, category, lat, lng] = group[0];
          if (openPoint?.getLatLng().equals([lat, lng])) continue;
          const nearby = group.length > 1;
          const title = nearby ? `${group.length} nearby ${church ? 'Catholic churches' : 'places'}` : name;
          const heading = document.createElement('strong');
          heading.textContent = title;
          const preview = document.createElement('span');
          preview.textContent = title;
          const details = document.createElement('div');
          details.append(heading);
          if (nearby) {
            const list = document.createElement('div');
            list.className = 'poi-nearby-list';
            for (const point of group) {
              const item = document.createElement('details');
              const summary = document.createElement('summary');
              summary.textContent = point[0];
              item.append(summary, pointDetails(point, pointRegion ?? region));
              list.append(item);
            }
            details.append(list);
          } else details.append(pointDetails(group[0], pointRegion ?? region));
          const glyph = document.createElement('span');
          glyph.textContent = nearby ? `+${group.length} ${church ? 'churches' : 'places'}`
            : church ? '✚' : ['Lake', 'Beach', 'Falls', 'Bay', 'Reservoir'].includes(category) ? '≈' : '▲';
          const targetWidth = nearby ? (church ? 83 : 66) : mobile ? 44 : church ? 23 : 16;
          const targetHeight = mobile ? 44 : nearby || church ? 23 : 16;
          const marker = L.marker([lat, lng], {
            alt: title,
            zIndexOffset: church ? 300 : 0,
            icon: L.divIcon({ className: `place-poi${church ? ' church-poi' : ''}${nearby ? ' grouped-poi' : ''}`,
              html: glyph, iconSize: [targetWidth, targetHeight] }),
          }).bindTooltip(preview, { direction: 'top', offset: [0, -9], className: 'poi-tooltip' })
            .bindPopup(details, { offset: [0, -8], maxWidth: 250, className: 'poi-popup' })
            .on('popupopen', () => { openPoint = marker; marker.closeTooltip(); })
            .on('popupclose', () => { if (openPoint === marker) openPoint = null; })
            .on('add', () => marker.getElement()?.setAttribute('aria-label', title));
          markers.addLayer(marker);
        }
      }
      showPoints();
      instance.on('moveend', showPoints);
      return () => { disposed = true; instance.off('moveend', showPoints); markers.remove(); };
    });
    return () => cleanups.forEach(cleanup => cleanup());
  }, [layers.outdoors, layers.churches, mobile, pointRegion, region]);

  return <div className="places-map" ref={container} role="region" aria-label={region === 'US' && !matching ? "United States map with selectable states" : "Map with selectable counties"} />;
}
