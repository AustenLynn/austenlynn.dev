// The shape every collector returns, and how findings are grouped before
// triage so one header mistake on 13 pages is one item, not 13.

/**
 * @typedef {'high'|'medium'|'low'} Severity
 * @typedef {{check: string, severity: Severity, location: string, evidence: string}} Finding
 * @typedef {{id: string, check: string, severity: Severity, locations: string[], evidence: string}} Group
 */

/** @returns {Finding} */
export const finding = (check, severity, location, evidence) => ({
  check,
  severity,
  location,
  evidence: String(evidence).slice(0, 500),
});

const rank = { high: 0, medium: 1, low: 2 };

/** Group by check and evidence; most severe first; ids F1, F2, ... */
export function group(findings) {
  const byKey = new Map();
  for (const f of findings) {
    const key = `${f.check}\u0000${f.evidence}`;
    const g = byKey.get(key) ?? {
      check: f.check,
      severity: f.severity,
      locations: [],
      evidence: f.evidence,
    };
    if (!g.locations.includes(f.location)) g.locations.push(f.location);
    byKey.set(key, g);
  }
  return [...byKey.values()]
    .sort((a, b) => rank[a.severity] - rank[b.severity] || a.check.localeCompare(b.check))
    .map((g, i) => ({ id: `F${i + 1}`, ...g }));
}
