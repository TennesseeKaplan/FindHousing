import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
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
  const dialog = useRef<HTMLDialogElement>(null);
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
    if (details || sources) dialog.current?.showModal();
    else dialog.current?.close();
  }, [details, sources]);

  const results = useMemo(() => {
    const search = query.trim().toLowerCase();
    const filtered = listings.filter(listing => {
      if (view === 'saved') return saved.includes(listing.id);
      const location = `${listing.address} ${listing.neighborhood} ${listing.borough} new york city nyc`.toLowerCase();
      return search.split(/\s+/).every(term => location.includes(term))
        && (!budget || listing.rent <= Number(budget))
        && (!borough || listing.borough === borough)
        && (!beds || (beds === '3' ? listing.bedrooms >= 3 : listing.bedrooms === Number(beds)))
        && (!noFee || listing.noFee);
    });
    if (sort === 'low') filtered.sort((a, b) => a.rent - b.rent);
    if (sort === 'high') filtered.sort((a, b) => b.rent - a.rent);
    return filtered;
  }, [view, saved, query, budget, borough, beds, noFee, sort]);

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
        <button aria-current={view === 'explore' ? 'page' : undefined} onClick={() => changeView('explore')}><Icon name="pin" size={17} /> NYC Rentals</button>
        <button aria-current={view === 'saved' ? 'page' : undefined} onClick={() => changeView('saved')}><Icon name="heart" size={17} /> Saved <span className="desktop-only">Properties</span>{saved.length > 0 && <span className="saved-count">{saved.length}</span>}</button>
      </nav>
      <button className="sources" aria-label="Data Sources" onClick={() => setSources(true)}><Icon name="layers" size={17} /><span>Data Sources</span></button>
    </header>

    <main>
      <div className="intro">
        <div>
          <div className="location-label"><Icon name="pin" size={14} /> NEW YORK CITY, NY</div>
          <h1>{view === 'explore' ? 'Find your NYC apartment.' : 'Saved properties'}</h1>
        </div>
        <button className="demo-label" onClick={() => setSources(true)}><span /> Demo listings</button>
      </div>

      {view === 'explore' && <form className="filters" onSubmit={event => { event.preventDefault(); setQuery(draft); }}>
        <label className="search-box"><Icon name="search" size={19} /><input aria-label="Search rentals" placeholder="Neighborhood, borough, or address" value={draft} onChange={event => { setDraft(event.target.value); if (!event.target.value) setQuery(''); }} /></label>
        <select aria-label="Borough" value={borough} onChange={event => setBorough(event.target.value)}>
          <option value="">All boroughs</option>
          {['Manhattan', 'Brooklyn', 'Queens', 'Bronx', 'Staten Island'].map(value => <option key={value}>{value}</option>)}
        </select>
        <select aria-label="Maximum rent" value={budget} onChange={event => setBudget(event.target.value)}>
          <option value="">Any price</option>
          {[2500, 3000, 3500, 4000, 4500, 5000, 6000].map(value => <option value={value} key={value}>Up to {dollars.format(value)}</option>)}
        </select>
        <select aria-label="Bedrooms" value={beds} onChange={event => setBeds(event.target.value)}>
          <option value="">Any beds</option><option value="0">Studio</option><option value="1">1 bed</option><option value="2">2 beds</option><option value="3">3+ beds</option>
        </select>
        <label className={`fee-filter ${noFee ? 'checked' : ''}`}><input type="checkbox" checked={noFee} onChange={event => setNoFee(event.target.checked)} /> No broker fee</label>
        <button className="primary search-button" type="submit"><Icon name="search" size={17} /> Search</button>
      </form>}

      <div className={`workspace ${mobileMap ? 'mobile-map' : ''} ${view === 'saved' ? 'saved-view' : ''}`}>
        <RentalMap listings={results} selectedId={activeSelection} onSelect={selectMarker} visible={mobileMap || matchMedia('(min-width: 801px)').matches} />
        <section className="results" aria-label="Rental results">
          <div className="results-heading">
            <div>
              <h2>{view === 'explore' ? (borough || 'NYC rentals') : 'Your shortlist'}</h2>
              <div className="result-count" aria-live="polite">{results.length} {results.length === 1 ? 'apartment' : 'apartments'}{view === 'saved' ? ' saved' : ' found'}</div>
            </div>
            <label className="sort"><span>Sort by</span><select aria-label="Sort listings" value={sort} onChange={event => setSort(event.target.value)}><option value="featured">Featured</option><option value="low">Price · low to high</option><option value="high">Price · high to low</option></select></label>
          </div>
          {storageFailed && <p className="storage-warning" role="status">Browser storage is unavailable. Saves last for this visit.</p>}
          <div className="cards">
            {results.map(listing => <article key={listing.id} ref={node => { if (node) cardElements.current.set(listing.id, node); else cardElements.current.delete(listing.id); }} className={`card ${activeSelection === listing.id ? 'active-card' : ''}`}>
              <div className="photo">
                <img src={listing.photo} alt="" loading="lazy" />
                {listing.noFee && <span className="no-fee">NO FEE</span>}
                <button className={`favorite ${saved.includes(listing.id) ? 'is-saved' : ''}`} onClick={() => toggleSaved(listing.id)} aria-label={`Save ${listing.address}`} aria-pressed={saved.includes(listing.id)}><Icon name="heart" size={17} /></button>
              </div>
              <div className="card-body">
                <div className="price">{dollars.format(listing.rent)}<span> / mo</span></div>
                <button className="card-link" onClick={() => { setSelected(listing.id); setDetails(listing); }}>{listing.address}</button>
                <p className="neighborhood">{listing.neighborhood}, {listing.borough}</p>
                <p className="specs">{listing.bedrooms ? `${listing.bedrooms} bed` : 'Studio'}<span>·</span>{listing.bathrooms} bath{listing.squareFeet && <><span>·</span>{listing.squareFeet.toLocaleString('en-US')} sq ft</>}</p>
              </div>
            </article>)}
            {results.length === 0 && <div className="empty">
              <Icon name={view === 'saved' ? 'heart' : 'search'} size={28} />
              <h3>{view === 'saved' ? 'Your shortlist is empty' : 'No apartments match'}</h3>
              <p>{view === 'saved' ? 'Save an apartment using the heart on its listing card.' : 'Try a different location or widen your filters.'}</p>
              <button className="primary" onClick={view === 'saved' ? () => changeView('explore') : clearFilters}>{view === 'saved' ? 'Explore rentals' : 'Clear filters'}</button>
            </div>}
          </div>
        </section>
        <button className="primary mobile-toggle" aria-pressed={mobileMap} onClick={() => setMobileMap(!mobileMap)}><Icon name={mobileMap ? 'list' : 'map'} size={18} /> {mobileMap ? 'Show list' : 'Show map'}</button>
      </div>
    </main>
    <dialog ref={dialog} onClose={closeDialog} aria-labelledby="dialog-heading" onClick={event => { if (event.target === event.currentTarget) closeDialog(); }}>
      <div className="dialog-body">
        <button className="dialog-close" onClick={closeDialog} aria-label="Close"><Icon name="close" /></button>
        {details && <>
          <img className="detail-photo" src={details.photo} alt="Illustrative apartment interior" />
          <div className="location-label">{details.neighborhood} · {details.borough}</div>
          <h2 id="dialog-heading">{details.address}</h2>
          <div className="price">{dollars.format(details.rent)}<span> / mo</span></div>
          <p>{details.bedrooms ? `${details.bedrooms} bed` : 'Studio'} · {details.bathrooms} bath · {details.squareFeet ? `${details.squareFeet.toLocaleString('en-US')} sq ft` : 'Size unavailable'}{details.noFee ? ' · No broker fee' : ''}</p>
          <p>Fictional demo listing. Photo is illustrative.</p>
          <button className="primary" onClick={() => toggleSaved(details.id)}><Icon name="heart" size={17} /> {saved.includes(details.id) ? 'Remove from saved' : 'Save apartment'}</button>
        </>}
        {sources && <>
          <h2 id="dialog-heading">Data sources</h2>
          <p><strong>Demo listings.</strong> All apartment records are fictional. Interior photos from Unsplash illustrate the listings.</p>
          <p><strong>Maps.</strong> Street tiles are from <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>. The offline borough outlines come from <a href="https://github.com/dwillis/nyc-maps">NYC Maps</a>.</p>
          <p><strong>Saved properties.</strong> Your shortlist is stored in this browser.</p>
        </>}
      </div>
    </dialog>
  </>;
}

createRoot(document.getElementById('root')!).render(<App />);
