/**
 * home.js
 * Drives the homepage: animated stat counters and the "recent reports" feed.
 */

import { db, DEMO_MODE, collection, getDocs, localStore } from './firebase.js';
import { formatDate, escapeHTML, truncate, animateCounter } from './utils.js';
import { renderSkeletons, showToast } from './ui.js';
import { icon } from './icons.js';

const statsRow = document.getElementById('stats-row');
const recentList = document.getElementById('recent-reports-list');

/** Loads reports + stats and paints the homepage sections. */
async function init() {
  if (!recentList) return; // not on the homepage

  renderSkeletons(recentList, 3);

  try {
    const reports = DEMO_MODE ? localStore.all() : await fetchAllReports();
    renderStats(computeStats(reports));
    renderRecent(reports.slice(0, 10));
  } catch (err) {
    console.error('Failed to load homepage data:', err);
    showToast('Could not load recent reports right now.', 'error');
    recentList.innerHTML = `<div class="empty-state">
      ${icon('warning', 'icon-lg')}
      <span class="eyebrow">Unavailable</span>
      <h3>Recent reports couldn't be loaded</h3>
      <p>Please refresh the page to try again.</p>
    </div>`;
  }
}

/** @returns {Promise<Array>} every report document from Firestore. */
async function fetchAllReports() {
  const snap = await getDocs(collection(db, 'reports'));
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
}

/**
 * Computes homepage aggregate stats from a flat report array.
 * @param {Array} reports
 * @returns {{totalReports:number, driversReported:number, imagesUploaded:number}}
 */
function computeStats(reports) {
  const drivers = new Set(reports.map((r) => `${r.driverName}-${r.registrationNumber}`.toLowerCase()));
  const images = reports.reduce((sum, r) => sum + (r.imageURLs?.length || 0), 0);
  return { totalReports: reports.length, driversReported: drivers.size, imagesUploaded: images };
}

/**
 * Animates the three homepage stat counters up to their real values.
 * @param {Object} stats
 */
function renderStats(stats) {
  if (!statsRow) return;
  const numberEls = statsRow.querySelectorAll('[data-stat]');
  numberEls.forEach((el) => {
    const key = el.dataset.stat;
    animateCounter(el, stats[key] || 0);
  });
}

/**
 * Renders the ten most recent reports as compact list cards.
 * @param {Array} reports
 */
function renderRecent(reports) {
  if (reports.length === 0) {
    recentList.innerHTML = `<div class="empty-state">
      ${icon('shield', 'icon-lg')}
      <span class="eyebrow">No reports yet</span>
      <h3>Be the first to help keep riders safe</h3>
      <p>Submitted reports will appear here for others to search.</p>
    </div>`;
    return;
  }

  recentList.innerHTML = reports.map((r) => `
    <div class="card report-card">
      <div class="report-card-head">
        <div>
          <div class="driver-name">${escapeHTML(r.driverName)}</div>
          <div class="meta-row mt-8">
            <span>${escapeHTML(r.vehicleMake)} ${escapeHTML(r.vehicleModel)}</span>
            <span class="plate plate-sm">${escapeHTML(r.registrationNumber)}</span>
            <span class="tag">${escapeHTML(r.platform)}</span>
          </div>
        </div>
        <span class="report-count-badge low">${escapeHTML(r.incidentCategory)}</span>
      </div>
      <p>${truncate(escapeHTML(r.description), 120)}</p>
      <div class="report-card-footer">
        <span class="text-muted" style="font-size:13px;">${formatDate(r.createdAt)} · ${escapeHTML(r.location)}</span>
        <a class="btn btn-outline btn-sm" href="report-details.html?driver=${encodeURIComponent(r.driverName)}&reg=${encodeURIComponent(r.registrationNumber)}">View Details</a>
      </div>
    </div>`).join('');
}

init();
