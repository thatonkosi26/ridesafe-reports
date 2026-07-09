/**
 * search.js
 * Drives the Search page: live search, filters, sorting, pagination,
 * search suggestions and recent-search chips.
 */

import { db, DEMO_MODE, collection, getDocs, localStore } from './firebase.js';
import { debounce, formatDate, escapeHTML, truncate, recentSearches } from './utils.js';
import { showToast, renderSkeletons } from './ui.js';
import { icon } from './icons.js';

const searchInput = document.getElementById('search-input');
const suggestionsBox = document.getElementById('suggestions-list');
const platformFilter = document.getElementById('filter-platform');
const categoryFilter = document.getElementById('filter-category');
const sortSelect = document.getElementById('sort-select');
const resultsList = document.getElementById('results-list');
const resultsCount = document.getElementById('results-count');
const pagination = document.getElementById('pagination');
const recentChipRow = document.getElementById('recent-chips');

const PAGE_SIZE = 6;
let allReports = [];
let currentPage = 1;

/** Loads all reports once (Firestore or local demo store), then renders. */
async function init() {
  if (!resultsList) return;
  renderSkeletons(resultsList, 4);

  try {
    allReports = DEMO_MODE ? localStore.all() : await fetchAllReports();
  } catch (err) {
    console.error('Failed to load reports:', err);
    showToast('Could not load reports right now.', 'error');
    allReports = [];
  }

  renderRecentChips();
  applyFiltersAndRender();

  searchInput?.addEventListener('input', debounce(() => {
    renderSuggestions();
    currentPage = 1;
    applyFiltersAndRender();
  }, 250));
  searchInput?.addEventListener('focus', renderSuggestions);
  document.addEventListener('click', (e) => {
    if (!e.target.closest('.suggestions-box')) suggestionsBox.innerHTML = '';
  });

  [platformFilter, categoryFilter, sortSelect].forEach((el) => {
    el?.addEventListener('change', () => { currentPage = 1; applyFiltersAndRender(); });
  });
}

/** @returns {Promise<Array>} all report documents from Firestore. */
async function fetchAllReports() {
  const snap = await getDocs(collection(db, 'reports'));
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
}

/**
 * Groups flat report documents by driver + registration so the results
 * list can show one card per driver with an aggregate report count.
 * @param {Array} reports
 * @returns {Array} grouped driver summaries.
 */
function groupByDriver(reports) {
  const map = new Map();
  reports.forEach((r) => {
    const key = `${r.driverName.toLowerCase()}__${r.registrationNumber.toUpperCase()}`;
    if (!map.has(key)) {
      map.set(key, {
        driverName: r.driverName, registrationNumber: r.registrationNumber,
        platform: r.platform, vehicleMake: r.vehicleMake, vehicleModel: r.vehicleModel,
        reports: [],
      });
    }
    map.get(key).reports.push(r);
  });
  return Array.from(map.values()).map((g) => ({
    ...g,
    reportCount: g.reports.length,
    latest: g.reports.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))[0],
  }));
}

/** Applies the current search term + filters + sort, then re-renders results. */
function applyFiltersAndRender() {
  const term = (searchInput?.value || '').trim().toLowerCase();
  const platform = platformFilter?.value;
  const category = categoryFilter?.value;
  const sort = sortSelect?.value || 'newest';

  let filtered = allReports.filter((r) => {
    const matchesTerm = !term || [r.driverName, r.registrationNumber, r.vehicleMake, r.vehicleModel]
      .some((v) => (v || '').toLowerCase().includes(term));
    const matchesPlatform = !platform || r.platform === platform;
    const matchesCategory = !category || r.incidentCategory === category;
    return matchesTerm && matchesPlatform && matchesCategory;
  });

  let grouped = groupByDriver(filtered);

  grouped.sort((a, b) => {
    if (sort === 'oldest') return new Date(a.latest.createdAt) - new Date(b.latest.createdAt);
    if (sort === 'most') return b.reportCount - a.reportCount;
    return new Date(b.latest.createdAt) - new Date(a.latest.createdAt); // newest
  });

  renderResults(grouped);
}

/**
 * Renders the paginated result cards into the results list.
 * @param {Array} grouped
 */
function renderResults(grouped) {
  resultsCount.textContent = `${grouped.length} driver${grouped.length === 1 ? '' : 's'} found`;

  if (grouped.length === 0) {
    resultsList.innerHTML = `<div class="empty-state">
      ${icon('search', 'icon-lg')}
      <span class="eyebrow">No results</span>
      <h3>No matching reports found</h3>
      <p>Try a different name, registration number, or clear your filters.</p>
    </div>`;
    pagination.innerHTML = '';
    return;
  }

  const totalPages = Math.max(1, Math.ceil(grouped.length / PAGE_SIZE));
  currentPage = Math.min(currentPage, totalPages);
  const pageItems = grouped.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  resultsList.innerHTML = pageItems.map(cardTemplate).join('');
  renderPagination(totalPages);
}

