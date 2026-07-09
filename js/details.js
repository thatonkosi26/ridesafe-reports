/**
 * details.js
 * Drives the Report Details page: loads every report for a given
 * driver + registration number and renders the incident timeline,
 * vehicle summary, and evidence image gallery.
 */

import { db, DEMO_MODE, collection, getDocs, localStore } from './firebase.js';
import { formatDate, escapeHTML } from './utils.js';
import { openLightbox, copyToClipboard, showToast } from './ui.js';
import { icon } from './icons.js';

const summaryEl = document.getElementById('driver-summary');
const timelineEl = document.getElementById('timeline-list');
const galleryEl = document.getElementById('image-gallery');

/** Reads the driver + registration identifiers from the URL query string. */
function getParams() {
  const params = new URLSearchParams(window.location.search);
  return {
    driver: params.get('driver') || '',
    reg: params.get('reg') || '',
  };
}

/** Loads and renders the full report history for the requested driver. */
async function init() {
  if (!timelineEl) return; // not on this page

  const { driver, reg } = getParams();
  if (!driver || !reg) {
    renderNotFound();
    return;
  }

  timelineEl.innerHTML = `<div class="card skeleton skeleton-card"></div>`;

  try {
    const allReports = DEMO_MODE ? localStore.all() : await fetchAllReports();
    const matches = allReports.filter((r) =>
      r.driverName.toLowerCase() === driver.toLowerCase() &&
      r.registrationNumber.toUpperCase() === reg.toUpperCase()
    ).sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

    if (matches.length === 0) {
      renderNotFound();
      return;
    }

    renderSummary(matches);
    renderTimeline(matches);
    renderGallery(matches);
  } catch (err) {
    console.error('Failed to load report details:', err);
    showToast('Could not load this driver\'s report history.', 'error');
    renderNotFound();
  }
}

/** @returns {Promise<Array>} every report document from Firestore. */
async function fetchAllReports() {
  const snap = await getDocs(collection(db, 'reports'));
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
}

/** Renders a "no matching driver" empty state. */
function renderNotFound() {
  summaryEl.innerHTML = '';
  timelineEl.innerHTML = `<div class="empty-state">
    ${icon('car', 'icon-lg')}
    <span class="eyebrow">Not found</span>
    <h3>No reports match this driver</h3>
    <p>The link may be out of date, or this driver has no reports on file yet.</p>
    <a class="btn btn-primary mt-24" href="search.html">Back to Search</a>
  </div>`;
  galleryEl.innerHTML = '';
}

/**
 * Renders the driver/vehicle summary card at the top of the page.
 * @param {Array} reports - all reports for this driver, newest first.
 */
function renderSummary(reports) {
  const latest = reports[0];
  document.title = `${latest.driverName} — RideSafe Reports`;

  summaryEl.innerHTML = `
    <div class="report-card-head">
      <div>
        <span class="eyebrow">Driver profile</span>
        <h1 class="mt-8">${escapeHTML(latest.driverName)}</h1>
        <div class="meta-row mt-16">
          <span class="tag">${escapeHTML(latest.platform)}</span>
          <span>${escapeHTML(latest.vehicleColor)} ${escapeHTML(latest.vehicleMake)} ${escapeHTML(latest.vehicleModel)}</span>
          <span class="plate">${escapeHTML(latest.registrationNumber)}</span>
          <button class="copy-btn" data-copy-reg="${escapeHTML(latest.registrationNumber)}" title="Copy registration">${icon('copy', 'icon icon-sm')}</button>
        </div>
      </div>
      <span class="report-count-badge">${reports.length} report${reports.length > 1 ? 's' : ''}</span>
    </div>
    <div class="unverified-banner mt-24">
      ${icon('warning', 'icon icon-sm')}
      <span><strong>All reports on this page were submitted by users and have not been independently verified.</strong> Use this information as one input among others, not as proof of wrongdoing.</span>
    </div>
  `;

  summaryEl.querySelector('[data-copy-reg]')?.addEventListener('click', (e) => {
    copyToClipboard(e.currentTarget.dataset.copyReg, 'Registration number');
  });
}

/**
 * Renders the chronological incident timeline.
 * @param {Array} reports
 */
function renderTimeline(reports) {
  timelineEl.innerHTML = reports.map((r) => `
    <div class="timeline-item">
      <div class="timeline-dot"></div>
      <div class="timeline-body">
        <div class="timeline-head">
          <div>
            <span class="tag">${escapeHTML(r.incidentCategory)}</span>
            <span class="text-muted mt-8" style="font-size:13px; display:block;">${formatDate(r.createdAt)} · ${escapeHTML(r.location)}</span>
          </div>
        </div>
        <p class="mt-16">${escapeHTML(r.description)}</p>
        ${r.imageURLs?.length ? `
          <div class="timeline-images">
            ${r.imageURLs.map((url) => `<img src="${url}" alt="Evidence photo" data-lightbox-src="${url}" />`).join('')}
          </div>` : ''}
      </div>
    </div>`).join('');

  timelineEl.querySelectorAll('[data-lightbox-src]').forEach((img) => {
    img.addEventListener('click', () => openLightbox(img.dataset.lightboxSrc));
  });
}

/**
 * Renders a flat gallery of every evidence image across all reports.
 * @param {Array} reports
 */
function renderGallery(reports) {
  const allImages = reports.flatMap((r) => r.imageURLs || []);
  if (allImages.length === 0) {
    galleryEl.innerHTML = '';
    return;
  }
  galleryEl.innerHTML = `
    <span class="eyebrow">Evidence gallery</span>
    <div class="timeline-images mt-16">
      ${allImages.map((url) => `<img src="${url}" alt="Evidence photo" data-lightbox-src="${url}" />`).join('')}
    </div>`;
  galleryEl.querySelectorAll('[data-lightbox-src]').forEach((img) => {
    img.addEventListener('click', () => openLightbox(img.dataset.lightboxSrc));
  });
}

init();
