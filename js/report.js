/**
 * report.js
 * Drives the Submit Report page: field validation, image upload/preview,
 * and saving the report to Firestore + Storage (or local demo store).
 */

import {
  db, storage, DEMO_MODE, collection, addDoc, serverTimestamp,
  ref, uploadBytes, getDownloadURL, doc, updateDoc, increment, localStore,
} from './firebase.js';
import { ensureSignedIn } from './auth.js';
import { validateReportForm, DESCRIPTION_MAX } from './validation.js';
import { showToast } from './ui.js';
import { normaliseRegistration, canSubmitNow, markSubmitted, generateId } from './utils.js';

const form = document.getElementById('report-form');
const uploadZone = document.getElementById('upload-zone');
const fileInput = document.getElementById('image-input');
const previewGrid = document.getElementById('preview-grid');
const descriptionField = document.getElementById('description');
const charCounter = document.getElementById('char-counter');
const regField = document.getElementById('registrationNumber');
const submitBtn = document.getElementById('submit-btn');

let selectedFiles = [];

/** Initialises all Submit Report page behaviours. */
function init() {
  if (!form) return; // not on this page

  ensureSignedIn();

  // Live character counter for the description textarea.
  descriptionField?.addEventListener('input', () => {
    const len = descriptionField.value.length;
    charCounter.textContent = `${len} / ${DESCRIPTION_MAX}`;
    charCounter.classList.toggle('warn', len > DESCRIPTION_MAX);
  });

  // Force registration numbers to uppercase as the user types.
  regField?.addEventListener('input', () => {
    const cursor = regField.selectionStart;
    regField.value = normaliseRegistration(regField.value);
    regField.setSelectionRange(cursor, cursor);
  });

  uploadZone?.addEventListener('click', () => fileInput.click());
  uploadZone?.addEventListener('dragover', (e) => { e.preventDefault(); uploadZone.classList.add('dragover'); });
  uploadZone?.addEventListener('dragleave', () => uploadZone.classList.remove('dragover'));
  uploadZone?.addEventListener('drop', (e) => {
    e.preventDefault();
    uploadZone.classList.remove('dragover');
    handleFiles(e.dataTransfer.files);
  });
  fileInput?.addEventListener('change', () => handleFiles(fileInput.files));

  form.addEventListener('submit', handleSubmit);
}

/**
 * Adds newly selected files to the pending upload list and renders previews.
 * @param {FileList} fileList
 */
function handleFiles(fileList) {
  const incoming = Array.from(fileList);
  selectedFiles = [...selectedFiles, ...incoming].slice(0, 5);
  renderPreviews();
}

/** Renders thumbnail previews for all currently selected images. */
function renderPreviews() {
  previewGrid.innerHTML = '';
  selectedFiles.forEach((file, index) => {
    const url = URL.createObjectURL(file);
    const thumb = document.createElement('div');
    thumb.className = 'preview-thumb';
    thumb.innerHTML = `<img src="${url}" alt="Evidence preview ${index + 1}" />
      <button type="button" class="remove-thumb" data-index="${index}" aria-label="Remove image">&times;</button>`;
    previewGrid.appendChild(thumb);
  });
  previewGrid.querySelectorAll('.remove-thumb').forEach((btn) => {
    btn.addEventListener('click', () => {
      selectedFiles.splice(Number(btn.dataset.index), 1);
      renderPreviews();
    });
  });
}

/** Clears a field-level error message and highlight. */
function clearFieldError(name) {
  const field = form.querySelector(`[data-field="${name}"]`);
  field?.classList.remove('error');
}

/** Applies a field-level error message and highlight. */
function setFieldError(name, message) {
  const field = form.querySelector(`[data-field="${name}"]`);
  if (!field) return;
  field.classList.add('error');
  const msgEl = field.querySelector('.field-error-msg');
  if (msgEl) msgEl.textContent = message;
}

/**
 * Collects current form values into a plain data object.
 * @returns {Object}
 */
function collectFormData() {
  const fd = new FormData(form);
  return Object.fromEntries(fd.entries());
}

/**
 * Handles the report form submission end-to-end: validates, uploads
 * images to Storage, then writes the report document to Firestore
 * (or the local demo store when no Firebase project is configured).
 * @param {SubmitEvent} e
 */
async function handleSubmit(e) {
  e.preventDefault();

  form.querySelectorAll('[data-field]').forEach((f) => f.classList.remove('error'));

  const data = collectFormData();
  const consentChecked = form.querySelector('#consent').checked;
  const errors = validateReportForm(data, selectedFiles, consentChecked);

  if (Object.keys(errors).length > 0) {
    Object.entries(errors).forEach(([field, msg]) => setFieldError(field, msg));
    showToast('Please fix the highlighted fields before submitting.', 'error');
    return;
  }

  if (!canSubmitNow()) {
    showToast('Please wait a moment before submitting another report.', 'error');
    return;
  }

  submitBtn.disabled = true;
  submitBtn.innerHTML = '<span class="spinner"></span> Submitting…';

  try {
    const user = await ensureSignedIn();
    const imageURLs = await uploadImages(selectedFiles, user?.uid || 'anonymous');

    const reportPayload = {
      driverName: data.driverName.trim(),
      platform: data.platform,
      vehicleMake: data.vehicleMake.trim(),
      vehicleModel: data.vehicleModel.trim(),
      vehicleColor: data.vehicleColor.trim(),
      registrationNumber: normaliseRegistration(data.registrationNumber),
      incidentCategory: data.incidentCategory,
      description: data.description.trim(),
      location: data.location.trim(),
      date: data.date,
      time: data.time,
      imageURLs,
      status: 'Pending',
      reporterUID: user?.uid || 'anonymous',
    };

    if (DEMO_MODE) {
      localStore.add({ id: generateId(), ...reportPayload, createdAt: new Date().toISOString() });
    } else {
      await addDoc(collection(db, 'reports'), { ...reportPayload, createdAt: serverTimestamp() });
      await updateDoc(doc(db, 'users', user.uid), { reportCount: increment(1) });
    }

    markSubmitted();
    showToast('Report submitted. Thank you for helping keep others safe.', 'success');
    form.reset();
    selectedFiles = [];
    renderPreviews();
    charCounter.textContent = `0 / ${DESCRIPTION_MAX}`;
    setTimeout(() => { window.location.href = 'index.html'; }, 1400);
  } catch (err) {
    console.error('Failed to submit report:', err);
    showToast('Something went wrong submitting your report. Please try again.', 'error');
  } finally {
    submitBtn.disabled = false;
    submitBtn.textContent = 'Submit Report';
  }
}

/**
 * Uploads evidence images to Firebase Storage and returns their download URLs.
 * In demo mode, returns local object URLs instead (not persisted server-side).
 * @param {File[]} files
 * @param {string} uid
 * @returns {Promise<string[]>}
 */
async function uploadImages(files, uid) {
  if (files.length === 0) return [];
  if (DEMO_MODE) return files.map((f) => URL.createObjectURL(f));

  const urls = [];
  for (const file of files) {
    const path = `reports/${uid}/${Date.now()}-${file.name}`;
    const storageRef = ref(storage, path);
    await uploadBytes(storageRef, file);
    urls.push(await getDownloadURL(storageRef));
  }
  return urls;
}

init();
