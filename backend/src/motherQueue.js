import { asyncRoute, findPatientFor } from './helpers.js';
import { stableKey } from './store.js';

const queues = new Map();

/**
 * Runs changes to one mother one after another, so two people saving at the
 * same moment both keep their work and the latest entry really is the latest.
 */
export function oneAtATime(handler) {
  return asyncRoute(async (req, res) => {
    const rec = findPatientFor(req.user, req.params.uid);
    if (!rec) return res.status(404).json({ error: 'Patient not found' });
    const key = stableKey(rec);
    const run = (queues.get(key) || Promise.resolve()).then(() => handler(req, res));
    const settled = run.catch(() => {});
    queues.set(key, settled);
    settled.then(() => { if (queues.get(key) === settled) queues.delete(key); });
    return run;
  });
}
