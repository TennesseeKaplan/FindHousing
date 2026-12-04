import { createServer } from 'node:http';
import { mkdirSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';

const port = 3001;
const windowMs = 31 * 24 * 60 * 60 * 1000;
const apiKey = process.env.RENTCAST_API_KEY?.trim();
const enabled = Boolean(apiKey && process.env.RENTCAST_ENABLE_LIVE === '1');
const limit = Number(process.env.RENTCAST_REQUEST_LIMIT ?? 45);
if (!Number.isInteger(limit) || limit < 1 || limit > 45) {
  throw new Error('RENTCAST_REQUEST_LIMIT must be a whole number from 1 to 45.');
}

mkdirSync('.local', { recursive: true });
const db = new DatabaseSync('.local/rentcast.sqlite');
db.exec('PRAGMA busy_timeout = 5000; CREATE TABLE IF NOT EXISTS attempts (time INTEGER NOT NULL)');
const count = db.prepare('SELECT COUNT(*) AS total FROM attempts WHERE time > ?');
const insert = db.prepare('INSERT INTO attempts (time) VALUES (?)');
const prune = db.prepare('DELETE FROM attempts WHERE time <= ?');
const remaining = () => Math.max(0, limit - count.get(Date.now() - windowMs).total);
db.exec(`CREATE TABLE IF NOT EXISTS rental_cache (
  zip TEXT PRIMARY KEY, retrieved_at TEXT NOT NULL, listings TEXT NOT NULL
)`);
const getCache = db.prepare('SELECT retrieved_at, listings FROM rental_cache WHERE zip = ?');
const putCache = db.prepare(`INSERT INTO rental_cache VALUES (?, ?, ?)
  ON CONFLICT(zip) DO UPDATE SET retrieved_at = excluded.retrieved_at, listings = excluded.listings`);
const rentalEndpoint = 'https://api.rentcast.io/v1/listings/rental/long-term';
const pending = new Set();

function boroughFor(zip) {
  if (/^10[012]\d{2}$/.test(zip)) return 'Manhattan';
  if (/^103\d{2}$/.test(zip)) return 'Staten Island';
  if (/^104\d{2}$/.test(zip)) return 'Bronx';
  if (/^112\d{2}$/.test(zip)) return 'Brooklyn';
  if (/^11[1346]\d{2}$/.test(zip)) return 'Queens';
  return null;
}

function reserveRequest() {
  db.exec('BEGIN IMMEDIATE');
  try {
    const now = Date.now();
    prune.run(now - windowMs);
    const available = remaining() > 0;
    if (available) insert.run(now);
    db.exec('COMMIT');
    return available;
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}

function normalize(record, zip, borough, observedAt) {
  if (!record || typeof record.id !== 'string' || typeof record.addressLine1 !== 'string'
    || record.state !== 'NY' || record.zipCode !== zip || !Number.isFinite(record.price) || record.price <= 0) return null;

  return {
    id: `rentcast-${record.id}`,
    propertyId: null,
    type: 'rent',
    source: 'rentcast',
    address: [record.addressLine1, record.addressLine2].filter(Boolean).join(' '),
    neighborhood: null,
    borough,
    coordinates: Number.isFinite(record.latitude) && Number.isFinite(record.longitude)
      ? [record.latitude, record.longitude] : null,
    rent: record.price,
    bedrooms: Number.isFinite(record.bedrooms) ? record.bedrooms : null,
    bathrooms: Number.isFinite(record.bathrooms) ? record.bathrooms : null,
    squareFeet: Number.isFinite(record.squareFootage) ? record.squareFootage : null,
    noFee: null,
    photo: null,
    observedAt,
    availability: record.status === 'Active' ? 'active' : record.status === 'Inactive' ? 'inactive' : 'unknown',
  };
}

function respond(response, status, payload) {
  response.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
  response.end(JSON.stringify(payload));
}

const server = createServer(async (request, response) => {
  const url = new URL(request.url, 'http://localhost');
  if (request.method === 'GET' && url.pathname === '/api/rentcast/status') {
    return respond(response, 200, { enabled, remaining: remaining() });
  }
  const cachedRead = request.method === 'GET' && url.pathname === '/api/rentcast/cache';
  const refresh = request.method === 'POST' && url.pathname === '/api/rentcast/refresh';
  const check = request.method === 'POST' && url.pathname === '/api/rentcast/check-availability';
  if (!cachedRead && !refresh && !check) return respond(response, 404, { error: 'Unknown endpoint.' });

  const zip = url.searchParams.get('zip')?.trim() ?? '';
  const borough = boroughFor(zip);
  if (!borough) return respond(response, 400, { error: 'Enter a five-digit NYC ZIP code.' });
  const cached = getCache.get(zip);
  const cachedListings = cached ? JSON.parse(cached.listings) : [];
  if (cachedRead) {
    if (!cached) return respond(response, 404, { error: 'No cached rentals for this ZIP code yet.' });
    return respond(response, 200, { listings: cachedListings, retrievedAt: cached.retrieved_at, remaining: remaining() });
  }
  // A custom header keeps ordinary cross-origin forms from triggering a live request.
  if (request.headers['x-findhousing-refresh'] !== '1') return respond(response, 403, { error: 'Refresh header required.' });
  if (!enabled) return respond(response, 403, { error: 'Live RentCast access is disabled.' });

  const id = url.searchParams.get('id');
  if (check && !cachedListings.some(listing => listing.id === id)) {
    return respond(response, 404, { error: 'This rental is missing from the saved ZIP results.' });
  }
  if (pending.has(zip)) return respond(response, 409, { error: 'Another request for this ZIP code is running.' });
  pending.add(zip);

  try {
    if (!reserveRequest()) return respond(response, 429, { error: 'The local RentCast request budget is exhausted.', remaining: 0 });
    const providerId = check ? id.slice('rentcast-'.length) : null;
    const endpoint = new URL(check ? `${rentalEndpoint}/${encodeURIComponent(providerId)}` : rentalEndpoint);
    if (refresh) endpoint.search = new URLSearchParams({ zipCode: zip, status: 'Active', limit: '50' });
    const upstream = await fetch(endpoint, {
      headers: { 'X-Api-Key': apiKey, Accept: 'application/json' },
      redirect: 'error',
      signal: AbortSignal.timeout(12000),
    });
    if (!upstream.ok) {
      const error = check && upstream.status === 404
        ? 'RentCast no longer returns this listing. Availability could not be confirmed.'
        : `RentCast returned HTTP ${upstream.status}.`;
      return respond(response, 502, { error, remaining: remaining() });
    }
    const payload = await upstream.json();
    const observedAt = new Date().toISOString();
    if (check) {
      if (payload?.id !== providerId) throw new Error('Unexpected listing ID');
      const availability = payload.status === 'Active' ? 'active' : payload.status === 'Inactive' ? 'inactive' : 'unknown';
      const listing = cachedListings.find(item => item.id === id);
      const checked = { ...listing, availability, checkedAt: observedAt };
      const listings = cachedListings.map(item => item.id === id ? checked : item);
      putCache.run(zip, cached.retrieved_at, JSON.stringify(listings));
      return respond(response, 200, { listing: checked, remaining: remaining() });
    }
    if (!Array.isArray(payload)) throw new Error('Unexpected RentCast response');
    const fresh = payload.map(record => normalize(record, zip, borough, observedAt)).filter(Boolean);
    if (payload.length && !fresh.length) throw new Error('No valid listings in RentCast response');
    const merged = new Map(cachedListings.map(listing => [listing.id, listing]));
    for (const listing of fresh) merged.set(listing.id, listing);
    const listings = [...merged.values()].sort((left, right) => right.observedAt.localeCompare(left.observedAt));
    putCache.run(zip, observedAt, JSON.stringify(listings));
    return respond(response, 200, { listings, retrievedAt: observedAt, remaining: remaining() });
  } catch {
    return respond(response, 502, { error: 'Could not complete the RentCast request. Cached results are still available.', remaining: remaining() });
  } finally {
    pending.delete(zip);
  }
});
server.listen(port, '127.0.0.1', () => console.log(`FindHousing API listening on http://127.0.0.1:${port}`));
