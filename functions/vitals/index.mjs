// Real-user performance beacon, run as an AWS Lambda function. The site's
// Nginx forwards POST /api/vitals here, without the visitor's IP address or
// browser details. Each valid sample becomes one JSON log line; p75 values
// come from a CloudWatch Logs Insights query (see docs/runbook.md).
import { readBody, validateBatch } from './logic.mjs';

const reply = (statusCode, extra = {}) => ({
  statusCode,
  headers: { 'cache-control': 'no-store', ...extra },
  body: '',
});

// Written straight to stdout so each line is pure JSON, which CloudWatch Logs
// Insights reads as fields (console.info would prefix a request id).
const stdout = { info: (line) => process.stdout.write(`${line}\n`) };

export function createHandler({ log = stdout } = {}) {
  return async function handler(event) {
    const method = event.requestContext?.http?.method ?? 'GET';
    if (method !== 'POST') return reply(405, { allow: 'POST' });

    const body = readBody(event);
    if (body.error === 'too_large') return reply(413);
    if (body.error) return reply(400);

    const result = validateBatch(body.data);
    if (!result.ok) return reply(400);

    // The samples only: never the event, headers or request context.
    for (const sample of result.samples) log.info(JSON.stringify(sample));
    return reply(204);
  };
}

export const handler = createHandler();
