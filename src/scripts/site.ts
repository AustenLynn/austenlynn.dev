// Page behaviour for the whole site. Everything here is an enhancement:
// with scripting off, all content is still visible and every link works.

import { measureVitals } from './vitals';

const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

/** Header gets a backdrop once the page is scrolled. */
function header() {
  const el = document.querySelector<HTMLElement>('[data-header]');
  if (!el) return;
  const sentinel = document.createElement('div');
  sentinel.setAttribute('aria-hidden', 'true');
  sentinel.style.cssText = 'position:absolute;top:0;left:0;width:1px;height:24px;';
  document.body.prepend(sentinel);
  new IntersectionObserver(([entry]) => {
    el.toggleAttribute('data-stuck', !entry.isIntersecting);
  }).observe(sentinel);
}

/** Fade content up once, the first time it enters the viewport. */
function reveals() {
  const items = document.querySelectorAll<HTMLElement>('[data-reveal]');
  if (!items.length) return;
  const io = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        entry.target.classList.add('is-in');
        io.unobserve(entry.target);
      }
    },
    { rootMargin: '0px 0px -8% 0px', threshold: 0.08 },
  );
  items.forEach((el) => io.observe(el));
}

/** Looping diagram animations only run while they are on screen. */
function liveRegions() {
  const items = document.querySelectorAll<HTMLElement>('[data-live]');
  if (!items.length) return;
  const io = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        entry.target.toggleAttribute('data-running', entry.isIntersecting);
      }
    },
    { rootMargin: '10% 0px' },
  );
  items.forEach((el) => io.observe(el));
}

/**
 * The process story: text steps scroll past a pinned stage, and the stage
 * shows the panel for whichever step is nearest the middle of the screen.
 */
function story() {
  const root = document.querySelector<HTMLElement>('[data-story]');
  if (!root) return;
  const steps = [...root.querySelectorAll<HTMLElement>('[data-story-step]')];
  const set = (index: string, force = false) => {
    if (!force && root.dataset.active === index) return;
    root.dataset.active = index;
    steps.forEach((s) => s.toggleAttribute('data-current', s.dataset.storyStep === index));
  };
  const io = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (entry.isIntersecting) set((entry.target as HTMLElement).dataset.storyStep!);
      }
    },
    // A thin band across the middle of the viewport.
    { rootMargin: '-45% 0px -45% 0px' },
  );
  steps.forEach((s) => io.observe(s));
  set(steps[0]?.dataset.storyStep ?? '1', true);
}

/** Contact form: send as JSON, show the result in place. */
function contactForm() {
  const form = document.querySelector<HTMLFormElement>('[data-contact-form]');
  if (!form) return;
  const status = form.querySelector<HTMLElement>('[data-form-status]')!;
  const button = form.querySelector<HTMLButtonElement>('button[type="submit"]')!;
  const endpoint = form.dataset.endpoint ?? '';
  const startedAt = Date.now();

  const say = (kind: 'ok' | 'error' | 'busy', message: string) => {
    status.dataset.kind = kind;
    status.textContent = message;
  };

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (button.disabled) return;
    if (!form.reportValidity()) return;

    if (!endpoint) {
      say('error', 'The form is not connected yet. Please reach me through GitHub for now.');
      return;
    }

    const data = Object.fromEntries(new FormData(form)) as Record<string, string>;
    button.disabled = true;
    say('busy', 'Sending…');

    try {
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ ...data, elapsedMs: Date.now() - startedAt }),
      });
      if (response.ok) {
        form.reset();
        form.setAttribute('data-sent', '');
        say('ok', 'Thanks. Your message is on its way, and I reply within two working days.');
        status.focus();
        return;
      }
      const body = (await response.json().catch(() => null)) as { error?: string } | null;
      say(
        'error',
        body?.error ??
          'Something went wrong on my side. Please try again in a moment, or reach me through GitHub.',
      );
    } catch {
      say('error', 'Could not reach the server. Check your connection and try again.');
    } finally {
      button.disabled = false;
    }
  });
}

/** Work cards: a soft light follows the mouse. Skipped for touch. */
function spotlight() {
  if (!window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;
  for (const el of document.querySelectorAll<HTMLElement>('[data-spot]')) {
    let frame = 0;
    el.addEventListener('pointermove', (event) => {
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        const box = el.getBoundingClientRect();
        el.style.setProperty('--mx', `${event.clientX - box.left}px`);
        el.style.setProperty('--my', `${event.clientY - box.top}px`);
      });
    });
  }
}

header();
reveals();
spotlight();
liveRegions();
story();
contactForm();
measureVitals();

// Mark the document so CSS can pause decorative loops for reduced motion
// changes made while the page is open.
const syncMotion = () =>
  document.documentElement.toggleAttribute('data-calm', reduceMotion.matches);
syncMotion();
reduceMotion.addEventListener('change', syncMotion);
