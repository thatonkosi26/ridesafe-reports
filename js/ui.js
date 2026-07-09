/**
 * ui.js
 * Reusable UI behaviours: toasts, theme toggling, mobile nav, lightbox.
 */

import { icon } from './icons.js';

const TOAST_ICON = { success: 'check', error: 'warning', info: 'shield' };

/**
 * Displays a toast notification in the bottom-right toast stack.
 * @param {string} message
 * @param {'info'|'success'|'error'} type
 */
export function showToast(message, type = 'info') {
  let container = document.getElementById('toast-container');
  if (!container) {
    container = document.createElement('div');
    container.id = 'toast-container';
    document.body.appendChild(container);
  }
  const toast = document.createElement('div');
  toast.className = `toast ${type}`;
  toast.innerHTML = `${icon(TOAST_ICON[type] || 'shield', 'icon icon-sm')}<span>${message}</span>`;
  container.appendChild(toast);
  setTimeout(() => {
    toast.style.opacity = '0';
    toast.style.transition = 'opacity 200ms ease';
    setTimeout(() => toast.remove(), 220);
  }, 3200);
}

/**
 * Initialises the light/dark theme toggle button and restores
 * the user's saved preference from localStorage. The sun/moon icon
 * pair inside the button is cross-faded purely with CSS based on the
 * `data-theme` attribute, so no icon-swapping logic lives here.
 */
export function initThemeToggle() {
  const toggle = document.querySelector('[data-theme-toggle]');
  const saved = localStorage.getItem('ridesafe_theme');
  if (saved === 'dark') document.documentElement.setAttribute('data-theme', 'dark');

  toggle?.addEventListener('click', () => {
    const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
    if (isDark) {
      document.documentElement.removeAttribute('data-theme');
      localStorage.setItem('ridesafe_theme', 'light');
    } else {
      document.documentElement.setAttribute('data-theme', 'dark');
      localStorage.setItem('ridesafe_theme', 'dark');
    }
  });
}

/**
 * Initialises the mobile navigation burger menu, toggling both the
 * open panel and the menu/close icon state.
 */
export function initMobileNav() {
  const burger = document.querySelector('[data-nav-burger]');
  const links = document.querySelector('.nav-links');
  burger?.addEventListener('click', () => {
    const isOpen = links?.classList.toggle('mobile-open');
    burger.classList.toggle('is-open', !!isOpen);
    burger.setAttribute('aria-expanded', String(!!isOpen));
  });
}

/**
 * Opens a full-screen lightbox for a clicked image.
 * @param {string} src
 */
export function openLightbox(src) {
  const existing = document.querySelector('.lightbox');
  if (existing) existing.remove();

  const overlay = document.createElement('div');
  overlay.className = 'lightbox';
  overlay.innerHTML = `
    <button class="lightbox-close" aria-label="Close image">${icon('close', 'icon')}</button>
    <img src="${src}" alt="Report evidence" />
  `;
  overlay.addEventListener('click', (e) => {
    if (e.target === overlay || e.target.closest('.lightbox-close')) {
      overlay.remove();
    }
  });
  document.body.appendChild(overlay);
}

/**
 * Copies text to the clipboard and shows a confirmation toast.
 * @param {string} text
 * @param {string} label - Human-readable label for the toast message.
 */
export async function copyToClipboard(text, label = 'Text') {
  try {
    await navigator.clipboard.writeText(text);
    showToast(`${label} copied to clipboard`, 'success');
  } catch {
    showToast('Could not copy to clipboard', 'error');
  }
}

/**
 * Renders a set of skeleton placeholder cards while data loads.
 * @param {HTMLElement} container
 * @param {number} count
 */
export function renderSkeletons(container, count = 6) {
  container.innerHTML = Array.from({ length: count })
    .map(() => `<div class="card skeleton skeleton-card"></div>`)
    .join('');
}

/**
 * Sets the active nav-link based on the current page filename.
 */
export function highlightActiveNavLink() {
  const current = location.pathname.split('/').pop() || 'index.html';
  document.querySelectorAll('.nav-links a').forEach((a) => {
    if (a.getAttribute('href') === current) a.classList.add('active');
  });
}
