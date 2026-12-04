import { useEffect, useState } from 'react';
import { listings } from './listings';

const endpoint = 'https://nkbdklmzclhfuqkjohbh.supabase.co/rest/v1';
const publishableKey = 'sb_publishable_kYwIVK_AuNHbG1EmrlRbKg_-lJBbNBC';
const listId = 'nyc-rentals';
const legacySaveKey = 'findhousing:saved-rentals';
const demoIds = new Set(listings.map(listing => listing.id));

function readLegacySaves(): string[] {
  try {
    const stored: unknown = JSON.parse(localStorage.getItem(legacySaveKey) ?? '[]');
    return Array.isArray(stored) ? stored.filter(id => typeof id === 'string') : [];
  } catch {
    return [];
  }
}

function saveItems(key: string, ids: string[], signal?: AbortSignal) {
  return request(key, 'shared_shortlist_items?on_conflict=shortlist_id,listing_id', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Prefer: 'resolution=ignore-duplicates,return=minimal' },
    body: JSON.stringify(ids.map(id => ({ shortlist_id: listId, listing_id: id }))),
    signal,
  });
}

function readInviteKey() {
  const key = new URLSearchParams(window.location.hash.slice(1)).get('shortlist');
  return key && /^[a-f0-9]{64}$/.test(key) ? key : null;
}

async function request(key: string, path: string, options: RequestInit = {}) {
  const response = await fetch(`${endpoint}/${path}`, {
    ...options,
    headers: { apikey: publishableKey, 'x-shortlist-key': key, ...options.headers },
    cache: 'no-store',
    referrerPolicy: 'no-referrer',
  });
  if (!response.ok) throw new Error('The shared shortlist could not be updated. Try again.');
  return response;
}

export function useShortlist() {
  const [key] = useState(readInviteKey);
  const [ids, setIds] = useState<string[] | null>(null);
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);
  const [revision, setRevision] = useState(0);

  function refresh() {
    setRevision(current => current + 1);
  }

  useEffect(() => {
    if (!key) return;
    const refreshOnFocus = () => setRevision(current => current + 1);
    window.addEventListener('focus', refreshOnFocus);
    const interval = window.setInterval(() => {
      if (document.visibilityState === 'visible') refreshOnFocus();
    }, 12000);
    return () => {
      window.removeEventListener('focus', refreshOnFocus);
      window.clearInterval(interval);
    };
  }, [key]);

  useEffect(() => {
    if (!key || pending) return;
    const controller = new AbortController();
    const options = { signal: controller.signal };
    async function load() {
      try {
        const access = await request(key!, `shared_shortlists?select=id&id=eq.${listId}`, options);
        if (!(await access.json()).length && !controller.signal.aborted) {
          setIds(null);
          setError('This shared shortlist link is invalid.');
          return;
        }
        const previous = [...new Set(readLegacySaves().filter(id => demoIds.has(id)))];
        if (previous.length && !controller.signal.aborted) {
          await saveItems(key!, previous, controller.signal);
          try {
            const remaining = readLegacySaves().filter(id => !previous.includes(id));
            if (remaining.length) localStorage.setItem(legacySaveKey, JSON.stringify(remaining));
            else localStorage.removeItem(legacySaveKey);
          } catch {
            // A blocked browser store cannot be cleared. The import is idempotent.
          }
        }
        const response = await request(key!, `shared_shortlist_items?select=listing_id&shortlist_id=eq.${listId}`, options);
        const rows: { listing_id: string }[] = await response.json();
        if (!controller.signal.aborted) {
          setIds(rows.map(row => row.listing_id));
          setError('');
        }
      } catch {
        if (!controller.signal.aborted) setError('The shared shortlist could not be loaded. Try again.');
      }
    }
    void load();
    return () => controller.abort();
  }, [key, pending, revision]);

  async function toggle(id: string) {
    if (!key || !ids || pending) return;
    setPending(true);
    setError('');
    try {
      if (ids.includes(id)) {
        await request(key, `shared_shortlist_items?shortlist_id=eq.${listId}&listing_id=eq.${encodeURIComponent(id)}`, {
          method: 'DELETE',
          headers: { Prefer: 'return=representation' },
        });
        setIds(current => current?.filter(item => item !== id) ?? null);
      } else {
        await saveItems(key, [id]);
        setIds(current => current?.includes(id) ? current : [...(current ?? []), id]);
      }
    } catch {
      setError('The change could not be saved. Try again.');
    } finally {
      setPending(false);
    }
  }

  return { ids, error, pending, hasInvite: Boolean(key), refresh, toggle };
}
