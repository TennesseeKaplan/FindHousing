import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Button, Callout, Card, Checkbox, Dialog, DialogBody, HTMLSelect, InputGroup, NonIdealState, Tag } from '@blueprintjs/core';
import 'modern-normalize/modern-normalize.css';
import '@blueprintjs/core/lib/css/blueprint.css';
import { Icon } from './icons';
import { listings, dollars } from './listings';
import type { RentalListing } from './listings';
import { RentalMap } from './RentalMap';
import './style.css';

const saveKey = 'findhousing:saved-rentals';
function readSaved(): string[] {
  try {
    const data: unknown = JSON.parse(localStorage.getItem(saveKey) ?? '[]');
    return Array.isArray(data) ? data.filter((id): id is string => typeof id === 'string') : [];
  } catch {
    return [];
  }
}

function bedLabel(bedrooms: number | null) {
  if (bedrooms === null) return 'Beds unavailable';
  return bedrooms === 0 ? 'Studio' : `${bedrooms} bed`;
}

function App() {
  const [view, setView] = useState<'explore' | 'saved'>('explore');
  const [mobileMap, setMobileMap] = useState(false);
  const [draft, setDraft] = useState('');
  const [query, setQuery] = useState('');
  const [budget, setBudget] = useState('');
  const [beds, setBeds] = useState('');
  const [borough, setBorough] = useState('');
  const [noFee, setNoFee] = useState(false);
  const [sort, setSort] = useState('featured');
  const [saved, setSaved] = useState(readSaved);
  const [storageFailed, setStorageFailed] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const [details, setDetails] = useState<RentalListing | null>(null);
  const [sources, setSources] = useState(false);
  const [liveEnabled, setLiveEnabled] = useState(false);
  const [remaining, setRemaining] = useState<number | null>(null);
  const [zip, setZip] = useState('');
  const [activeZip, setActiveZip] = useState<string | null>(null);
  const [liveBatches, setLiveBatches] = useState<Record<string, RentalListing[]>>({});
  const [refreshing, setRefreshing] = useState(false);
  const [liveMessage, setLiveMessage] = useState('');
  const cardElements = useRef(new Map<string, HTMLElement>());
  const selectMarker = useCallback((id: string) => {
    setSelected(id);
    setMobileMap(false);
    requestAnimationFrame(() => cardElements.current.get(id)?.scrollIntoView({ block: 'nearest' }));
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(saveKey, JSON.stringify(saved));
    } catch {
      setStorageFailed(true);
    }
  }, [saved]);

  useEffect(() => {
    if (!import.meta.env.DEV || !sources) return;
    const request = new AbortController();
    fetch('/api/rentcast/status', { signal: request.signal }).then(response => {
      if (!response.ok) throw new Error();
      return response.json();
    }).then(status => {
      setLiveEnabled(status.enabled === true);
      setRemaining(status.remaining);
    }).catch(() => {
      if (!request.signal.aborted) setLiveEnabled(false);
    });
    return () => request.abort();
  }, [sources]);

  async function refreshRentals() {
    setRefreshing(true);
    setLiveMessage('');
    const requestedZip = zip.trim();
    try {
      const response = await fetch(`/api/rentcast/refresh?zip=${encodeURIComponent(requestedZip)}`, {
        method: 'POST',
        headers: { 'X-FindHousing-Refresh': '1' },
      });
      const data = await response.json();
      if (typeof data.remaining === 'number') setRemaining(data.remaining);
      if (!response.ok) throw new Error(data.error ?? 'Could not refresh rentals.');
      setLiveBatches(previous => ({ ...previous, [requestedZip]: data.listings }));
      setActiveZip(requestedZip);
      clearFilters();
      changeView('explore');
      closeDialog();
    } catch (error) {
      setLiveMessage(error instanceof Error ? error.message : 'Could not refresh rentals.');
    } finally {
      setRefreshing(false);
    }
  }

  const results = useMemo(() => {
    const search = query.trim().toLowerCase();
    const candidates = view === 'saved'
      ? [...new Map([...listings, ...Object.values(liveBatches).flat()].map(listing => [listing.id, listing])).values()]
      : activeZip ? liveBatches[activeZip] : listings;
    const filtered = candidates.filter(listing => {
      if (view === 'saved') return saved.includes(listing.id);
      const location = `${listing.address} ${listing.neighborhood ?? ''} ${listing.borough} new york city nyc`.toLowerCase();
      return search.split(/\s+/).every(term => location.includes(term))
        && (!budget || listing.rent <= Number(budget))
        && (!borough || listing.borough === borough)
        && (!beds || (beds === '3' ? (listing.bedrooms ?? 0) >= 3 : listing.bedrooms === Number(beds)))
        && (!noFee || listing.noFee);
    });
    if (sort === 'low') filtered.sort((a, b) => a.rent - b.rent);
    if (sort === 'high') filtered.sort((a, b) => b.rent - a.rent);
    return filtered;
  }, [view, saved, query, budget, borough, beds, noFee, sort, activeZip, liveBatches]);

  const activeSelection = results.some(listing => listing.id === selected) ? selected : null;

  function toggleSaved(id: string) {
    setSaved(current => current.includes(id) ? current.filter(value => value !== id) : [...current, id]);
  }

  function clearFilters() {
    setDraft('');
    setQuery('');
    setBudget('');
    setBeds('');
    setBorough('');
    setNoFee(false);
    setSelected(null);
  }

  function changeView(next: typeof view) {
    setView(next);
    setSelected(null);
    setMobileMap(false);
  }

  function closeDialog() {
    setDetails(null);
    setSources(false);
  }

  return <>
    <header className="header">
      <button className="brand" onClick={() => changeView('explore')}><span className="brand-icon"><Icon name="logo" size={23} /></span>FindHousing<span className="brand-dot">.</span></button>
      <nav aria-label="Main navigation">
        <Button variant="minimal" aria-current={view === 'explore' ? 'page' : undefined} onClick={() => changeView('explore')} icon="map-marker">NYC Rentals</Button>
        <Button variant="minimal" aria-current={view === 'saved' ? 'page' : undefined} onClick={() => changeView('saved')} icon="heart">Saved <span className="desktop-only">Properties</span>{saved.length > 0 && <span className="saved-count">{saved.length}</span>}</Button>
      </nav>
      <Button className="sources" variant="minimal" icon="layers" aria-label="Data Sources" onClick={() => setSources(true)}><span className="source-text">Data Sources</span></Button>
    </header>

    <main>
      <div className="intro">
        <div>
          <div className="location-label"><Icon name="pin" size={14} /> NEW YORK CITY, NY</div>
          <h1>{view === 'explore' ? 'Find your NYC apartment.' : 'Saved properties'}</h1>
        </div>
        <Button className="demo-label" variant="minimal" icon="database" onClick={() => setSources(true)}>{activeZip ? `RentCast · ${activeZip}` : 'Demo listings'}</Button>
      </div>

      {view === 'explore' && <form className="filters" onSubmit={event => { event.preventDefault(); setQuery(draft); }}>
        <InputGroup className="search-box" leftIcon="search" size="large" aria-label="Search rentals" placeholder="Neighborhood, borough, or address" value={draft} onChange={event => { setDraft(event.target.value); if (!event.target.value) setQuery(''); }} />
        <HTMLSelect large aria-label="Borough" value={borough} onChange={event => setBorough(event.target.value)}>
          <option value="">All boroughs</option>
          {['Manhattan', 'Brooklyn', 'Queens', 'Bronx', 'Staten Island'].map(value => <option key={value}>{value}</option>)}
        </HTMLSelect>
        <HTMLSelect large aria-label="Maximum rent" value={budget} onChange={event => setBudget(event.target.value)}>
          <option value="">Any price</option>
          {[2500, 3000, 3500, 4000, 4500, 5000, 6000].map(value => <option value={value} key={value}>Up to {dollars.format(value)}</option>)}
        </HTMLSelect>
        <HTMLSelect large aria-label="Bedrooms" value={beds} onChange={event => setBeds(event.target.value)}>
          <option value="">Any beds</option><option value="0">Studio</option><option value="1">1 bed</option><option value="2">2 beds</option><option value="3">3+ beds</option>
        </HTMLSelect>
        <Checkbox className={`fee-filter ${noFee ? 'checked' : ''}`} checked={noFee} onChange={event => setNoFee(event.currentTarget.checked)} label="No broker fee" />
        <Button className="primary search-button" type="submit" icon="search" intent="primary" text="Search" />
      </form>}

      <div className={`workspace ${mobileMap ? 'mobile-map' : ''} ${view === 'saved' ? 'saved-view' : ''}`}>
        <RentalMap listings={results} selectedId={activeSelection} onSelect={selectMarker} visible={mobileMap || matchMedia('(min-width: 801px)').matches} />
        <section className="results" aria-label="Rental results">
          <div className="results-heading">
            <div>
              <h2>{view === 'explore' ? (borough || 'NYC rentals') : 'Your shortlist'}</h2>
              <div className="result-count" aria-live="polite">{results.length} {results.length === 1 ? 'apartment' : 'apartments'}{view === 'saved' ? ' saved' : ' found'}</div>
            </div>
            <label className="sort"><span>Sort by</span><HTMLSelect aria-label="Sort listings" value={sort} onChange={event => setSort(event.target.value)}><option value="featured">Featured</option><option value="low">Price · low to high</option><option value="high">Price · high to low</option></HTMLSelect></label>
          </div>
          {storageFailed && <Callout className="storage-warning" intent="warning" role="status">Browser storage is unavailable. Saves last for this visit.</Callout>}
          <div className="cards">
            {results.map(listing => <article key={listing.id} ref={node => { if (node) cardElements.current.set(listing.id, node); else cardElements.current.delete(listing.id); }}>
              <Card className={`card ${activeSelection === listing.id ? 'active-card' : ''}`}>
                <div className="photo">
                  {listing.photo ? <img src={listing.photo} alt="" loading="lazy" /> : <div className="photo-placeholder"><Icon name="logo" size={33} /><span>Photo unavailable</span></div>}
                  {listing.noFee && <Tag className="no-fee" intent="success" minimal>No fee</Tag>}
                  <Button variant="minimal" className={`favorite ${saved.includes(listing.id) ? 'is-saved' : ''}`} onClick={() => toggleSaved(listing.id)} aria-label={`Save ${listing.address}`} aria-pressed={saved.includes(listing.id)}><Icon name="heart" size={17} /></Button>
                </div>
                <div className="card-body">
                  <div className="price">{dollars.format(listing.rent)}<span> / mo</span></div>
                  <button className="card-link" onClick={() => { setSelected(listing.id); setDetails(listing); }}>{listing.address}</button>
                  <p className="neighborhood">{[listing.neighborhood, listing.borough].filter(Boolean).join(', ')}</p>
                  <p className="specs">{bedLabel(listing.bedrooms)}{listing.bathrooms !== null && <><span>·</span>{listing.bathrooms} bath</>}{listing.squareFeet && <><span>·</span>{listing.squareFeet.toLocaleString('en-US')} sq ft</>}</p>
                </div>
              </Card>
            </article>)}
            {results.length === 0 && <NonIdealState
              className="empty"
              icon={view === 'saved' ? 'heart' : 'search'}
              title={view === 'saved' ? 'Your shortlist is empty' : 'No apartments match'}
              description={view === 'saved' ? 'Save an apartment using the heart on its listing card.' : 'Try a different location or widen your filters.'}
              action={<Button className="primary" intent="primary" onClick={view === 'saved' ? () => changeView('explore') : clearFilters} text={view === 'saved' ? 'Explore rentals' : 'Clear filters'} />}
            />}
          </div>
        </section>
        <Button className="primary mobile-toggle" intent="primary" aria-pressed={mobileMap} onClick={() => setMobileMap(!mobileMap)} icon={mobileMap ? 'list' : 'map'} text={mobileMap ? 'Show list' : 'Show map'} />
      </div>
    </main>
    <Dialog className="housing-dialog" isOpen={Boolean(details || sources)} onClose={closeDialog} title={details?.address ?? 'Data sources'}>
      <DialogBody className="dialog-body">
        {details && <>
          {details.photo && <img className="detail-photo" src={details.photo} alt="Illustrative apartment interior" />}
          <div className="location-label">{[details.neighborhood, details.borough].filter(Boolean).join(' · ')}</div>
          <div className="price">{dollars.format(details.rent)}<span> / mo</span></div>
          <p>{bedLabel(details.bedrooms)} · {details.bathrooms === null ? 'Baths unavailable' : `${details.bathrooms} bath`} · {details.squareFeet ? `${details.squareFeet.toLocaleString('en-US')} sq ft` : 'Size unavailable'}{details.noFee ? ' · No broker fee' : ''}</p>
          <p>{details.source === 'demo' ? 'Fictional demo listing. Photo is illustrative.' : 'Listing data from RentCast.'}</p>
          <Button className="primary" intent="primary" icon="heart" onClick={() => toggleSaved(details.id)} text={saved.includes(details.id) ? 'Remove from saved' : 'Save apartment'} />
        </>}
        {sources && <>
          <p><strong>Demo listings.</strong> All apartment records are fictional. Interior photos from Unsplash illustrate the listings.</p>
          <p><strong>Maps.</strong> Street tiles are from <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>. The offline borough outlines come from <a href="https://github.com/dwillis/nyc-maps">NYC Maps</a>.</p>
          <p><strong>Saved properties.</strong> Your shortlist is stored in this browser. Live listing details reappear after you fetch their ZIP code again.</p>
          {import.meta.env.DEV && <section className="live-source">
            <h3>RentCast</h3>
            {liveEnabled ? <form onSubmit={event => { event.preventDefault(); void refreshRentals(); }}>
              <label className="zip-field">NYC ZIP code <InputGroup value={zip} onChange={event => setZip(event.target.value)} inputMode="numeric" pattern="[0-9]{5}" maxLength={5} required placeholder="11211" /></label>
              <p>{remaining} requests remaining in the local budget.</p>
              <Button className="primary" intent="primary" type="submit" loading={refreshing} text="Fetch live rentals" />
              {liveMessage && <Callout className="live-error" intent="danger" role="alert">{liveMessage}</Callout>}
            </form> : <p>Enable RentCast on the local API to fetch live rentals.</p>}
            {activeZip && <Button className="switch-demo" variant="minimal" onClick={() => { setActiveZip(null); clearFilters(); closeDialog(); }} text="Switch to demo listings" />}
          </section>}
        </>}
      </DialogBody>
    </Dialog>
  </>;
}

createRoot(document.getElementById('root')!).render(<App />);
