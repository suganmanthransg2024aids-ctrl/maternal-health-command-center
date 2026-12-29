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

/** Sends a change and rejects unless the server confirms it was saved. */
export async function saveJson(url, body, method = 'POST') {
  let res;
  try {
    res = await apiFetch(url, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
  } catch {
    throw new Error('Not saved. Check your connection and try again.');
  }
  const data = await res.json().catch(() => ({}));
  if (res.status === 401) throw new Error('Not saved. Please sign in again.');
  if (res.status === 503) throw new Error('Not saved. Check your connection and try again.');
  if (!res.ok) throw new Error(`Not saved. ${data.error || 'Please try again.'}`);
  return data;
}
