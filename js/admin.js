/**
 * admin.js
 * Drives the optional Admin Panel: a lightweight password gate followed
 * by moderation tools (view reports, flag duplicates, delete spam, and
 * change a report's status).
 *
 * NOTE: This client-side password gate is a convenience layer for small
 * teams on the free Spark plan, not real access control — anyone with
 * the password (or who inspects the bundle) can technically call the
 * same Firestore writes. For production, restrict admin writes with
 * Firebase custom claims + Firestore security rules instead.
 */

import { db, DEMO_MODE, collection, getDocs, doc, updateDoc, localStore } from './firebase.js';
import { formatDate, escapeHTML, truncate } from './utils.js';
import { showToast, renderSkeletons } from './ui.js';
import { icon } from './icons.js';

const ADMIN_SESSION_KEY = 'ridesafe_admin_session';
const gate = document.getElementById('admin-gate');
const panel = document.getElementById('admin-panel');
const gateForm = document.getElementById('admin-gate-form');
const listEl = document.getElementById('admin-report-list');
const filterStatus = document.getElementById('admin-filter-status');

let reports = [];

/** Initialises the admin page: gate first, panel once unlocked. */
function init() {
  if (!gate) return; // not on this page

  if (sessionStorage.getItem(ADMIN_SESSION_KEY) === 'true') {
    unlockPanel();
  }

  gateForm?.addEventListener('submit', (e) => {
    e.preventDefault();
    const input = document.getElementById('admin-password').value;
    // Demo-only check. Replace with a real auth flow before going live.
    if (input === 'ridesafe-admin') {
      sessionStorage.setItem(ADMIN_SESSION_KEY, 'true');
      unlockPanel();
    } else {
      showToast('Incorrect password.', 'error');
    }
  });

  filterStatus?.addEventListener('change', renderList);
}

/** Reveals the moderation panel and loads report data. */
async function unlockPanel() {
  gate.classList.add('hidden');
  panel.classList.remove('hidden');
  renderSkeletons(listEl, 3);

  try {
    reports = DEMO_MODE ? localStore.all() : await fetchAllReports();
    renderList();
  } catch (err) {
    console.error('Failed to load reports for admin:', err);
    showToast('Could not load reports.', 'error');
  }
}

/** @returns {Promise<Array>} every report document from Firestore. */
async function fetchAllReports() {
  const snap = await getDocs(collection(db, 'reports'));
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
}

/** Flags reports sharing the same driver + registration as likely duplicates. */
function flagDuplicates(list) {
  const counts = new Map();
  list.forEach((r) => {
    const key = `${r.driverName.toLowerCase()}__${r.registrationNumber.toUpperCase()}__${r.date}__${r.incidentCategory}`;
    counts.set(key, (counts.get(key) || 0) + 1);
  });
  return list.map((r) => {
    const key = `${r.driverName.toLowerCase()}__${r.registrationNumber.toUpperCase()}__${r.date}__${r.incidentCategory}`;
    return { ...r, likelyDuplicate: counts.get(key) > 1 };
  });
}

/** Renders the filtered, moderation-ready report list. */
function renderList() {
  const status = filterStatus?.value;
  const flagged = flagDuplicates(reports);
  const filtered = status ? flagged.filter((r) => r.status === status) : flagged;

  if (filtered.length === 0) {
    listEl.innerHTML = `<div class="empty-state">
      ${icon('shield', 'icon-lg')}
      <span class="eyebrow">Nothing here</span>
      <h3>No reports match this filter</h3>
    </div>`;
    return;
  }

  listEl.innerHTML = filtered.map((r) => `
    <div class="card report-card" data-id="${r.id}">
      <div class="report-card-head">
        <div>
          <div class="driver-name">${escapeHTML(r.driverName)} ${r.likelyDuplicate ? '<span class="tag" style="color:var(--color-danger);">Possible duplicate</span>' : ''}</div>
          <div class="meta-row mt-8">
            <span class="plate plate-sm">${escapeHTML(r.registrationNumber)}</span>
            <span class="tag">${escapeHTML(r.platform)}</span>
            <span>${formatDate(r.createdAt)}</span>
          </div>
        </div>
        <select class="admin-status-select" data-id="${r.id}">
          <option value="Pending" ${r.status === 'Pending' ? 'selected' : ''}>Pending</option>
          <option value="Reviewed" ${r.status === 'Reviewed' ? 'selected' : ''}>Reviewed</option>
          <option value="Removed" ${r.status === 'Removed' ? 'selected' : ''}>Removed</option>
        </select>
      </div>
      <p>${truncate(escapeHTML(r.description), 160)}</p>
      <div class="report-card-footer">
        <span class="text-muted" style="font-size:13px;">${escapeHTML(r.incidentCategory)} · ${escapeHTML(r.location)}</span>
        <button class="btn btn-danger btn-sm" data-delete="${r.id}">Delete as spam</button>
      </div>
    </div>`).join('');

  wireRowEvents();
}

/** Wires the per-row status-change and delete-as-spam controls. */
function wireRowEvents() {
  listEl.querySelectorAll('.admin-status-select').forEach((select) => {
    select.addEventListener('change', async () => {
      const id = select.dataset.id;
      const newStatus = select.value;
      try {
        if (DEMO_MODE) {
          const idx = reports.findIndex((r) => r.id === id);
          if (idx > -1) reports[idx].status = newStatus;
        } else {
          await updateDoc(doc(db, 'reports', id), { status: newStatus });
        }
        showToast(`Report marked as ${newStatus}.`, 'success');
      } catch (err) {
        console.error('Failed to update status:', err);
        showToast('Could not update report status.', 'error');
      }
    });
  });

  listEl.querySelectorAll('[data-delete]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (!confirm('Delete this report permanently? This cannot be undone.')) return;
      const id = btn.dataset.delete;
      reports = reports.filter((r) => r.id !== id);
      if (DEMO_MODE) {
        // Demo mode: reflect the deletion in localStorage directly.
        const remaining = localStore.all().filter((r) => r.id !== id);
        localStorage.setItem('ridesafe_demo_reports', JSON.stringify(remaining));
      }
      showToast('Report deleted.', 'success');
      renderList();
    });
  });
}

init();
