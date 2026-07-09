# RideSafe Reports

**Check before you ride. Report to protect others.**

A community safety reporting platform for rideshare passengers. Riders can search whether a driver has previous user-submitted reports, and submit their own report of unsafe or inappropriate behaviour. Built with plain HTML5, CSS3, and vanilla ES6 JavaScript — no frameworks — backed by Firebase's free Spark plan.

> ⚠️ All reports on this platform are submitted by users and have not been independently verified. This is a safety-awareness tool, not a background-check or law-enforcement service.

## Project structure

```
RideSafe-Reports/
├── index.html            Home — hero, live stats, recent reports
├── report.html            Submit Report — full incident form
├── search.html             Search Driver — live search, filters, sort, pagination
├── report-details.html      Driver profile — incident timeline + evidence gallery
├── about.html               Mission & how it works
├── privacy.html              Data handling & responsible-use policy
├── admin.html                Optional password-gated moderation panel
├── css/
│   ├── style.css            Design tokens, typography, buttons, layout base
│   ├── navbar.css           Sticky nav + mobile menu
│   ├── forms.css             Submit Report form styling
│   ├── cards.css              Report cards, timeline, tile cards
│   ├── search.css             Search bar, filters, pagination, lightbox
│   └── responsive.css          Breakpoint overrides
├── js/
│   ├── firebase.js            Firebase v11 modular SDK init + demo-mode data store
│   ├── auth.js                 Anonymous + Google sign-in
│   ├── report.js                Submit Report page logic
│   ├── search.js                 Search page logic
│   ├── details.js                 Report Details page logic
│   ├── admin.js                    Admin panel logic
│   ├── home.js                      Homepage stats + recent reports
│   ├── validation.js                 Form validation rules
│   ├── ui.js                          Toasts, theme toggle, lightbox, mobile nav
│   └── utils.js                        Formatting, debounce, rate-limit helpers
└── README.md
```

## Running it locally

This is a static site — no build step. Serve the folder with any static file server, for example:

```bash
npx serve .
# or
python3 -m http.server 8080
```

Then open `http://localhost:8080` (or the port shown) in your browser.

## Demo mode (works out of the box)

`js/firebase.js` ships with placeholder Firebase config values. Until you add a real project's keys, the app automatically runs in **demo mode**: all reports are read from and written to `localStorage` in your browser, seeded with a handful of sample reports so every page is explorable immediately. Image uploads in demo mode use local object URLs (they are not persisted anywhere).

## Connecting a real Firebase project (free Spark plan)

1. Create a project at [console.firebase.google.com](https://console.firebase.google.com).
2. Enable **Authentication** → Anonymous, and optionally Google sign-in.
3. Enable **Firestore Database** (start in production mode, then apply the rules below).
4. Enable **Storage**.
5. Copy your web app config into the `firebaseConfig` object at the top of `js/firebase.js`. Once `apiKey` is no longer `'YOUR_API_KEY'`, `DEMO_MODE` turns off automatically and the app talks to your real project.

### Suggested Firestore structure

```
reports/{reportId}
  driverName, platform, vehicleMake, vehicleModel, vehicleColor,
  registrationNumber, incidentCategory, description, location, date, time,
  imageURLs[], createdAt, reporterUID, status ("Pending" | "Reviewed" | "Removed")

users/{uid}
  uid, createdAt, reportCount
```

### Suggested Firestore security rules (starting point)

```
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /reports/{reportId} {
      allow read: if true;
      allow create: if request.auth != null
        && request.resource.data.description.size() >= 100
        && request.resource.data.description.size() <= 5000;
      allow update, delete: if false; // reserve status changes for a trusted backend/admin flow
    }
    match /users/{uid} {
      allow read: if request.auth != null && request.auth.uid == uid;
      allow write: if request.auth != null && request.auth.uid == uid;
    }
  }
}
```

### Suggested Storage security rules

```
rules_version = '2';
service firebase.storage {
  match /b/{bucket}/o {
    match /reports/{uid}/{fileName} {
      allow read: if true;
      allow write: if request.auth != null
        && request.resource.size < 5 * 1024 * 1024
        && request.resource.contentType.matches('image/jpeg|image/png');
    }
  }
}
```

## Admin panel

`admin.html` is gated by a simple client-side password (`ridesafe-admin` by default — change this in `js/admin.js`) for convenience on the free tier. **This is not real access control** — treat it as a placeholder. Before deploying publicly, replace it with a proper authenticated admin flow (e.g. a custom claim checked by Firestore security rules, or a small Cloud Function), since a client-side password can be read directly out of the JavaScript bundle.

## Notes on scope

- All incident-category and platform lists match the original brief; extend the `<option>` lists in `report.html`/`search.html` and the corresponding rules in `validation.js` if you add more.
- The "verified" language is intentionally never used to describe a report — every surface (home, search results, report details, and the submission form) repeats the same disclaimer required by the brief.
