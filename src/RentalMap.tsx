import { useEffect, useRef } from 'react';
import L from 'leaflet';
import "leaflet.markercluster";
import 'leaflet/dist/leaflet.css';
import 'leaflet.markercluster/dist/MarkerCluster.css';
import { Icon } from './icons';
import { dollars } from './listings';
import type { RentalListing } from './listings';

const cityBounds = L.latLngBounds([40.62, -74.09], [40.83, -73.89]);
const boroughLabels: [string, number, number][] = [
  ['Manhattan', 40.792, -73.964], ['Brooklyn', 40.648, -73.949],
  ['Queens', 40.738, -73.895], ['The Bronx', 40.839, -73.902],
  ['Staten Island', 40.606, -74.14],
];

export function RentalMap({ listings, selectedId, onSelect, visible }: {
  listings: RentalListing[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  visible: boolean;
}) {
  const container = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const cluster = useRef<L.MarkerClusterGroup | null>(null);
  const markers = useRef(new Map<string, L.Marker>());
  const select = useRef(onSelect);

  useEffect(() => { select.current = onSelect; }, [onSelect]);

  useEffect(() => {
    if (!container.current) return;
    const instance = L.map(container.current, {
      zoomControl: false,
      scrollWheelZoom: false,
      zoomSnap: 0.5,
      minZoom: 8,
      maxZoom: 18,
    }).fitBounds(cityBounds, { padding: [30, 45], maxZoom: 12 });
    map.current = instance;
    instance.attributionControl.setPrefix(false);
    const fallback = L.layerGroup().addTo(instance);
    const request = new AbortController();
    fetch(`${import.meta.env.BASE_URL}boroughs.geojson`, { signal: request.signal })
      .then(response => response.json())
      .then(boundaries => {
        L.geoJSON(boundaries, { style: { color: '#b3c2ad', weight: 1, fillColor: '#f0f1e5', fillOpacity: 1 } }).addTo(fallback);
        for (const [name, lat, lon] of boroughLabels) {
          L.marker([lat, lon], {
            interactive: false,
            keyboard: false,
            icon: L.divIcon({ className: 'borough-label', html: name, iconSize: [110, 20] }),
          }).addTo(fallback);
        }
      }).catch(() => { /* Pins still render if the local basemap cannot load. */ });
    const tiles = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '<a href="https://www.openstreetmap.org/copyright">© OpenStreetMap</a> contributors',
      className: 'street-tiles',
    }).addTo(instance);
    tiles.on('tileload', () => instance.removeLayer(fallback));
    tiles.on('tileerror', () => fallback.addTo(instance));
    L.control.zoom({ position: 'bottomright' }).addTo(instance);
    cluster.current = L.markerClusterGroup({
      maxClusterRadius: 33,
      disableClusteringAtZoom: 13,
      showCoverageOnHover: false,
      iconCreateFunction: group => L.divIcon({
        html: String(group.getChildCount()), className: 'cluster-pin', iconSize: [32, 32],
      }),
    }).addTo(instance);
    const resize = new ResizeObserver(() => {
      if (container.current?.clientWidth) instance.invalidateSize({ pan: false });
    });
    resize.observe(container.current);
    return () => {
      request.abort();
      resize.disconnect();
      instance.remove();
      map.current = null;
      cluster.current = null;
    };
  }, []);

  useEffect(() => {
    const layer = cluster.current;
    if (!layer) return;
    layer.clearLayers();
    markers.current.clear();
    for (const listing of listings) {
      if (!listing.coordinates) continue;
      const label = dollars.format(listing.rent);
      const marker = L.marker(listing.coordinates, {
        icon: L.divIcon({ className: 'price-pin', html: label, iconSize: [68, 29], iconAnchor: [34, 14] }),
        title: `${listing.address}, ${label} per month`,
      }).on('click', () => select.current(listing.id));
      markers.current.set(listing.id, marker);
      layer.addLayer(marker);
    }
  }, [listings]);

  useEffect(() => {
    const marker = selectedId ? markers.current.get(selectedId) : undefined;
    function highlight() {
      for (const pin of markers.current.values()) {
        const active = pin === marker;
        pin.getElement()?.classList.toggle('selected-pin', active);
        pin.setZIndexOffset(active ? 1000 : 0);
      }
    }
    highlight();
    if (visible && marker) cluster.current?.zoomToShowLayer(marker, highlight);
  }, [listings, selectedId, visible]);

  return <section className="map-panel" aria-label="Map of NYC rental listings">
    <div className="map-canvas" ref={container} />
    <div className="map-caption"><Icon name="map" size={15} /> New York City</div>
    <button className="map-reset" type="button" aria-label="Reset map view" title="Reset map view" onClick={() => map.current?.fitBounds(cityBounds, { padding: [30, 45], maxZoom: 12 })}><Icon name="target" size={18} /></button>
  </section>;
}
