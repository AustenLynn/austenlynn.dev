// Validation for real-user performance samples. Only these five fields are
// accepted; anything else is refused, so nothing personal can be stored by
// accident.

export const MAX_BODY = 1024;
export const MAX_BATCH = 5;

const METRICS = {
  LCP: { max: 60_000 },
  INP: { max: 60_000 },
  FCP: { max: 60_000 },
  TTFB: { max: 60_000 },
  CLS: { max: 10 },
};
const RATINGS = new Set(['good', 'needs-improvement', 'poor']);
const DEVICES = new Set(['mobile', 'desktop']);
const FIELDS = new Set(['name', 'value', 'rating', 'path', 'device']);
// A path on this site: starts with one slash, plain characters only.
const PATH = /^\/(?!\/)[A-Za-z0-9\-._~/]{0,99}$/;

/** @returns {{ok: true, sample: object} | {ok: false, error: string}} */
export function validateSample(data) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) return fail('not an object');
  for (const key of Object.keys(data)) if (!FIELDS.has(key)) return fail(`unexpected field ${key}`);
  const { name, value, rating, path, device } = data;
  const metric = METRICS[name];
  if (!metric) return fail('unknown metric');
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || value > metric.max) {
    return fail('value out of range');
  }
  if (!RATINGS.has(rating)) return fail('unknown rating');
  if (!DEVICES.has(device)) return fail('unknown device');
  if (typeof path !== 'string' || !PATH.test(path)) return fail('bad path');
  return { ok: true, sample: { vital: name, value, rating, path, device } };
}

const fail = (error) => ({ ok: false, error });

/** One sample, or an array of 1 to MAX_BATCH samples; all valid or none. */
export function validateBatch(data) {
  const items = Array.isArray(data) ? data : [data];
  if (items.length < 1 || items.length > MAX_BATCH) return fail('batch size');
  const samples = [];
  for (const item of items) {
    const result = validateSample(item);
    if (!result.ok) return result;
    samples.push(result.sample);
  }
  return { ok: true, samples };
}

export function readBody(event) {
  const raw = event.isBase64Encoded
    ? Buffer.from(event.body ?? '', 'base64').toString('utf8')
    : (event.body ?? '');
  if (Buffer.byteLength(raw) > MAX_BODY) return { error: 'too_large' };
  try {
    return { data: JSON.parse(raw) };
  } catch {
    return { error: 'unreadable' };
  }
}
