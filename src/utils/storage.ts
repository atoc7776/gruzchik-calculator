import {
  AppLanguage,
  IncomeEntry,
  Preorder,
  TariffSettings,
} from '../types/calculator';
import { DEFAULT_TARIFFS } from './calculations';

const TARIFFS_STORAGE_KEY = 'gruzchik_tariffs_v1';
const INCOME_STORAGE_KEY = 'gruzchik_income_entries_v1';
const PREORDERS_STORAGE_KEY = 'gruzchik_preorders_v1';
const LANGUAGE_STORAGE_KEY = 'gruzchik_lang_v1';

export function loadLanguage(): AppLanguage {
  try {
    const raw = localStorage.getItem(LANGUAGE_STORAGE_KEY);
    return raw === 'ro' ? 'ro' : 'ru';
  } catch {
    return 'ru';
  }
}

export function saveLanguage(lang: AppLanguage): void {
  try {
    localStorage.setItem(LANGUAGE_STORAGE_KEY, lang);
  } catch {
    // Ignore storage quota errors silently
  }
}

export function loadTariffs(): TariffSettings {
  try {
    const raw = localStorage.getItem(TARIFFS_STORAGE_KEY);
    if (!raw) return DEFAULT_TARIFFS;
    const parsed = JSON.parse(raw) as Partial<TariffSettings>;
    return {
      ...DEFAULT_TARIFFS,
      ...parsed,
    };
  } catch {
    return DEFAULT_TARIFFS;
  }
}

export function saveTariffs(tariffs: TariffSettings): void {
  try {
    localStorage.setItem(TARIFFS_STORAGE_KEY, JSON.stringify(tariffs));
  } catch {
    // Ignore storage quota errors silently
  }
}

export function loadIncomeEntries(): IncomeEntry[] {
  try {
    const raw = localStorage.getItem(INCOME_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed;
  } catch {
    return [];
  }
}

export function saveIncomeEntries(entries: IncomeEntry[]): void {
  try {
    localStorage.setItem(INCOME_STORAGE_KEY, JSON.stringify(entries));
  } catch {
    // Ignore storage quota errors silently
  }
}

export function loadPreorders(): Preorder[] {
  try {
    const raw = localStorage.getItem(PREORDERS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed;
  } catch {
    return [];
  }
}

export function savePreorders(preorders: Preorder[]): void {
  try {
    localStorage.setItem(PREORDERS_STORAGE_KEY, JSON.stringify(preorders));
  } catch {
    // Ignore storage quota errors silently
  }
}

const SHIFT_TIMER_STORAGE_KEY = 'gruzchik_shift_timer_v1';

export function loadShiftTimerStart(): number | null {
  try {
    const raw = localStorage.getItem(SHIFT_TIMER_STORAGE_KEY);
    if (!raw) return null;
    const parsed = Number(raw);
    if (!Number.isFinite(parsed) || parsed <= 0) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function saveShiftTimerStart(startedAt: number | null): void {
  try {
    if (startedAt === null) {
      localStorage.removeItem(SHIFT_TIMER_STORAGE_KEY);
    } else {
      localStorage.setItem(SHIFT_TIMER_STORAGE_KEY, String(startedAt));
    }
  } catch {
    // Ignore storage quota errors silently
  }
}

const SOURCE_TAGS_STORAGE_KEY = 'gruzchik_source_tags_v1';
const SUPPRESSED_ADDRESSES_STORAGE_KEY = 'gruzchik_suppressed_addresses_v1';

export function sanitizeSourceTagsList(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of raw) {
    if (typeof item !== 'string') continue;
    const clean = item.trim().slice(0, 50);
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(clean);
    if (out.length >= 50) break;
  }
  return out;
}

export function loadSourceTags(): string[] {
  try {
    const raw = localStorage.getItem(SOURCE_TAGS_STORAGE_KEY);
    if (!raw) return [];
    return sanitizeSourceTagsList(JSON.parse(raw));
  } catch {
    return [];
  }
}

export function saveSourceTags(tags: string[]): void {
  try {
    localStorage.setItem(
      SOURCE_TAGS_STORAGE_KEY,
      JSON.stringify(sanitizeSourceTagsList(tags))
    );
  } catch {
    // Ignore storage quota errors silently
  }
}

export function sanitizeSuppressedAddressesList(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of raw) {
    if (typeof item !== 'string') continue;
    const clean = item.trim().slice(0, 300);
    if (!clean || seen.has(clean)) continue;
    seen.add(clean);
    out.push(clean);
    if (out.length >= 200) break;
  }
  return out;
}

export function loadSuppressedAddresses(): string[] {
  try {
    const raw = localStorage.getItem(SUPPRESSED_ADDRESSES_STORAGE_KEY);
    if (!raw) return [];
    return sanitizeSuppressedAddressesList(JSON.parse(raw));
  } catch {
    return [];
  }
}

export function saveSuppressedAddresses(keys: string[]): void {
  try {
    localStorage.setItem(
      SUPPRESSED_ADDRESSES_STORAGE_KEY,
      JSON.stringify(sanitizeSuppressedAddressesList(keys))
    );
  } catch {
    // Ignore storage quota errors silently
  }
}

const CUSTOM_ADDRESSES_STORAGE_KEY = 'gruzchik_custom_addresses_v1';

export function sanitizeCustomAddressesList(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of raw) {
    if (typeof item !== 'string') continue;
    const clean = item.trim().slice(0, 300);
    if (!clean) continue;
    const key = clean.toLowerCase().replace(/\s+/g, ' ');
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(clean);
    if (out.length >= 400) break;
  }
  return out;
}

export function loadCustomAddresses(): string[] {
  try {
    const raw = localStorage.getItem(CUSTOM_ADDRESSES_STORAGE_KEY);
    if (!raw) return [];
    return sanitizeCustomAddressesList(JSON.parse(raw));
  } catch {
    return [];
  }
}

export function saveCustomAddresses(addresses: string[]): void {
  try {
    localStorage.setItem(
      CUSTOM_ADDRESSES_STORAGE_KEY,
      JSON.stringify(sanitizeCustomAddressesList(addresses))
    );
  } catch {
    // Ignore storage quota errors silently
  }
}
