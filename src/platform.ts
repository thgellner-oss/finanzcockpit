/**
 * Plattform-Schicht: Das Finanzcockpit läuft entweder als eigene Webseite (Daten im Browser)
 * oder als Seite in Claude (Daten im Claude-Konto, KI über das eigene Claude-Abo).
 * Gebaut wird die Claude-Variante mit `npm run build:claude`.
 */
export const IN_CLAUDE = import.meta.env.VITE_TARGET === 'claude';

type ClaudeHost = { use: (name: string) => Promise<unknown> };

const cache = new Map<string, Promise<unknown>>();

/** Liefert eine Claude-Fähigkeit (db, user, sample, assets, downloads) oder null */
export function capability<T>(name: string): Promise<T | null> {
  if (!IN_CLAUDE) return Promise.resolve(null);
  if (!cache.has(name)) {
    const host = (window as unknown as { claude?: ClaudeHost }).claude;
    if (!host || typeof host.use !== 'function') cache.set(name, Promise.resolve(null));
    else {
      const timeout = new Promise((r) => setTimeout(() => r(null), 12000));
      cache.set(name, Promise.race([host.use(name).catch(() => null), timeout]));
    }
  }
  return cache.get(name) as Promise<T | null>;
}

/* ---- minimale Typen der genutzten Claude-Schnittstellen ---- */

export interface DocSnap {
  id: string;
  exists: boolean;
  data(): Record<string, unknown> | undefined;
}
export interface DocRef {
  get(): Promise<DocSnap>;
  set(data: Record<string, unknown>): Promise<void>;
  delete(): Promise<void>;
}
export interface CollRef {
  doc(id: string): DocRef;
  get(): Promise<{ docs: DocSnap[] }>;
}
export interface Db {
  collection(path: string): CollRef;
}
export interface UserCap {
  id(): Promise<string | null>;
}
export interface SampleFn {
  (input: string | { role: 'user' | 'assistant'; content: string }[], opts?: Record<string, unknown>): Promise<{ text: string; truncated: boolean }>;
  json<T = unknown>(input: string, opts?: Record<string, unknown>): Promise<T>;
  limits(): Promise<{ images?: { maxCount: number; mediaTypes: string[] } }>;
}
export interface AssetsCap {
  upload(blob: Blob, opts?: { type?: string }): Promise<{ id: string; url: string }>;
  delete(ref: string): Promise<{ deleted: boolean }>;
}
export interface DownloadsCap {
  save(req: { filename: string; data: string | Blob }): Promise<{ status: string }>;
}

/** Fehlermeldung einer Claude-Schnittstelle in verständliches Deutsch übersetzen */
export function claudeErrorText(e: unknown): string {
  const code = (e as { code?: string })?.code;
  switch (code) {
    case 'not_granted':
      return 'Du hast der Seite die Nutzung von Claude nicht erlaubt. Lade die Seite neu, um erneut gefragt zu werden.';
    case 'rate_limited':
      return 'Gerade zu viele Anfragen oder dein Claude-Nutzungslimit ist erreicht – bitte später noch einmal versuchen.';
    case 'sampling_disabled':
      return 'Claude ist für dein Konto hier nicht verfügbar.';
    case 'session_expired':
      return 'Bitte melde dich bei Claude neu an.';
    case 'refused':
      return 'Claude konnte diese Anfrage nicht beantworten. Formuliere sie bitte etwas anders.';
    case 'prompt_too_large':
      return 'Die Anfrage ist zu groß. Versuche es mit einem kürzeren Dokument.';
    case 'invalid_json':
      return 'Die Antwort der KI konnte nicht gelesen werden – bitte noch einmal versuchen.';
    case 'image_rejected':
      return 'Das Bild konnte nicht verarbeitet werden. Versuche ein anderes Foto.';
    case 'cancelled':
      return 'Abgebrochen.';
    default:
      return (e as { message?: string })?.message ? `Es ist ein Fehler aufgetreten (${code ?? 'unbekannt'}). Bitte später erneut versuchen.` : 'Es ist ein Fehler aufgetreten.';
  }
}
