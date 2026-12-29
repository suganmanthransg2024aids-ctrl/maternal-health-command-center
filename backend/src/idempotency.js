/**
 * A save that is sent twice (double click, or a retry after a lost reply) runs
 * once: the second request gets the first one's answer. The browser sends the
 * same Idempotency-Key for both. Keys are per user and forgotten on restart.
 */
const KEEP_MS = 60 * 60 * 1000;
const seen = new Map();

export function runOnce(req, res, next) {
  const header = req.get('Idempotency-Key');
  if (!header || req.method === 'GET') return next();
  if (!/^[\w-]{16,64}$/.test(header)) return res.status(400).json({ error: 'Invalid Idempotency-Key' });

  const now = Date.now();
  for (const [key, entry] of seen) {
    if (now - entry.at < KEEP_MS) break;
    seen.delete(key);
  }

  const key = `${req.user.username} ${req.method} ${req.path} ${header}`;
  const earlier = seen.get(key);
  if (earlier) return earlier.reply.then((r) => (r ? res.status(r.status).json(r.body) : next()));

  let settle;
  seen.set(key, { at: now, reply: new Promise((resolve) => { settle = resolve; }) });
  const json = res.json.bind(res);
  res.json = (body) => {
    const ok = res.statusCode < 400;
    if (!ok) seen.delete(key);
    settle(ok ? { status: res.statusCode, body } : null);
    return json(body);
  };
  // A reply that is not JSON has nothing to repeat. A dropped connection does not
  // settle here: the save may still finish, and a retry should wait for its result.
  res.on('finish', () => settle(null));
  next();
}
