import { IN_CLAUDE, capability, type AssetsCap } from '../platform';

/**
 * Ablage der Originaldateien:
 * - in Claude: als Datei (Asset) des Finanzcockpits, Verweis im Dokument (assetId)
 * - als eigene Webseite: IndexedDB im Browser (localStorage ist für PDFs zu klein)
 */
const DB = 'finanzcockpit-files';
const STORE = 'files';
type Ref = { id: string; assetId?: string };

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}
async function tx<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
  return new Promise((resolve, reject) => {
    const req = fn(db.transaction(STORE, mode).objectStore(STORE));
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

/** Speichert die Datei; liefert in Claude die Asset-ID zurück */
export async function putFile(id: string, blob: Blob, mime: string): Promise<string | undefined> {
  if (IN_CLAUDE) {
    const assets = await capability<AssetsCap>('assets');
    if (assets) {
      try {
        const res = await assets.upload(blob, { type: mime });
        return res.id;
      } catch (e) {
        const code = (e as { code?: string }).code;
        if (code === 'too_large') throw new Error('Die Datei ist zu groß (max. 20 MB).');
        if (code === 'quota_or_state') throw new Error('Der Speicherplatz für Dokumente ist voll. Lösche alte Dokumente, um Platz zu schaffen.');
        throw new Error('Die Datei konnte nicht in Claude gespeichert werden. Bitte später erneut versuchen.');
      }
    }
  }
  try {
    await tx('readwrite', (s) => s.put(blob, id));
  } catch {
    /* Browser-Speicher nicht verfügbar – Datei wird dann nicht archiviert */
  }
  return undefined;
}

export async function getFile(ref: Ref): Promise<Blob | undefined> {
  if (ref.assetId) {
    try {
      const res = await fetch('/_blob/' + ref.assetId);
      if (res.ok) return await res.blob();
    } catch {
      /* fällt unten auf IndexedDB zurück */
    }
  }
  try {
    return await tx<Blob | undefined>('readonly', (s) => s.get(ref.id) as IDBRequest<Blob | undefined>);
  } catch {
    return undefined;
  }
}

export async function deleteFile(ref: Ref) {
  if (ref.assetId) {
    const assets = await capability<AssetsCap>('assets');
    await assets?.delete(ref.assetId).catch(() => undefined);
  }
  await tx('readwrite', (s) => s.delete(ref.id)).catch(() => undefined);
}

export async function clearFiles(refs: Ref[]) {
  for (const r of refs) if (r.assetId) await deleteFile(r);
  await tx('readwrite', (s) => s.clear()).catch(() => undefined);
}

export function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result).split(',')[1]);
    r.onerror = () => reject(r.error);
    r.readAsDataURL(blob);
  });
}

/* ---- Originaldatei in der App anzeigen (statt neuem Fenster, das in Claude blockiert ist) ---- */
type Viewer = (ref: Ref & { fileName: string; mime: string }) => void;
let viewer: Viewer | null = null;
export const registerViewer = (v: Viewer | null) => (viewer = v);
export function openFile(ref: Ref & { fileName: string; mime: string }) {
  viewer?.(ref);
}
