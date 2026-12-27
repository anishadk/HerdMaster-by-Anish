// HerdMaster by Anish — Future-Proof IndexedDB Storage Layer
// Explicit schema versioning with upgrade migrations so new optional fields never break existing records.

import { APP_SCHEMA_VERSION, DEFAULT_TRAIT_TAGS, normalizeCow, todayISO } from './models.js';

export const DB_NAME = 'HerdMasterDB';
export const DB_VERSION = 1;

const STORES = {
  COWS: 'cows',
  PHOTOS: 'photos',
  META: 'meta',
};

// Migration steps keyed by target DB version (add version 2, 3... here in future updates)
const MIGRATIONS = {
  1(db) {
    if (!db.objectStoreNames.contains(STORES.COWS)) {
      const cowsStore = db.createObjectStore(STORES.COWS, { keyPath: 'id' });
      cowsStore.createIndex('earTag5', 'earTag5', { unique: false });
      cowsStore.createIndex('status', 'status', { unique: false });
      cowsStore.createIndex('breed', 'breed', { unique: false });
      cowsStore.createIndex('expectedCalvingDate', 'expectedCalvingDate', { unique: false });
      cowsStore.createIndex('updatedAt', 'updatedAt', { unique: false });
    }
    if (!db.objectStoreNames.contains(STORES.PHOTOS)) {
      const photosStore = db.createObjectStore(STORES.PHOTOS, { keyPath: 'id' });
      photosStore.createIndex('cowId', 'cowId', { unique: false });
    }
    if (!db.objectStoreNames.contains(STORES.META)) {
      db.createObjectStore(STORES.META, { keyPath: 'key' });
    }
  },
};

let dbPromise = null;

function openDB() {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = (event) => {
      const db = event.target.result;
      const oldVersion = event.oldVersion || 0;
      for (let v = oldVersion + 1; v <= DB_VERSION; v++) {
        if (typeof MIGRATIONS[v] === 'function') {
          MIGRATIONS[v](db, event.target.transaction);
        }
      }
    };
    req.onsuccess = () => {
      const db = req.result;
      db.onversionchange = () => {
        db.close();
        dbPromise = null;
      };
      resolve(db);
    };
    req.onerror = () => reject(req.error || new Error('Failed to open IndexedDB'));
  });
  return dbPromise;
}

function reqToPromise(req) {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function txDone(tx) {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error('IndexedDB transaction failed'));
    tx.onabort = () => reject(tx.error || new Error('IndexedDB transaction aborted'));
  });
}

export function defaultSettings() {
  return {
    theme: 'light', // 'light' | 'dark' | 'contrast'
    seasonStartDate: `${new Date().getFullYear()}-01-01`,
    customTags: [],
    seeded: false,
    farmName: '',
  };
}

// ==================== Meta / Settings ====================
export async function getSettings() {
  const db = await openDB();
  const tx = db.transaction(STORES.META, 'readonly');
  const rec = await reqToPromise(tx.objectStore(STORES.META).get('settings'));
  const base = defaultSettings();
  return rec && rec.value ? { ...base, ...rec.value } : base;
}

export async function saveSettings(partial) {
  const current = await getSettings();
  const merged = { ...current, ...partial };
  const db = await openDB();
  const tx = db.transaction(STORES.META, 'readwrite');
  tx.objectStore(STORES.META).put({ key: 'settings', value: merged, updatedAt: new Date().toISOString() });
  tx.objectStore(STORES.META).put({ key: 'schemaVersion', value: APP_SCHEMA_VERSION, updatedAt: new Date().toISOString() });
  await txDone(tx);
  return merged;
}

export function getAllTagOptions(settings) {
  const custom = Array.isArray(settings?.customTags) ? settings.customTags : [];
  return [...new Set([...DEFAULT_TRAIT_TAGS, ...custom])];
}

// ==================== Cows ====================
export async function getAllCows() {
  const db = await openDB();
  const tx = db.transaction(STORES.COWS, 'readonly');
  const rawList = await reqToPromise(tx.objectStore(STORES.COWS).getAll());
  return (rawList || []).map((c) => normalizeCow(c));
}

export async function getCow(id) {
  const db = await openDB();
  const tx = db.transaction(STORES.COWS, 'readonly');
  const raw = await reqToPromise(tx.objectStore(STORES.COWS).get(id));
  return raw ? normalizeCow(raw) : null;
}

export async function putCow(cow) {
  const normalized = normalizeCow({
    ...cow,
    schemaVersion: APP_SCHEMA_VERSION,
    updatedAt: new Date().toISOString(),
  });
  const db = await openDB();
  const tx = db.transaction(STORES.COWS, 'readwrite');
  tx.objectStore(STORES.COWS).put(normalized);
  await txDone(tx);
  return normalized;
}

export async function deleteCow(id) {
  const db = await openDB();
  const tx = db.transaction([STORES.COWS, STORES.PHOTOS], 'readwrite');
  tx.objectStore(STORES.COWS).delete(id);
  const photoIndex = tx.objectStore(STORES.PHOTOS).index('cowId');
  const keys = await reqToPromise(photoIndex.getAllKeys(id));
  for (const key of keys || []) {
    tx.objectStore(STORES.PHOTOS).delete(key);
  }
  await txDone(tx);
}

