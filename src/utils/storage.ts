import { IncomeEntry, TariffSettings } from '../types/calculator';
import { DEFAULT_TARIFFS } from './calculations';

const TARIFFS_STORAGE_KEY = 'gruzchik_tariffs_v1';
const INCOME_STORAGE_KEY = 'gruzchik_income_entries_v1';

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
