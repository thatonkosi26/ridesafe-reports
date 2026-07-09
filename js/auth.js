/**
 * auth.js
 * Handles Firebase Authentication (anonymous session + optional Google sign-in).
 */

import {
  auth, db, DEMO_MODE, signInAnonymously, signInWithPopup, GoogleAuthProvider,
  onAuthStateChanged, doc, getDoc, setDoc, serverTimestamp,
} from './firebase.js';
import { showToast } from './ui.js';

let currentUser = null;

/**
 * Ensures the visitor has a session — signs them in anonymously if needed.
 * In demo mode this simply issues a local pseudo-user id.
 * @returns {Promise<Object>} the current user object ({ uid, isAnonymous }).
 */
export async function ensureSignedIn() {
  if (DEMO_MODE) {
    let uid = localStorage.getItem('ridesafe_demo_uid');
    if (!uid) {
      uid = 'demo-' + Math.random().toString(36).slice(2, 10);
      localStorage.setItem('ridesafe_demo_uid', uid);
    }
    currentUser = { uid, isAnonymous: true };
    return currentUser;
  }

  return new Promise((resolve) => {
    onAuthStateChanged(auth, async (user) => {
      if (user) {
        currentUser = user;
        await ensureUserDoc(user.uid);
        resolve(user);
      } else {
        try {
          const cred = await signInAnonymously(auth);
          currentUser = cred.user;
          await ensureUserDoc(cred.user.uid);
          resolve(cred.user);
        } catch (err) {
          console.error('Anonymous sign-in failed:', err);
          showToast('Could not start a session. Please refresh the page.', 'error');
          resolve(null);
        }
      }
    });
  });
}

/**
 * Signs the current user in with a Google account (optional, upgrades
 * an anonymous session so future reports show a verified badge internally).
 */
export async function signInWithGoogle() {
  if (DEMO_MODE) {
    showToast('Google sign-in requires a configured Firebase project.', 'info');
    return null;
  }
  try {
    const provider = new GoogleAuthProvider();
    const cred = await signInWithPopup(auth, provider);
    currentUser = cred.user;
    await ensureUserDoc(cred.user.uid);
    showToast(`Signed in as ${cred.user.displayName || 'user'}`, 'success');
    return cred.user;
  } catch (err) {
    console.error('Google sign-in failed:', err);
    showToast('Google sign-in failed. Please try again.', 'error');
    return null;
  }
}

/**
 * Creates the corresponding /users/{uid} document on first sign-in.
 * @param {string} uid
 */
async function ensureUserDoc(uid) {
  const ref = doc(db, 'users', uid);
  const snap = await getDoc(ref);
  if (!snap.exists()) {
    await setDoc(ref, { uid, createdAt: serverTimestamp(), reportCount: 0 });
  }
}

/** @returns {Object|null} the currently signed-in user, if any. */
export function getCurrentUser() {
  return currentUser;
}
