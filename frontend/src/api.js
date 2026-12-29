export const SESSION_ENDED = 'ccmc:session-ended';
export const LOAD_FAILED = 'ccmc:load-failed';

/**
 * fetch() for the app's own API. Announces an expired session, and rejects a
 * failed read so that callers never mistake an error reply for data.
 */
export async function apiFetch(url, options = {}) {
  const isRead = (options.method || 'GET') === 'GET';
  let res;
  try {
    res = await fetch(url, options);
  } catch (e) {
    if (isRead) window.dispatchEvent(new Event(LOAD_FAILED));
    throw e;
  }
  if (res.status === 401) window.dispatchEvent(new Event(SESSION_ENDED));
  else if (!res.ok && isRead) window.dispatchEvent(new Event(LOAD_FAILED));
  if (!res.ok && isRead) throw new Error(`Request failed (${res.status})`);
  return res;
}

// The same change keeps its key until the server confirms it, so a double click
// or a retry is recognised as one save.
const unconfirmed = new Map();
const newKey = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('');

/** Sends a change and rejects unless the server confirms it was saved. */
export async function saveJson(url, body, method = 'POST') {
  const payload = JSON.stringify(body);
  const change = `${method} ${url} ${payload}`;
  if (!unconfirmed.has(change)) unconfirmed.set(change, newKey());
  let res;
  try {
    res = await apiFetch(url, {
      method,
      headers: { 'Content-Type': 'application/json', 'Idempotency-Key': unconfirmed.get(change) },
      body: payload,
    });
  } catch {
    throw new Error('Not saved. Check your connection and try again.');
  }
  const data = await res.json().catch(() => ({}));
  if (res.status < 500) unconfirmed.delete(change);
  if (res.status === 401) throw new Error('Not saved. Please sign in again.');
  if (res.status === 503) throw new Error('Not saved. Check your connection and try again.');
  if (!res.ok) throw new Error(`Not saved. ${data.error || 'Please try again.'}`);
  return data;
}
