/**
 * utils.js
 * General-purpose helper functions shared across the app.
 */

/**
 * Formats a Firestore Timestamp or JS Date into a readable date string.
 * @param {Date|Object} value - Date object or Firestore Timestamp.
 * @returns {string} Formatted date, e.g. "6 Jul 2026".
 */
export function formatDate(value) {
  const date = value?.toDate ? value.toDate() : new Date(value);
  if (isNaN(date.getTime())) return '—';
  return date.toLocaleDateString('en-ZA', { day: 'numeric', month: 'short', year: 'numeric' });
}

/**
 * Formats a Date/Timestamp into a relative "time ago" string.
 * @param {Date|Object} value
 * @returns {string}
 */
export function timeAgo(value) {
  const date = value?.toDate ? value.toDate() : new Date(value);
  const seconds = Math.floor((Date.now() - date.getTime()) / 1000);
  const steps = [
    ['year', 31536000], ['month', 2592000], ['day', 86400],
    ['hour', 3600], ['minute', 60],
  ];
  for (const [label, secs] of steps) {
    const amount = Math.floor(seconds / secs);
    if (amount >= 1) return `${amount} ${label}${amount > 1 ? 's' : ''} ago`;
  }
  return 'just now';
}

/**
 * Debounces a function call so it only fires after a pause in invocations.
 * @param {Function} fn
 * @param {number} delay - ms to wait.
 * @returns {Function}
 */
export function debounce(fn, delay = 300) {
  let timer;
  return (...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn(...args), delay);
  };
}

/**
 * Converts a string to uppercase and strips whitespace — used for
 * normalising vehicle registration numbers.
 * @param {string} value
 * @returns {string}
 */
export function normaliseRegistration(value) {
  return (value || '').toUpperCase().replace(/\s+/g, ' ').trim();
}

/**
 * Escapes HTML special characters to prevent markup injection when
 * rendering user-submitted text into the DOM.
 * @param {string} str
 * @returns {string}
 */
export function escapeHTML(str) {
  const div = document.createElement('div');
  div.textContent = str ?? '';
  return div.innerHTML;
}

/**
 * Truncates text to a maximum length, appending an ellipsis if cut.
 * @param {string} str
 * @param {number} max
 * @returns {string}
 */
export function truncate(str, max = 140) {
  if (!str) return '';
  return str.length > max ? str.slice(0, max).trim() + '…' : str;
}

/**
 * Generates a short pseudo-random id, used for local/demo-mode records.
 * @returns {string}
 */
export function generateId() {
  return Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
}

/**
 * Reads/writes an array of "recent search" strings to localStorage.
 */
export const recentSearches = {
  KEY: 'ridesafe_recent_searches',
  get() {
    try { return JSON.parse(localStorage.getItem(this.KEY)) || []; }
    catch { return []; }
  },
  add(term) {
    if (!term?.trim()) return;
    const list = this.get().filter((t) => t.toLowerCase() !== term.toLowerCase());
    list.unshift(term.trim());
    localStorage.setItem(this.KEY, JSON.stringify(list.slice(0, 8)));
  },
};

/**
 * Simple client-side rate limiter to discourage rapid duplicate submissions.
 * Stores the last submission timestamp in localStorage.
 * @param {number} windowMs - minimum ms required between submissions.
 * @returns {boolean} true if a new submission is currently allowed.
 */
export function canSubmitNow(windowMs = 60000) {
  const last = Number(localStorage.getItem('ridesafe_last_submit') || 0);
  return Date.now() - last > windowMs;
}

/** Records "now" as the last submission time. */
export function markSubmitted() {
  localStorage.setItem('ridesafe_last_submit', String(Date.now()));
}

/**
 * Animates a numeric counter from 0 to a target value.
 * @param {HTMLElement} el
 * @param {number} target
 * @param {number} duration - ms
 */
export function animateCounter(el, target, duration = 1200) {
  const start = performance.now();
  function step(now) {
    const progress = Math.min((now - start) / duration, 1);
    const eased = 1 - Math.pow(1 - progress, 3);
    el.textContent = Math.floor(eased * target).toLocaleString();
    if (progress < 1) requestAnimationFrame(step);
    else el.textContent = target.toLocaleString();
  }
  requestAnimationFrame(step);
}
