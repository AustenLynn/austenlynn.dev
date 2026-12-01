// Contact form handler, run as an AWS Lambda function behind a function URL.
// It validates a submission, applies a rate limit and emails it to the site
// owner through Amazon SES. Message contents are never logged or stored.
import { createHash, randomBytes } from 'node:crypto';
import {
  dayKey,
  formatEmail,
  header,
  isAllowedOrigin,
  parseBody,
  parseOrigins,
  validate,
} from './logic.mjs';

const json = (statusCode, body, extra = {}) => ({
  statusCode,
  headers: {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    ...extra,
  },
  body: JSON.stringify(body),
});

/**
 * Build the handler around its dependencies so tests can pass in fakes.
 * `store` is a tiny key-value interface over DynamoDB (see awsStore below).
 */
export function createHandler({ send, store, env, now = () => new Date(), log = console }) {
  const allowed = parseOrigins(env.ALLOWED_ORIGINS);
  const perSenderLimit = Number(env.RATE_PER_SENDER ?? 5);
  const dailyLimit = Number(env.RATE_PER_DAY ?? 60);

  return async function handler(event) {
    const method = event.requestContext?.http?.method ?? 'GET';
    if (method !== 'POST') return json(405, { error: 'Method not allowed.' }, { allow: 'POST' });

    // Browsers always send Origin on a cross-site POST. Anything else is not
    // the site's own form.
    const origin = header(event, 'origin');
    if (!isAllowedOrigin(origin, allowed)) return json(403, { error: 'Not allowed.' });

    const parsed = parseBody(event);
    if (parsed.error === 'too_large') return json(413, { error: 'That message is too long.' });
    if (parsed.error) return json(400, { error: 'The form could not be read. Please try again.' });

    const done = () =>
      parsed.kind === 'form'
        ? {
            statusCode: 303,
            headers: { location: `${origin}/contact/thanks/`, 'cache-control': 'no-store' },
            body: '',
          }
        : json(200, { ok: true });

    const result = validate(parsed.data, parsed.kind);
    if (!result.ok) return json(400, { error: result.error });
    if (result.spam) {
      log.info(JSON.stringify({ outcome: 'dropped_spam' }));
      return done(); // look successful, send nothing
    }

    const today = dayKey(now());
    const expires = Math.floor(now().getTime() / 1000) + 24 * 60 * 60;
    try {
      const ip = event.requestContext?.http?.sourceIp ?? 'unknown';
      const salt = await store.saltFor(today, expires);
      const fingerprint = createHash('sha256').update(`${salt}:${ip}`).digest('hex').slice(0, 32);

      const senderCount = await store.increment(`sender#${today}#${fingerprint}`, expires);
      if (senderCount > perSenderLimit) {
        log.info(JSON.stringify({ outcome: 'rate_limited_sender' }));
        return json(429, { error: 'Too many messages. Please try again tomorrow.' });
      }
      const dayCount = await store.increment(`day#${today}`, expires);
      if (dayCount > dailyLimit) {
        log.warn(JSON.stringify({ outcome: 'rate_limited_day', dayCount }));
        return json(429, { error: 'The form is busy right now. Please try again tomorrow.' });
      }

      const { subject, text } = formatEmail(result.value);
      await send({ subject, text, replyTo: result.value.email });
      log.info(JSON.stringify({ outcome: 'sent' }));
      return done();
    } catch (error) {
      // Name and status only: never the message or the sender's details.
      log.error(
        JSON.stringify({
          outcome: 'error',
          name: error?.name,
          status: error?.$metadata?.httpStatusCode,
        }),
      );
      return json(500, {
        error:
          'Something went wrong on my side. Please try again in a moment, or reach me through GitHub.',
      });
    }
  };
}

/** DynamoDB-backed counters, plus a random salt that is replaced every day. */
export function awsStore({ db, table, commands }) {
  const { UpdateItemCommand, GetItemCommand, PutItemCommand } = commands;
  return {
    async increment(key, expires) {
      const out = await db.send(
        new UpdateItemCommand({
          TableName: table,
          Key: { pk: { S: key } },
          UpdateExpression: 'ADD #c :one SET #e = if_not_exists(#e, :e)',
          ExpressionAttributeNames: { '#c': 'count', '#e': 'expires' },
          ExpressionAttributeValues: { ':one': { N: '1' }, ':e': { N: String(expires) } },
          ReturnValues: 'UPDATED_NEW',
        }),
      );
      return Number(out.Attributes?.count?.N ?? 1);
    },
    // The salt is created at run time and lives only in the table, so sender
    // fingerprints cannot be reversed once the day's salt has expired.
    async saltFor(day, expires) {
      const key = { pk: { S: `salt#${day}` } };
      const existing = await db.send(
        new GetItemCommand({ TableName: table, Key: key, ConsistentRead: true }),
      );
      if (existing.Item?.salt?.S) return existing.Item.salt.S;
      const salt = randomBytes(24).toString('hex');
      try {
        await db.send(
          new PutItemCommand({
            TableName: table,
            Item: { ...key, salt: { S: salt }, expires: { N: String(expires + 24 * 60 * 60) } },
            ConditionExpression: 'attribute_not_exists(pk)',
          }),
        );
        return salt;
      } catch (error) {
        if (error?.name !== 'ConditionalCheckFailedException') throw error;
        const again = await db.send(
          new GetItemCommand({ TableName: table, Key: key, ConsistentRead: true }),
        );
        return again.Item.salt.S;
      }
    },
  };
}

// ---- Lambda entry point -------------------------------------------------
let cached;
export async function handler(event) {
  if (!cached) {
    // The AWS SDK ships with the Lambda runtime, so nothing is bundled.
    const { SESv2Client, SendEmailCommand } = await import('@aws-sdk/client-sesv2');
    const dynamo = await import('@aws-sdk/client-dynamodb');
    const ses = new SESv2Client({});
    const db = new dynamo.DynamoDBClient({});
    const env = process.env;
    cached = createHandler({
      env,
      store: awsStore({ db, table: env.RATE_TABLE, commands: dynamo }),
      send: ({ subject, text, replyTo }) =>
        ses.send(
          new SendEmailCommand({
            FromEmailAddress: env.CONTACT_FROM,
            Destination: { ToAddresses: [env.CONTACT_TO] },
            ReplyToAddresses: [replyTo],
            Content: {
              Simple: {
                Subject: { Data: subject, Charset: 'UTF-8' },
                Body: { Text: { Data: text, Charset: 'UTF-8' } },
              },
            },
          }),
        ),
    });
  }
  return cached(event);
}
