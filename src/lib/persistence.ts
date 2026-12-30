import type { PaintDoc } from '../types';
import { addBlobAsset, getAssetBlob } from './assets';

/** Keeps the last canvas in IndexedDB, so closing the tab does not lose work. */
const DB_NAME = 'easypaint';

function openDb(): Promise<IDBDatabase> {
  return new Promise(function run(resolve, reject) {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = function upgrade() {
      request.result.createObjectStore('docs');
      request.result.createObjectStore('assets');
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function wrap<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise(function run(resolve, reject) {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function assetIds(doc: PaintDoc) {
  return new Set(doc.elements.flatMap((el) => (el.type === 'image' ? [el.assetId] : [])));
}

export async function saveDoc(doc: PaintDoc) {
  const ids = assetIds(doc);
  const db = await openDb();
  try {
    const stored = new Set(await wrap(db.transaction('assets').objectStore('assets').getAllKeys()));
    // Encode first: a transaction closes itself while waiting for toBlob().
    const missing: [string, Blob][] = [];
    for (const id of ids) {
      if (stored.has(id)) continue;
      const blob = await getAssetBlob(id);
      if (blob) missing.push([id, blob]);
    }
    const tx = db.transaction(['docs', 'assets'], 'readwrite');
    const assets = tx.objectStore('assets');
    for (const [id, blob] of missing) assets.put(blob, id);
    for (const id of stored) if (!ids.has(id as string)) assets.delete(id);
    await wrap(tx.objectStore('docs').put(doc, 'current'));
  } finally {
    db.close();
  }
}

export async function loadDoc(): Promise<PaintDoc | null> {
  const db = await openDb();
  try {
    const doc = await wrap<PaintDoc | undefined>(db.transaction('docs').objectStore('docs').get('current'));
    if (!doc) return null;
    const lost = new Set<string>();
    for (const id of assetIds(doc)) {
      const blob = await wrap<Blob | undefined>(db.transaction('assets').objectStore('assets').get(id));
      if (blob) await addBlobAsset(blob, id);
      else lost.add(id);
    }
    return { ...doc, elements: doc.elements.filter((el) => el.type !== 'image' || !lost.has(el.assetId)) };
  } finally {
    db.close();
  }
}
