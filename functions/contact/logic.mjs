// Pure helpers for the contact function: parsing, validation and message
// formatting. No AWS calls here, so everything is easy to test.

export const LIMITS = {
  bodyBytes: 12_000,
  name: 100,
  email: 200,
  messageMin: 20,
  messageMax: 4000,
  short: 100,
  /** a person needs at least this long to fill the form */
  minFillMs: 2500,
};

/** Origins allowed to post, from a comma-separated setting. */
export function parseOrigins(value = '') {
  return value
    .split(',')
    .map((o) => o.trim().replace(/\/$/, ''))
    .filter(Boolean);
}

export function isAllowedOrigin(origin, allowed) {
  return typeof origin === 'string' && allowed.includes(origin.replace(/\/$/, ''));
}

/** Decode the request body into a flat object of strings. */
export function parseBody(event) {
  const raw = event.isBase64Encoded
    ? Buffer.from(event.body ?? '', 'base64').toString('utf8')
    : (event.body ?? '');
  if (Buffer.byteLength(raw, 'utf8') > LIMITS.bodyBytes) {
    return { error: 'too_large' };
  }
  const type = String(header(event, 'content-type') ?? '').toLowerCase();
  try {
    if (type.startsWith('application/json')) {
      const data = JSON.parse(raw);
      if (data === null || typeof data !== 'object' || Array.isArray(data)) {
        return { error: 'bad_body' };
      }
      return { kind: 'json', data };
    }
    if (type.startsWith('application/x-www-form-urlencoded')) {
      return { kind: 'form', data: Object.fromEntries(new URLSearchParams(raw)) };
    }
  } catch {
    return { error: 'bad_body' };
  }
  return { error: 'bad_type' };
}

export function header(event, name) {
  const headers = event.headers ?? {};
  const key = Object.keys(headers).find((k) => k.toLowerCase() === name);
  return key ? headers[key] : undefined;
}

/** Remove control characters; optionally collapse to a single line. */
export function clean(value, { singleLine = false } = {}) {
  if (typeof value !== 'string') return '';
  // eslint-disable-next-line no-control-regex
  let out = value.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '');
  if (singleLine) out = out.replace(/[\r\n\t]+/g, ' ');
  return out.trim();
}

const EMAIL = /^[^\s@<>()[\]\\,;:"]+@[^\s@<>()[\]\\,;:"]+\.[^\s@<>()[\]\\,;:"]{2,}$/;

/**
 * Check a submission. Returns { ok: true, value } with cleaned fields,
 * { ok: false, error } with a message safe to show the sender, or
 * { ok: true, spam: true } when it should be dropped silently.
 */
export function validate(data, kind = 'json') {
  // The trap field is invisible to people. Anything in it means a script.
  if (clean(String(data.company_website ?? '')) !== '') return { ok: true, spam: true };
  if (kind === 'json') {
    const elapsed = Number(data.elapsedMs);
    if (Number.isFinite(elapsed) && elapsed < LIMITS.minFillMs) return { ok: true, spam: true };
  }

  const value = {
    name: clean(data.name, { singleLine: true }),
    email: clean(data.email, { singleLine: true }),
    message: clean(data.message),
    budget: clean(data.budget, { singleLine: true }),
    timeline: clean(data.timeline, { singleLine: true }),
  };

  if (!value.name) return fail('Please add your name.');
  if (value.name.length > LIMITS.name) return fail('That name is too long.');
  if (!EMAIL.test(value.email) || value.email.length > LIMITS.email) {
    return fail('Please check your email address.');
  }
  if (value.message.length < LIMITS.messageMin) {
    return fail('Please tell me a little more about the project.');
  }
  if (value.message.length > LIMITS.messageMax) {
    return fail('That message is too long. Please keep it under 4,000 characters.');
  }
  if (value.budget.length > LIMITS.short || value.timeline.length > LIMITS.short) {
    return fail('The budget or timeline is too long.');
  }
  return { ok: true, value };
}

const fail = (error) => ({ ok: false, error });

/** The email that lands in the inbox. Plain text only. */
export function formatEmail(value) {
  const lines = [`Name:     ${value.name}`, `Email:    ${value.email}`];
  if (value.budget) lines.push(`Budget:   ${value.budget}`);
  if (value.timeline) lines.push(`Timeline: ${value.timeline}`);
  lines.push(
    '',
    value.message,
    '',
    '--',
    'Sent from the contact form. Reply to this email to answer the sender.',
  );
  return {
    subject: `New project enquiry from ${value.name}`.slice(0, 150),
    text: lines.join('\n'),
  };
}

/** UTC day, used to bucket rate limits and rotate the salt. */
export function dayKey(now = new Date()) {
  return now.toISOString().slice(0, 10);
}
