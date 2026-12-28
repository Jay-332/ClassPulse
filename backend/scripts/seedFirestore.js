/**
 * Idempotent seed script for Cloud Firestore (classpulse-grade8a-2026-ce7a6).
 * Uploads students (40), worksheets (3), questions (15), and responses (575)
 * using deterministic document IDs so re-running never creates duplicates.
 *
 * Usage:
 *   Set FIREBASE_PROJECT_ID, FIREBASE_CLIENT_EMAIL, FIREBASE_PRIVATE_KEY
 *   (or GOOGLE_APPLICATION_CREDENTIALS pointing to a service-account JSON file),
 *   then run: node backend/scripts/seedFirestore.js
 */
const fs = require("fs");
const path = require("path");
require("dotenv").config({ path: path.join(__dirname, "..", "..", ".env") });
const admin = require("firebase-admin");

const DATA_DIR = path.join(__dirname, "..", "data");

function readJson(name) {
  return JSON.parse(fs.readFileSync(path.join(DATA_DIR, name), "utf8").replace(/^\uFEFF/, ""));
}

function initAdmin() {
  if (process.env.GOOGLE_APPLICATION_CREDENTIALS) {
    admin.initializeApp({
      credential: admin.credential.applicationDefault()
    });
    return;
  }
  const projectId = process.env.FIREBASE_PROJECT_ID;
  const clientEmail = process.env.FIREBASE_CLIENT_EMAIL;
  const privateKey = process.env.FIREBASE_PRIVATE_KEY;
  if (!projectId || !clientEmail || !privateKey) {
    throw new Error(
      "Missing credentials. Set GOOGLE_APPLICATION_CREDENTIALS or FIREBASE_PROJECT_ID + FIREBASE_CLIENT_EMAIL + FIREBASE_PRIVATE_KEY."
    );
  }
  admin.initializeApp({
    credential: admin.credential.cert({
      projectId: projectId.trim(),
      clientEmail: clientEmail.trim(),
      privateKey: privateKey.replace(/\\n/g, "\n")
    })
  });
}

async function seedCollection(db, collectionName, records) {
  const BATCH_LIMIT = 400;
  let written = 0;
  for (let i = 0; i < records.length; i += BATCH_LIMIT) {
    const batch = db.batch();
    const slice = records.slice(i, i + BATCH_LIMIT);
    for (const item of slice) {
      const ref = db.collection(collectionName).doc(String(item.id));
      batch.set(ref, item, { merge: false });
    }
    await batch.commit();
    written += slice.length;
    console.log(`  ${collectionName}: ${written}/${records.length} written`);
  }
}

async function main() {
  initAdmin();
  const db = admin.firestore();

  const collections = [
    ["students", readJson("students.json")],
    ["worksheets", readJson("worksheets.json")],
    ["questions", readJson("questions.json")],
    ["responses", readJson("responses.json")]
  ];

  console.log("Seeding Cloud Firestore collections for ClassPulse (Grade 8A)...");
  for (const [name, records] of collections) {
    await seedCollection(db, name, records);
  }
  console.log("Seed complete! Totals: 40 students, 3 worksheets, 15 questions, 575 responses.");
}

main().catch((err) => {
  console.error("Seed failed:", err.message);
  process.exit(1);
});
