import type { Station } from './types.js';

const DATA_URL = './assets/data/stations.dat';

/**
 * Fetches the base64-encoded station payload and decodes it into station
 * objects. Keeping the payload encoded and out of index.html means a plain
 * "view page source" shows no stream URLs; this is light obfuscation for
 * casual scraping, not a real access-control boundary (anyone inspecting
 * network requests or this script can still decode it).
 */
export async function loadStations(): Promise<Station[]> {
  const res = await fetch(DATA_URL, { cache: 'no-store' });
  if (!res.ok) {
    throw new Error(`Failed to load station list (${res.status})`);
  }
  const encoded = await res.text();
  const json = atob(encoded.trim());
  const stations = JSON.parse(json) as Station[];
  return stations.filter(isValidStation);
}

/** Basic shape/protocol validation before anything touches the DOM or <audio>. */
function isValidStation(s: unknown): s is Station {
  if (typeof s !== 'object' || s === null) return false;
  const st = s as Record<string, unknown>;
  const okString = (v: unknown) => typeof v === 'string' && v.length > 0;
  if (!okString(st.name) || !okString(st.stream) || !okString(st.logo)) return false;
  if (st.lang !== 'si' && st.lang !== 'ta' && st.lang !== 'en') return false;
  try {
    const url = new URL(st.stream as string);
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return false;
  } catch {
    return false;
  }
  return true;
}
