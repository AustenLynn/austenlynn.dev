// Uptime history from the scheduled check (the uptime-log branch,
// uptime.jsonl): any failed check in the last day is a finding.
import { finding } from '../findings.mjs';

const DAY = 24 * 60 * 60 * 1000;

export function checkUptime(lines, { now = new Date() } = {}) {
  const recent = lines.filter((l) => now - new Date(l.time) <= DAY);
  const failed = recent.filter((l) => !l.ok);
  if (!failed.length) return [];
  const kinds = [...new Set(failed.map((l) => l.failure))].join(', ');
  return [
    finding(
      'uptime',
      'high',
      '/',
      `${failed.length} of ${recent.length} checks failed in the last 24 h (${kinds}); last at ${failed.at(-1).time}`,
    ),
  ];
}
