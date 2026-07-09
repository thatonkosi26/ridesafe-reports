/**
 * validation.js
 * Form validation helpers for the Submit Report page.
 */

export const DESCRIPTION_MIN = 100;
export const DESCRIPTION_MAX = 5000;
export const MAX_IMAGES = 5;
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024; // 5MB per image
const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/jpg', 'image/png'];

/**
 * Validates that a required text field is non-empty.
 * @param {string} value
 * @returns {string|null} error message, or null if valid.
 */
export function required(value) {
  if (!value || !value.trim()) return 'This field is required.';
  return null;
}

/**
 * Validates the incident description length.
 * @param {string} value
 * @returns {string|null}
 */
export function validateDescription(value) {
  const len = (value || '').trim().length;
  if (len === 0) return 'Please describe the incident.';
  if (len < DESCRIPTION_MIN) return `Please provide at least ${DESCRIPTION_MIN} characters (currently ${len}).`;
  if (len > DESCRIPTION_MAX) return `Please keep the description under ${DESCRIPTION_MAX} characters.`;
  return null;
}

/**
 * Validates a registration number field is present and reasonable length.
 * @param {string} value
 * @returns {string|null}
 */
export function validateRegistration(value) {
  if (!value || !value.trim()) return 'Registration number is required.';
  if (value.trim().length < 3) return 'Registration number looks too short.';
  return null;
}

/**
 * Validates a date string is present and not in the future.
 * @param {string} value - yyyy-mm-dd
 * @returns {string|null}
 */
export function validateDate(value) {
  if (!value) return 'Please select a date.';
  const chosen = new Date(value);
  if (chosen.getTime() > Date.now()) return 'Date cannot be in the future.';
  return null;
}

/**
 * Validates a single uploaded image file (type + size).
 * @param {File} file
 * @returns {string|null}
 */
export function validateImageFile(file) {
  if (!ALLOWED_IMAGE_TYPES.includes(file.type)) {
    return `${file.name}: only JPG and PNG images are allowed.`;
  }
  if (file.size > MAX_IMAGE_BYTES) {
    return `${file.name}: image exceeds the 5MB size limit.`;
  }
  return null;
}

/**
 * Validates the full list of selected images against the max-count rule.
 * @param {FileList|File[]} files
 * @returns {string|null}
 */
export function validateImageCount(files) {
  if (files.length > MAX_IMAGES) return `You can upload a maximum of ${MAX_IMAGES} images.`;
  return null;
}

/**
 * Runs the full validation suite over the report form data.
 * @param {Object} data - collected form field values.
 * @param {File[]} images - selected evidence images.
 * @param {boolean} consentChecked
 * @returns {Object} map of fieldName -> error message (only invalid fields included).
 */
export function validateReportForm(data, images, consentChecked) {
  const errors = {};

  const simpleRequired = [
    'platform', 'driverName', 'vehicleMake', 'vehicleModel',
    'vehicleColor', 'location', 'time', 'incidentCategory',
  ];
  simpleRequired.forEach((field) => {
    const err = required(data[field]);
    if (err) errors[field] = err;
  });

  const regErr = validateRegistration(data.registrationNumber);
  if (regErr) errors.registrationNumber = regErr;

  const dateErr = validateDate(data.date);
  if (dateErr) errors.date = dateErr;

  const descErr = validateDescription(data.description);
  if (descErr) errors.description = descErr;

  const countErr = validateImageCount(images);
  if (countErr) errors.images = countErr;
  else {
    for (const file of images) {
      const fileErr = validateImageFile(file);
      if (fileErr) { errors.images = fileErr; break; }
    }
  }

  if (!consentChecked) errors.consent = 'You must confirm this report is truthful before submitting.';

  return errors;
}
