/**
 * firebase.js
 * Firebase v11 modular SDK initialisation.
 *
 * ── SETUP ─────────────────────────────────────────────────────────────
 * 1. Create a free Firebase project at https://console.firebase.google.com
 * 2. Enable: Authentication (Anonymous + Google), Firestore, Storage.
 * 3. Paste your web app config into `firebaseConfig` below.
 * 4. Deploy the Firestore/Storage security rules described in README.md.
 *
 * Until real config values are supplied, the app automatically falls
 * back to a local, browser-only "demo mode" (backed by localStorage)
 * so the interface remains fully explorable without a Firebase project.
 * Swap in real keys below and demo mode turns off automatically.
 * ────────────────────────────────────────────────────────────────────
 */

import { initializeApp } from 'https://www.gstatic.com/firebasejs/11.0.2/firebase-app.js';
import {
  getAuth, signInAnonymously, signInWithPopup, GoogleAuthProvider,
  onAuthStateChanged,
} from 'https://www.gstatic.com/firebasejs/11.0.2/firebase-auth.js';
import {
  getFirestore, collection, doc, addDoc, getDoc, getDocs, updateDoc,
  query, where, orderBy, limit, serverTimestamp, increment, setDoc,
} from 'https://www.gstatic.com/firebasejs/11.0.2/firebase-firestore.js';
import {
  getStorage, ref, uploadBytes, getDownloadURL,
} from 'https://www.gstatic.com/firebasejs/11.0.2/firebase-storage.js';

const firebaseConfig = {
  apiKey: 'YOUR_API_KEY',
  authDomain: 'YOUR_PROJECT.firebaseapp.com',
  projectId: 'YOUR_PROJECT_ID',
  storageBucket: 'YOUR_PROJECT.appspot.com',
  messagingSenderId: 'YOUR_SENDER_ID',
  appId: 'YOUR_APP_ID',
};

export const DEMO_MODE = firebaseConfig.apiKey === 'YOUR_API_KEY';

let app, auth, db, storage;

if (!DEMO_MODE) {
  app = initializeApp(firebaseConfig);
  auth = getAuth(app);
  db = getFirestore(app);
  storage = getStorage(app);
} else {
  console.info(
    '%cRideSafe Reports — running in DEMO MODE',
    'color:#2563EB;font-weight:bold;',
    '\nAdd your Firebase project keys to js/firebase.js to enable real Firestore/Storage/Auth.'
  );
}

export { auth, db, storage };
export {
  signInAnonymously, signInWithPopup, GoogleAuthProvider, onAuthStateChanged,
  collection, doc, addDoc, getDoc, getDocs, updateDoc, query, where,
  orderBy, limit, serverTimestamp, increment, setDoc,
  ref, uploadBytes, getDownloadURL,
};

/* =====================================================================
   DEMO-MODE LOCAL DATA STORE
   Mirrors the shape of Firestore documents so report.js / search.js /
   details.js can work identically in either mode.
   ===================================================================== */

const LOCAL_KEY = 'ridesafe_demo_reports';

const seedReports = [
  {
    id: 'seed-1', driverName: 'Thabo Mokoena', platform: 'Uber',
    vehicleMake: 'Toyota', vehicleModel: 'Corolla Quest', vehicleColor: 'White',
    registrationNumber: 'CA 123-456', incidentCategory: 'Reckless Driving',
    description: 'Driver was speeding excessively through a residential area and ran two red lights while I was a passenger. Braked harshly multiple times and appeared to be looking at his phone rather than the road for extended periods during the trip.',
    location: 'Cape Town CBD', date: '2026-06-18', time: '22:14',
    imageURLs: [], createdAt: new Date('2026-06-18T22:40:00'), status: 'Pending',
  },
  {
    id: 'seed-2', driverName: 'Sipho Ndlovu', platform: 'Bolt',
    vehicleMake: 'Volkswagen', vehicleModel: 'Polo Vivo', vehicleColor: 'Silver',
    registrationNumber: 'GP 789-012', incidentCategory: 'Verbal Abuse',
    description: 'Driver became verbally aggressive after I asked him to slow down, using abusive language for the remainder of the trip. Refused to end the trip early when requested and made me feel unsafe exiting the vehicle at my destination.',
    location: 'Sandton, Johannesburg', date: '2026-06-25', time: '19:02',
    imageURLs: [], createdAt: new Date('2026-06-25T19:30:00'), status: 'Pending',
  },
  {
    id: 'seed-3', driverName: 'Thabo Mokoena', platform: 'Uber',
    vehicleMake: 'Toyota', vehicleModel: 'Corolla Quest', vehicleColor: 'White',
    registrationNumber: 'CA 123-456', incidentCategory: 'Phone Usage While Driving',
    description: 'Same driver as a previous report — was on a video call, propped on the dashboard, for almost the entire 25 minute trip and repeatedly drifted out of lane while distracted.',
    location: 'Century City, Cape Town', date: '2026-07-01', time: '08:20',
    imageURLs: [], createdAt: new Date('2026-07-01T08:55:00'), status: 'Pending',
  },
  {
    id: 'seed-4', driverName: 'Precious Dlamini', platform: 'inDrive',
    vehicleMake: 'Hyundai', vehicleModel: 'Grand i10', vehicleColor: 'Blue',
    registrationNumber: 'KZN 345-678', incidentCategory: 'Fraud',
    description: 'Driver claimed the card machine was broken and insisted on a cash payment at a higher amount than what was quoted in the app, then became pushy when I questioned the price difference.',
    location: 'Umhlanga, Durban', date: '2026-06-29', time: '14:45',
    imageURLs: [], createdAt: new Date('2026-06-29T15:10:00'), status: 'Pending',
  },
];

function readLocal() {
  try {
    const raw = localStorage.getItem(LOCAL_KEY);
    if (!raw) {
      localStorage.setItem(LOCAL_KEY, JSON.stringify(seedReports));
      return [...seedReports];
    }
    return JSON.parse(raw);
  } catch {
    return [...seedReports];
  }
}

function writeLocal(reports) {
  localStorage.setItem(LOCAL_KEY, JSON.stringify(reports));
}

/**
 * Demo-mode data service — a drop-in substitute for the Firestore-backed
 * functions when no Firebase project has been configured yet.
 */
export const localStore = {
  /** @returns {Array<Object>} all locally stored reports, newest first. */
  all() {
    return readLocal().sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  },
  /** @param {Object} report - new report to persist locally. */
  add(report) {
    const reports = readLocal();
    reports.push(report);
    writeLocal(reports);
    return report;
  },
  /** @param {string} id */
  getById(id) {
    return readLocal().find((r) => r.id === id) || null;
  },
  /** @returns {Object} aggregate stats used on the homepage. */
  stats() {
    const reports = readLocal();
    const drivers = new Set(reports.map((r) => `${r.driverName}-${r.registrationNumber}`));
    const images = reports.reduce((sum, r) => sum + (r.imageURLs?.length || 0), 0);
    return { totalReports: reports.length, driversReported: drivers.size, imagesUploaded: images };
  },
};
