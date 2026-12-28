/**
 * Server-side Firebase Admin Firestore client (lazy-initialized).
 * Uses ONLY server-side environment variables — never exposed to browsers.
 * Returns null when credentials are absent so ClassPulse seamlessly falls back
 * to the local Grade 8A JSON demo dataset.
 */
let cachedDb = null;
let initAttempted = false;

function isFirestoreConfigured() {
  return Boolean(
    process.env.FIREBASE_PROJECT_ID &&
      process.env.FIREBASE_CLIENT_EMAIL &&
      process.env.FIREBASE_PRIVATE_KEY
  );
}

function getFirestoreDb() {
  if (cachedDb) return cachedDb;
  if (initAttempted) return null;
  initAttempted = true;

  if (!isFirestoreConfigured()) {
    return null;
  }

  try {
    // Lazy require keeps Vercel cold starts fast when running in JSON demo mode
    const admin = require("firebase-admin");
    if (!admin.apps.length) {
      admin.initializeApp({
        credential: admin.credential.cert({
          projectId: process.env.FIREBASE_PROJECT_ID.trim(),
          clientEmail: process.env.FIREBASE_CLIENT_EMAIL.trim(),
          // Vercel/env dashboards commonly escape newlines as literal "\n"
          privateKey: process.env.FIREBASE_PRIVATE_KEY.replace(/\\n/g, "\n")
        })
      });
    }
    cachedDb = admin.firestore();
    return cachedDb;
  } catch (err) {
    console.warn("[ClassPulse Firestore] Initialization failed; using JSON fallback:", err.message);
    return null;
  }
}

module.exports = {
  isFirestoreConfigured,
  getFirestoreDb
};
