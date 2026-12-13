// Lighthouse CI budgets (lighthouserc.cjs): failed assertions from
// .lighthouseci/assertion-results.json become findings.
import { finding } from '../findings.mjs';

export function checkLighthouse(results) {
  return results
    .filter((r) => !r.passed)
    .map((r) =>
      finding(
        'lighthouse-budget',
        r.level === 'error' ? 'high' : 'medium',
        new URL(r.url).pathname,
        `${r.auditId}: ${r.actual} against a budget of ${r.expected} (${r.name})`,
      ),
    );
}
