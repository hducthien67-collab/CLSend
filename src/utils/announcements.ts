import { LanguageCode, WORLD_LANGUAGES, normalizeLanguageCode } from '../context/LanguageContext';
import {
  PUBLIC_ANNOUNCEMENT_ROOM_ID,
  DEFAULT_ANNOUNCEMENT_ROOM_AVATAR,
  ANNOUNCEMENT_ROOM_TITLES,
  ANNOUNCEMENT_ROOM_DESCS,
  ANNOUNCEMENT_UPDATE_LABELS,
  getAnnouncementRoomTitle as getRawAnnouncementRoomTitle,
  getAnnouncementRoomDesc as getRawAnnouncementRoomDesc,
  getUpdateLevelLabel as getRawUpdateLevelLabel,
} from './announcementLocales';

export {
  PUBLIC_ANNOUNCEMENT_ROOM_ID,
  DEFAULT_ANNOUNCEMENT_ROOM_AVATAR,
  ANNOUNCEMENT_ROOM_TITLES,
  ANNOUNCEMENT_ROOM_DESCS,
  ANNOUNCEMENT_UPDATE_LABELS,
};

export function getAnnouncementRoomTitle(lang: LanguageCode | string): string {
  return getRawAnnouncementRoomTitle(normalizeLanguageCode(lang));
}

export function getAnnouncementRoomDesc(lang: LanguageCode | string): string {
  return getRawAnnouncementRoomDesc(normalizeLanguageCode(lang));
}

export function getUpdateLevelLabel(level: 'major' | 'minor' | 'info' | undefined, lang: LanguageCode | string): string {
  return getRawUpdateLevelLabel(level, normalizeLanguageCode(lang));
}

export const ALL_ANNOUNCEMENT_LANG_CODES: LanguageCode[] = WORLD_LANGUAGES.map((l) => l.code);

const CLIENT_STORAGE_KEY = 'clsend_ann_tr_cache_v1';
const memoryCache = new Map<string, string>();
const inFlightRequests = new Map<string, Promise<string | null>>();

function makeCacheKey(text: string, lang: LanguageCode): string {
  return `${lang}::${text}`;
}

function hydrateLocalStorageCache(): Record<string, string> {
  try {
    if (typeof window === 'undefined' || typeof localStorage === 'undefined') return {};
    const raw = localStorage.getItem(CLIENT_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function getCachedAnnouncementTranslation(text: string, lang: LanguageCode | string): string | null {
  const clean = (text || '').trim();
  if (!clean) return null;
  const normalized = normalizeLanguageCode(lang);
  const key = makeCacheKey(clean, normalized);
  const mem = memoryCache.get(key);
  if (mem) return mem;

  const store = hydrateLocalStorageCache();
  if (typeof store[key] === 'string' && store[key].trim()) {
    memoryCache.set(key, store[key]);
    return store[key];
  }
  return null;
}

export function saveCachedAnnouncementTranslation(text: string, lang: LanguageCode | string, translated: string): void {
  const clean = (text || '').trim();
  const cleanTr = (translated || '').trim();
  if (!clean || !cleanTr) return;
  const normalized = normalizeLanguageCode(lang);
  const key = makeCacheKey(clean, normalized);
  memoryCache.set(key, cleanTr);

  try {
    if (typeof window === 'undefined' || typeof localStorage === 'undefined') return;
    const store = hydrateLocalStorageCache();
    store[key] = cleanTr;
    const keys = Object.keys(store);
    if (keys.length > 260) {
      for (let i = 0; i < keys.length - 260; i++) {
        delete store[keys[i]];
      }
    }
    localStorage.setItem(CLIENT_STORAGE_KEY, JSON.stringify(store));
  } catch {}
}

function toGtxLang(lang: LanguageCode): string {
  if (lang === 'fil') return 'tl';
  if (lang === 'he') return 'iw';
  return lang;
}

async function translateSingleViaPublicFallback(text: string, lang: LanguageCode): Promise<string | null> {
  try {
    const tl = encodeURIComponent(toGtxLang(lang));
    const q = encodeURIComponent(text);
    const res = await fetch(`https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=${tl}&dt=t&q=${q}`);
    if (!res.ok) return null;
    const data = await res.json();
    if (!Array.isArray(data) || !Array.isArray(data[0])) return null;
    const translated = data[0]
      .map((seg: unknown) => (Array.isArray(seg) && typeof seg[0] === 'string' ? seg[0] : ''))
      .join('')
      .trim();
    return translated || null;
  } catch {
    return null;
  }
}

export async function requestAnnouncementTranslations(
  text: string,
  targetLangs: LanguageCode[]
): Promise<Record<string, string>> {
  const clean = (text || '').trim();
  if (!clean || !targetLangs.length) return {};

  const out: Record<string, string> = {};
  const missing: LanguageCode[] = [];

  for (const lang of targetLangs) {
    const norm = normalizeLanguageCode(lang);
    const cached = getCachedAnnouncementTranslation(clean, norm);
    if (cached) {
      out[norm] = cached;
    } else if (!missing.includes(norm)) {
      missing.push(norm);
    }
  }

  if (missing.length === 0) return out;

  try {
    const res = await fetch('/api/announcements/translate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        text: clean,
        targetLangs: missing,
      }),
    });
    if (res.ok) {
      const data = await res.json();
      const trMap = data?.translations || {};
      for (const [k, v] of Object.entries(trMap)) {
        if (typeof v === 'string' && v.trim()) {
          const norm = normalizeLanguageCode(k);
          out[norm] = v.trim();
          saveCachedAnnouncementTranslation(clean, norm, v.trim());
        }
      }
    }
  } catch {
    // Graceful fallback below
  }

  // Direct client fallback for on-demand viewing if backend route failed or returned partial results
  const remaining = missing.filter((lang) => !out[lang]);
  if (remaining.length > 0 && remaining.length <= 4) {
    await Promise.all(
      remaining.map(async (lang) => {
        const tr = await translateSingleViaPublicFallback(clean, lang);
        if (tr) {
          out[lang] = tr;
          saveCachedAnnouncementTranslation(clean, lang, tr);
        }
      })
    );
  }

  return out;
}

export async function requestSingleAnnouncementTranslation(
  text: string,
  targetLang: LanguageCode | string
): Promise<string | null> {
  const clean = (text || '').trim();
  if (!clean) return null;
  const norm = normalizeLanguageCode(targetLang);

  const cached = getCachedAnnouncementTranslation(clean, norm);
  if (cached) return cached;

  const key = makeCacheKey(clean, norm);
  const existing = inFlightRequests.get(key);
  if (existing) return existing;

  const promise = requestAnnouncementTranslations(clean, [norm])
    .then((res) => res[norm] || null)
    .finally(() => {
      inFlightRequests.delete(key);
    });

  inFlightRequests.set(key, promise);
  return promise;
}

export async function translateAnnouncementAllLanguages(text: string): Promise<Record<string, string>> {
  return requestAnnouncementTranslations(text, ALL_ANNOUNCEMENT_LANG_CODES);
}
