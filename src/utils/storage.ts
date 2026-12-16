import {
  AppLanguage,
  IncomeEntry,
  MapProvider,
  Preorder,
  TariffSettings,
} from '../types/calculator';
import { DEFAULT_TARIFFS } from './calculations';

const TARIFFS_STORAGE_KEY = 'gruzchik_tariffs_v1';
const INCOME_STORAGE_KEY = 'gruzchik_income_entries_v1';
const PREORDERS_STORAGE_KEY = 'gruzchik_preorders_v1';
const LANGUAGE_STORAGE_KEY = 'gruzchik_lang_v1';
const MAP_PROVIDER_STORAGE_KEY = 'gruzchik_map_provider_v1';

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

export function loadMapProvider(): MapProvider {
  try {
    const raw = localStorage.getItem(MAP_PROVIDER_STORAGE_KEY);
    if (raw === 'yandex' || raw === 'waze' || raw === 'google') {
      return raw;
    }
    return 'google';
  } catch {
    return 'google';
  }
}

export function saveMapProvider(provider: MapProvider): void {
  try {
    localStorage.setItem(MAP_PROVIDER_STORAGE_KEY, provider);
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

