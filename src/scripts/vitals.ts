// Real-user performance measurement. Collects this page view's Core Web
// Vitals and sends them once, to this site (/api/vitals), when the page is
// hidden. Sent: metric name, value, rating, page path, mobile or desktop.
// Not sent: anything that identifies the visitor. Nothing is stored in the
// browser. Visitors whose browser signals Global Privacy Control are not
// measured at all. See the privacy notice.
import { onCLS, onFCP, onINP, onLCP, onTTFB, type Metric } from 'web-vitals';

type Sample = Pick<Metric, 'name' | 'value' | 'rating'> & { path: string; device: string };

export function measureVitals() {
  if ((navigator as Navigator & { globalPrivacyControl?: boolean }).globalPrivacyControl) return;

  const path = location.pathname;
  const device = matchMedia('(pointer: coarse)').matches ? 'mobile' : 'desktop';
  // The latest value of each metric wins; flushed together on hide.
  const pending = new Map<string, Sample>();
  // One sample per metric per page view, as Chrome's field data counts them.
  const sent = new Set<string>();

  const record = ({ name, value, rating }: Metric) => {
    if (sent.has(name)) return;
    pending.set(name, { name, value: Math.round(value * 1000) / 1000, rating, path, device });
  };

  const flush = () => {
    if (document.visibilityState !== 'hidden' || pending.size === 0) return;
    const body = JSON.stringify([...pending.values()]);
    for (const name of pending.keys()) sent.add(name);
    pending.clear();
    // text/plain keeps it a simple request; sendBeacon survives the page closing.
    navigator.sendBeacon('/api/vitals', new Blob([body], { type: 'text/plain' }));
  };

  for (const on of [onLCP, onCLS, onINP, onFCP, onTTFB]) on(record);
  // web-vitals reports on visibilitychange too; flushing after it, in a
  // listener added later, sends this view's final values in one beacon.
  document.addEventListener('visibilitychange', () => queueMicrotask(flush));
  addEventListener('pagehide', flush);
}