/**
 * Builds the HTML for one driver result card.
 * @param {Object} g - grouped driver summary.
 * @returns {string}
 */
function cardTemplate(g) {
  const badgeClass = g.reportCount >= 3 ? '' : 'low';
  return `
    <div class="card report-card">
      <div class="report-card-head">
        <div>
          <div class="driver-name">${escapeHTML(g.driverName)}</div>
          <div class="meta-row mt-8">
            <span>${escapeHTML(g.vehicleMake)} ${escapeHTML(g.vehicleModel)}</span>
            <span class="plate plate-sm">${escapeHTML(g.registrationNumber)}</span>
            <button class="copy-btn" data-copy="${escapeHTML(g.registrationNumber)}" title="Copy registration">${icon('copy', 'icon icon-sm')}</button>
            <span class="tag">${escapeHTML(g.platform)}</span>
          </div>
        </div>
        <span class="report-count-badge ${badgeClass}">${g.reportCount} report${g.reportCount > 1 ? 's' : ''}</span>
      </div>
      <p>${truncate(escapeHTML(g.latest.description), 130)}</p>
      <div class="report-card-footer">
        <span class="text-muted" style="font-size:13px;">Latest: ${escapeHTML(g.latest.incidentCategory)} · ${formatDate(g.latest.createdAt)}</span>
        <a class="btn btn-outline btn-sm" href="report-details.html?driver=${encodeURIComponent(g.driverName)}&reg=${encodeURIComponent(g.registrationNumber)}">View Details</a>
      </div>
    </div>`;
}

/** Renders page-number buttons and wires their click handlers. */
function renderPagination(totalPages) {
  if (totalPages <= 1) { pagination.innerHTML = ''; return; }
  pagination.innerHTML = Array.from({ length: totalPages }, (_, i) => i + 1)
    .map((n) => `<button class="${n === currentPage ? 'active' : ''}" data-page="${n}">${n}</button>`)
    .join('');
  pagination.querySelectorAll('button').forEach((btn) => {
    btn.addEventListener('click', () => {
      currentPage = Number(btn.dataset.page);
      applyFiltersAndRender();
      window.scrollTo({ top: resultsList.offsetTop - 100, behavior: 'smooth' });
    });
  });
}

/** Renders live search suggestions under the search bar. */
function renderSuggestions() {
  const term = (searchInput.value || '').trim().toLowerCase();
  if (!term) { suggestionsBox.innerHTML = ''; return; }
  const names = new Set();
  allReports.forEach((r) => {
    if (r.driverName.toLowerCase().includes(term)) names.add(r.driverName);
    if (r.registrationNumber.toLowerCase().includes(term)) names.add(r.registrationNumber);
  });
  const matches = Array.from(names).slice(0, 5);
  suggestionsBox.innerHTML = matches.length
    ? matches.map((m) => `<button type="button">${escapeHTML(m)}</button>`).join('')
    : '';
  suggestionsBox.querySelectorAll('button').forEach((btn) => {
    btn.addEventListener('click', () => {
      searchInput.value = btn.textContent;
      suggestionsBox.innerHTML = '';
      recentSearches.add(btn.textContent);
      renderRecentChips();
      currentPage = 1;
      applyFiltersAndRender();
    });
  });
}

/** Renders the "recent searches" chip row. */
function renderRecentChips() {
  const recents = recentSearches.get();
  if (!recentChipRow) return;
  recentChipRow.innerHTML = recents
    .map((term) => `<button class="recent-chip">${escapeHTML(term)}</button>`)
    .join('');
  recentChipRow.querySelectorAll('.recent-chip').forEach((chip) => {
    chip.addEventListener('click', () => {
      searchInput.value = chip.textContent;
      currentPage = 1;
      applyFiltersAndRender();
    });
  });
}

// Delegate copy-button clicks (dynamically rendered content).
document.addEventListener('click', async (e) => {
  const btn = e.target.closest('.copy-btn');
  if (!btn) return;
  const { copyToClipboard } = await import('./ui.js');
  copyToClipboard(btn.dataset.copy, 'Registration number');
});

// Persist the submitted search term as a "recent search" on explicit search.
document.getElementById('search-form')?.addEventListener('submit', (e) => {
  e.preventDefault();
  if (searchInput.value.trim()) {
    recentSearches.add(searchInput.value.trim());
    renderRecentChips();
  }
  currentPage = 1;
  applyFiltersAndRender();
  suggestionsBox.innerHTML = '';
});

init();