// ==================== Photos ====================
// Photo record shape: { id, cowId, dataUrl, thumbUrl, sizeBytes, createdAt }
export async function getPhotosForCow(cowId) {
  const db = await openDB();
  const tx = db.transaction(STORES.PHOTOS, 'readonly');
  const index = tx.objectStore(STORES.PHOTOS).index('cowId');
  const list = await reqToPromise(index.getAll(cowId));
  return (list || []).sort((a, b) => (a.createdAt || '').localeCompare(b.createdAt || ''));
}

// Lightweight map of cowId -> primary/first thumbnail for ultra-fast herd list rendering
export async function getAllThumbnailsMap(cows) {
  const db = await openDB();
  const tx = db.transaction(STORES.PHOTOS, 'readonly');
  const allPhotos = await reqToPromise(tx.objectStore(STORES.PHOTOS).getAll());
  const byCow = new Map();
  for (const p of allPhotos || []) {
    if (!byCow.has(p.cowId)) byCow.set(p.cowId, []);
    byCow.get(p.cowId).push(p);
  }
  const map = {};
  for (const cow of cows) {
    const list = byCow.get(cow.id);
    if (!list || list.length === 0) continue;
    const primary = cow.primaryPhotoId
      ? list.find((p) => p.id === cow.primaryPhotoId)
      : null;
    const chosen = primary || list[0];
    map[cow.id] = chosen.thumbUrl || chosen.dataUrl;
  }
  return map;
}

export async function addPhoto(photo) {
  const db = await openDB();
  const tx = db.transaction(STORES.PHOTOS, 'readwrite');
  tx.objectStore(STORES.PHOTOS).put(photo);
  await txDone(tx);
  return photo;
}

export async function deletePhoto(photoId) {
  const db = await openDB();
  const tx = db.transaction(STORES.PHOTOS, 'readwrite');
  tx.objectStore(STORES.PHOTOS).delete(photoId);
  await txDone(tx);
}

// ==================== Backup Export / Import ====================
export async function exportFullBackup() {
  const db = await openDB();
  const tx = db.transaction([STORES.COWS, STORES.PHOTOS, STORES.META], 'readonly');
  const [cows, photos, meta] = await Promise.all([
    reqToPromise(tx.objectStore(STORES.COWS).getAll()),
    reqToPromise(tx.objectStore(STORES.PHOTOS).getAll()),
    reqToPromise(tx.objectStore(STORES.META).getAll()),
  ]);

  const settingsRecord = (meta || []).find((m) => m.key === 'settings');
  return {
    app: 'HerdMaster by Anish',
    format: 'herdmaster-backup',
    schemaVersion: APP_SCHEMA_VERSION,
    dbVersion: DB_VERSION,
    exportedAt: new Date().toISOString(),
    exportedDate: todayISO(),
    settings: settingsRecord?.value || defaultSettings(),
    cows: (cows || []).map((c) => normalizeCow(c)),
    photos: photos || [],
  };
}

export async function importFullBackup(backupObj, mode = 'merge') {
  if (!backupObj || typeof backupObj !== 'object') {
    throw new Error('Invalid JSON backup file.');
  }
  if (!Array.isArray(backupObj.cows)) {
    throw new Error('Backup file is missing a "cows" array.');
  }

  const incomingCows = backupObj.cows
    .filter((c) => c && c.id)
    .map((c) => normalizeCow(c));

  const incomingPhotos = Array.isArray(backupObj.photos)
    ? backupObj.photos.filter((p) => p && p.id && p.cowId && (p.dataUrl || p.thumbUrl))
    : [];

  const db = await openDB();
  const tx = db.transaction([STORES.COWS, STORES.PHOTOS, STORES.META], 'readwrite');
  const cowsStore = tx.objectStore(STORES.COWS);
  const photosStore = tx.objectStore(STORES.PHOTOS);
  const metaStore = tx.objectStore(STORES.META);

  if (mode === 'replace') {
    cowsStore.clear();
    photosStore.clear();
  }

  for (const cow of incomingCows) {
    cowsStore.put(cow);
  }
  for (const photo of incomingPhotos) {
    photosStore.put(photo);
  }

  if (backupObj.settings && typeof backupObj.settings === 'object') {
    const existingSettings = mode === 'merge' ? await getSettings() : defaultSettings();
    const mergedTags = [
      ...new Set([
        ...(existingSettings.customTags || []),
        ...(backupObj.settings.customTags || []),
      ]),
    ];
    metaStore.put({
      key: 'settings',
      value: {
        ...existingSettings,
        ...backupObj.settings,
        customTags: mergedTags,
        seeded: true,
      },
      updatedAt: new Date().toISOString(),
    });
  }

  metaStore.put({
    key: 'schemaVersion',
    value: APP_SCHEMA_VERSION,
    updatedAt: new Date().toISOString(),
  });

  await txDone(tx);
  return { cowsImported: incomingCows.length, photosImported: incomingPhotos.length };
}

export async function clearAllData() {
  const db = await openDB();
  const tx = db.transaction([STORES.COWS, STORES.PHOTOS], 'readwrite');
  tx.objectStore(STORES.COWS).clear();
  tx.objectStore(STORES.PHOTOS).clear();
  await txDone(tx);
}

export async function estimateStorageUsage() {
  try {
    if (navigator.storage && navigator.storage.estimate) {
      const { usage = 0, quota = 0 } = await navigator.storage.estimate();
      return { usage, quota };
    }
  } catch (e) {
    // ignore
  }
  return null;
}

export function formatBytes(bytes) {
  if (!bytes || bytes <= 0) return '0 KB';
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
