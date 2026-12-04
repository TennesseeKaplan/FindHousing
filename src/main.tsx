import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Button, Callout, Card, Checkbox, Dialog, DialogBody, HTMLSelect, InputGroup, NonIdealState, Tag } from '@blueprintjs/core';
import 'modern-normalize/modern-normalize.css';
import '@blueprintjs/core/lib/css/blueprint.css';
import { Icon } from './icons';
import { listings, dollars } from './listings';
import type { RentalListing } from './listings';
import { RentalMap } from './RentalMap';
import { useShortlist } from './shortlist';
import './style.css';
import { ExplorePlaces } from './places/ExplorePlaces';

function bedLabel(bedrooms: number | null) {
  if (bedrooms === null) return 'Beds unavailable';
  return bedrooms === 0 ? 'Studio' : `${bedrooms} bed`;
}

const placesUrl = new URL(window.location.href);
placesUrl.searchParams.set('view', 'places');

function App() {
  const shortlist = useShortlist();
  const [view, setView] = useState<'explore' | 'saved'>(shortlist.hasInvite ? 'saved' : 'explore');
  const [inviteCopied, setInviteCopied] = useState(false);
  const [mobileMap, setMobileMap] = useState(false);
  const [draft, setDraft] = useState('');
  const [query, setQuery] = useState('');
  const [budget, setBudget] = useState('');
  const [beds, setBeds] = useState('');
  const [borough, setBorough] = useState('');
  const [noFee, setNoFee] = useState(false);
  const [sort, setSort] = useState('featured');
  const saved = shortlist.ids ?? [];
  const [selected, setSelected] = useState<string | null>(null);
  const [details, setDetails] = useState<RentalListing | null>(null);
  const [sources, setSources] = useState(false);
  const [liveEnabled, setLiveEnabled] = useState(false);
  const [localApiAvailable, setLocalApiAvailable] = useState(false);
  const [retrievedAt, setRetrievedAt] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);
  const [checkError, setCheckError] = useState('');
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
    if (!import.meta.env.DEV || !sources) return;
    const request = new AbortController();
    fetch('/api/rentcast/status', { signal: request.signal }).then(response => {
      if (!response.ok) throw new Error();
      return response.json();
    }).then(status => {
      setLocalApiAvailable(true);
      setLiveEnabled(status.enabled === true);
      setRemaining(status.remaining);
    }).catch(() => {
      if (!request.signal.aborted) {
        setLocalApiAvailable(false);
        setLiveEnabled(false);
      }
    });
    return () => request.abort();
  }, [sources]);

  async function loadRentals(live: boolean) {
    setRefreshing(true);
    setLiveMessage('');
    const requestedZip = zip.trim();
    try {
      const action = live ? 'refresh' : 'cache';
      const response = await fetch(`/api/rentcast/${action}?zip=${encodeURIComponent(requestedZip)}`, live ? {
        method: 'POST',
        headers: { 'X-FindHousing-Refresh': '1' },
      } : undefined);
      const data = await response.json();
      if (typeof data.remaining === 'number') setRemaining(data.remaining);
      if (!response.ok) throw new Error(data.error ?? 'Could not refresh rentals.');
      setLiveBatches(previous => ({ ...previous, [requestedZip]: data.listings }));
      setActiveZip(requestedZip);
      setRetrievedAt(data.retrievedAt);
      clearFilters();
      changeView('explore');
      closeDialog();
    } catch (error) {
      setLiveMessage(error instanceof Error ? error.message : 'Could not refresh rentals.');
    } finally {
      setRefreshing(false);
    }
  }

  async function checkAvailability(listing: RentalListing) {
    if (!activeZip || checking) return;
    const listingZip = activeZip;
    setChecking(true);
    setCheckError('');
    try {
      const search = new URLSearchParams({ zip: listingZip, id: listing.id });
      const response = await fetch(`/api/rentcast/check-availability?${search}`, {
        method: 'POST',
        headers: { 'X-FindHousing-Refresh': '1' },
      });
      const data = await response.json();
      if (typeof data.remaining === 'number') setRemaining(data.remaining);
      if (!response.ok) throw new Error(data.error ?? 'Availability could not be confirmed.');
      setLiveBatches(current => ({
        ...current,
        [listingZip]: current[listingZip].map(item => item.id === listing.id ? data.listing : item),
      }));
      setDetails(current => current?.id === listing.id ? data.listing : current);
    } catch (error) {
      setCheckError(error instanceof Error ? error.message : 'Availability could not be confirmed.');
    } finally {
      setChecking(false);
    }
  }

  const results = useMemo(() => {
    const search = query.trim().toLowerCase();
    const candidates = view === 'saved' || !activeZip ? listings : liveBatches[activeZip];
    const filtered = candidates.filter(listing => {
      if (view === 'saved') return shortlist.ids?.includes(listing.id);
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
  }, [view, query, budget, borough, beds, noFee, sort, activeZip, liveBatches, shortlist.ids]);

  const activeSelection = results.some(listing => listing.id === selected) ? selected : null;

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
    if (next === 'saved') shortlist.refresh();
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
      <button className="brand" aria-label="FindHousing home" onClick={() => changeView('explore')}><span className="brand-icon"><Icon name="logo" size={23} /></span><span className="brand-name">FindHousing<span className="brand-dot">.</span></span></button>
      <nav aria-label="Main navigation">
        <Button variant="minimal" aria-current={view === 'explore' ? 'page' : undefined} onClick={() => changeView('explore')} icon="map-marker">NYC Rentals</Button>
        <Button variant="minimal" aria-current={view === 'saved' ? 'page' : undefined} onClick={() => changeView('saved')} icon="heart">Saved <span className="desktop-only">Properties</span>{saved.length > 0 && <span className="saved-count">{saved.length}</span>}</Button>
        <a className="bp6-button bp6-minimal explore-nav" href={placesUrl.href}>Explore Places</a>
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
              <div className="result-count" aria-live="polite">{results.length} {results.length === 1 ? 'apartment' : 'apartments'}{view === 'explore' ? ' found' : ' saved'}</div>
              {view === 'explore' && activeZip && retrievedAt && <div className="result-count">Last ZIP fetch {new Date(retrievedAt).toLocaleString()}</div>}
            </div>
          {view === 'saved' ? shortlist.ids && <div className="shared-actions">
              <Button variant="minimal" icon="refresh" aria-label="Refresh saved properties" onClick={shortlist.refresh} />
              <Button variant="outlined" icon="link" text={inviteCopied ? 'Copied' : 'Copy invite'} onClick={async () => {
                try {
                  await navigator.clipboard.writeText(window.location.href);
                  setInviteCopied(true);
                } catch {
                  setInviteCopied(false);
                }
              }} />
            </div> : <label className="sort"><span>Sort by</span><HTMLSelect aria-label="Sort listings" value={sort} onChange={event => setSort(event.target.value)}><option value="featured">Featured</option><option value="low">Price · low to high</option><option value="high">Price · high to low</option></HTMLSelect></label>}
          </div>
          {!details && shortlist.error && <Callout intent="warning" role="status">{shortlist.error}</Callout>}
          <div className="cards">
            {results.map(listing => <article key={listing.id} ref={node => { if (node) cardElements.current.set(listing.id, node); else cardElements.current.delete(listing.id); }}>
              <Card className={`card ${activeSelection === listing.id ? 'active-card' : ''}`}>
                <div className="photo">
                  {listing.photo ? <img src={listing.photo} alt="" loading="lazy" /> : <div className="photo-placeholder"><Icon name="logo" size={33} /><span>Photo unavailable</span></div>}
                  {listing.noFee && <Tag className="no-fee" intent="success" minimal>No fee</Tag>}
                  <Button variant="minimal" className={`favorite ${saved.includes(listing.id) ? 'is-saved' : ''}`} disabled={listing.source !== 'demo' || !shortlist.ids || shortlist.pending} onClick={() => void shortlist.toggle(listing.id)} aria-label={`${saved.includes(listing.id) ? 'Remove' : 'Save'} ${listing.address}`} aria-pressed={saved.includes(listing.id)}><Icon name="heart" size={17} /></Button>
                </div>
                <div className="card-body">
                  <div className="price">{dollars.format(listing.rent)}<span> / mo</span></div>
                  <button className="card-link" onClick={() => { setSelected(listing.id); setCheckError(''); setDetails(listing); }}>{listing.address}</button>
                  <p className="neighborhood">{[listing.neighborhood, listing.borough].filter(Boolean).join(', ')}</p>
                  <p className="specs">{bedLabel(listing.bedrooms)}{listing.bathrooms !== null && <><span>·</span>{listing.bathrooms} bath</>}{listing.squareFeet && <><span>·</span>{listing.squareFeet.toLocaleString('en-US')} sq ft</>}</p>
                </div>
              </Card>
            </article>)}
            {view === 'saved' && results.length === 0 && <NonIdealState
              className="empty"
              icon="people"
              title={shortlist.ids ? 'Your shortlist is empty' : shortlist.hasInvite && !shortlist.error ? 'Loading saved properties' : 'Open your shortlist invite'}
              description={shortlist.ids ? 'Use the heart on a card or save from its details.' : undefined}
              action={shortlist.ids ? <Button className="primary" intent="primary" onClick={() => changeView('explore')} text="Explore rentals" /> : undefined}
            />}
            {view === 'explore' && results.length === 0 && <NonIdealState
              className="empty"
              icon="search"
              title="No apartments match"
              description="Try a different location or widen your filters."
              action={<Button className="primary" intent="primary" onClick={clearFilters} text="Clear filters" />}
            />}
          </div>
        </section>
        <Button className="primary mobile-toggle" intent="primary" aria-pressed={mobileMap} onClick={() => setMobileMap(!mobileMap)} icon={mobileMap ? 'list' : 'map'} text={mobileMap ? 'Show list' : 'Show map'} />
      </div>
    </main>
    <Dialog className={`housing-dialog ${details ? 'listing-dialog' : ''}`} isOpen={Boolean(details || sources)} onClose={closeDialog} title={details?.address ?? 'Data sources'}>
      <DialogBody className="dialog-body">
        {details && <>
          <div className="listing-overview">
            <div className="listing-visual">
              {details.photo
                ? <img className="detail-photo" src={details.photo} alt="Illustrative apartment interior" />
                : <div className="photo-placeholder"><Icon name="logo" size={38} /><span>Photo unavailable</span></div>}
            </div>
            <div className="listing-summary">
              <div className="location-label">{[details.neighborhood, details.borough].filter(Boolean).join(' · ')}</div>
              <div className="price">{dollars.format(details.rent)}<span> / mo</span></div>
              <Tag minimal intent={details.source === 'demo' ? 'none' : 'primary'}>{details.source === 'demo' ? 'Demo listing' : 'RentCast'}</Tag>
              {details.source === 'demo' && <p>The listing is fictional and the photo is illustrative.</p>}
            </div>
          </div>
          <h3 className="facts-heading">Apartment details</h3>
          <dl className="listing-facts">
            <div><dt>Bedrooms</dt><dd>{details.bedrooms === null ? 'Unavailable' : details.bedrooms === 0 ? 'Studio' : details.bedrooms}</dd></div>
            <div><dt>Bathrooms</dt><dd>{details.bathrooms ?? 'Unavailable'}</dd></div>
            <div><dt>Interior size</dt><dd>{details.squareFeet ? `${details.squareFeet.toLocaleString('en-US')} sq ft` : 'Unavailable'}</dd></div>
            <div><dt>Rent per sq ft</dt><dd>{details.squareFeet ? `$${(details.rent / details.squareFeet).toFixed(2)} / mo` : 'Unavailable'}</dd></div>
            <div><dt>Broker fee</dt><dd>{details.noFee === true ? 'No fee' : details.noFee === false ? 'Fee applies' : 'Unavailable'}</dd></div>
            <div><dt>Location</dt><dd>{details.coordinates ? <a href={`https://www.openstreetmap.org/?mlat=${details.coordinates[0]}&mlon=${details.coordinates[1]}#map=17/${details.coordinates.join('/')}`} target="_blank" rel="noreferrer">View on map</a> : 'Unavailable'}</dd></div>
          </dl>
          <div className="listing-actions">
            {details.source === 'demo' && <Button className="primary" intent="primary" icon="heart" disabled={!shortlist.ids || shortlist.pending}
              onClick={() => void shortlist.toggle(details.id)}
              text={shortlist.ids?.includes(details.id) ? 'Remove from saved' : 'Save apartment'} />}
          </div>
          {details.source === 'demo' && !shortlist.hasInvite && <p className="shared-help">Open your invite link to save this apartment.</p>}
          {details.source === 'rentcast' && <section className="live-source">
            <h3>Availability</h3>
            <p>{details.availability === 'active' ? 'Reported active' : details.availability === 'inactive' ? 'Reported inactive' : 'Status unavailable'}</p>
            {details.observedAt && <p>Retrieved {new Date(details.observedAt).toLocaleString()}</p>}
            {details.checkedAt && <p>Availability checked {new Date(details.checkedAt).toLocaleString()}</p>}
            {liveEnabled && <Button intent="primary" className="primary" loading={checking} disabled={remaining === 0} text="Check availability" onClick={() => void checkAvailability(details)} />}
            {liveEnabled && <p className="shared-help">Uses one RentCast request. {remaining} remaining.</p>}
            {checkError && <Callout className="live-error" intent="warning" role="alert">{checkError}</Callout>}
          </section>}
          {details.source === 'demo' && shortlist.error && <Callout intent="warning" role="status">{shortlist.error}</Callout>}
        </>}
        {sources && <>
          <p><strong>Demo listings.</strong> All apartment records are fictional. Interior photos from Unsplash illustrate the listings.</p>
          <p><strong>Maps.</strong> Street tiles are from <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>. The offline borough outlines come from <a href="https://github.com/dwillis/nyc-maps">NYC Maps</a>.</p>
          <p><strong>Saved properties.</strong> Everyone with the invite can see and edit the same saved demo listings.</p>
          {import.meta.env.DEV && <section className="live-source">
            <h3>RentCast</h3>
            {localApiAvailable ? <form onSubmit={event => {
              event.preventDefault();
              void loadRentals((event.nativeEvent as SubmitEvent).submitter?.getAttribute('value') === 'live');
            }}>
              <label className="zip-field">NYC ZIP code <InputGroup value={zip} onChange={event => setZip(event.target.value)} inputMode="numeric" pattern="[0-9]{5}" maxLength={5} required placeholder="11211" /></label>
              <p>{remaining} requests remaining in the local budget. Loading cached rentals uses zero calls.</p>
              <div className="listing-actions">
                <Button variant="outlined" type="submit" value="cached" disabled={refreshing} text="Load cached rentals" />
                <Button className="primary" intent="primary" type="submit" value="live" loading={refreshing} disabled={!liveEnabled || remaining === 0} text="Fetch live rentals" />
              </div>
              {liveMessage && <Callout className="live-error" intent="danger" role="alert">{liveMessage}</Callout>}
            </form> : <p>Start the local API to load cached or live rentals.</p>}
            {activeZip && <Button className="switch-demo" variant="minimal" onClick={() => { setActiveZip(null); clearFilters(); closeDialog(); }} text="Switch to demo listings" />}
          </section>}
        </>}
      </DialogBody>
    </Dialog>
  </>;
}

const exploreMode = new URLSearchParams(window.location.search).get('view') === 'places';
createRoot(document.getElementById('root')!).render(exploreMode ? <ExplorePlaces /> : <App />);
