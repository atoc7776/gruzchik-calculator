import {
  AppLanguage,
  CalculatorState,
  IncomeEntry,
  Preorder,
  ShiftTimerState,
  TariffSettings,
} from '../types/calculator';
import {
  createInitialCalculatorState,
  DEFAULT_TARIFFS,
  getTodayLocalISO,
} from './calculations';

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
const ACTIVE_CALC_DRAFT_STORAGE_KEY = 'gruzchik_active_calc_draft_v1';

export const EMPTY_SHIFT_TIMER_STATE: ShiftTimerState = {
  startedAt: null,
  accumulatedSeconds: 0,
  isPaused: false,
};

export function loadShiftTimerState(): ShiftTimerState {
  try {
    const raw = localStorage.getItem(SHIFT_TIMER_STORAGE_KEY);
    if (!raw) return EMPTY_SHIFT_TIMER_STATE;
    const trimmed = raw.trim();
    if (!trimmed) return EMPTY_SHIFT_TIMER_STATE;

    // Legacy numeric timestamp format
    if (/^\d+$/.test(trimmed)) {
      const num = Number(trimmed);
      if (Number.isFinite(num) && num > 0) {
        return {
          startedAt: num,
          accumulatedSeconds: 0,
          isPaused: false,
        };
      }
      return EMPTY_SHIFT_TIMER_STATE;
    }

    const parsed = JSON.parse(trimmed) as Partial<ShiftTimerState> | number;
    if (typeof parsed === 'number') {
      return Number.isFinite(parsed) && parsed > 0
        ? { startedAt: parsed, accumulatedSeconds: 0, isPaused: false }
        : EMPTY_SHIFT_TIMER_STATE;
    }
    if (!parsed || typeof parsed !== 'object') return EMPTY_SHIFT_TIMER_STATE;

    const startedAt =
      typeof parsed.startedAt === 'number' &&
      Number.isFinite(parsed.startedAt) &&
      parsed.startedAt > 0
        ? parsed.startedAt
        : null;
    const accumulatedSeconds =
      typeof parsed.accumulatedSeconds === 'number' &&
      Number.isFinite(parsed.accumulatedSeconds) &&
      parsed.accumulatedSeconds >= 0
        ? Math.floor(parsed.accumulatedSeconds)
        : 0;
    const isPaused = Boolean(parsed.isPaused) && startedAt === null && accumulatedSeconds > 0;
    const sourcePreOrderId =
      typeof parsed.sourcePreOrderId === 'string' && parsed.sourcePreOrderId.trim()
        ? parsed.sourcePreOrderId.trim()
        : undefined;

    if (startedAt === null && accumulatedSeconds === 0 && !isPaused && !sourcePreOrderId) {
      return EMPTY_SHIFT_TIMER_STATE;
    }

    return {
      startedAt,
      accumulatedSeconds,
      isPaused,
      ...(sourcePreOrderId ? { sourcePreOrderId } : {}),
    };
  } catch {
    return EMPTY_SHIFT_TIMER_STATE;
  }
}

export function saveShiftTimerState(timer: ShiftTimerState): void {
  try {
    const hasData =
      timer.startedAt !== null ||
      timer.accumulatedSeconds > 0 ||
      timer.isPaused ||
      Boolean(timer.sourcePreOrderId);
    if (!hasData) {
      localStorage.removeItem(SHIFT_TIMER_STORAGE_KEY);
      return;
    }
    localStorage.setItem(SHIFT_TIMER_STORAGE_KEY, JSON.stringify(timer));
  } catch {
    // Ignore storage quota errors silently
  }
}

function isIdleDefaultDraft(
  draft: CalculatorState,
  defaults: CalculatorState
): boolean {
  return (
    !draft.sourcePreOrderId &&
    !draft.address.trim() &&
    !draft.source.trim() &&
    !draft.orderComment.trim() &&
    draft.hourlyEnabled === defaults.hourlyEnabled &&
    draft.hourlyLoadersCount === defaults.hourlyLoadersCount &&
    draft.hours === defaults.hours &&
    draft.minutes === defaults.minutes &&
    !draft.hourlyIndividualEnabled &&
    !draft.walkUpEnabled &&
    !draft.hourlyHeavyEnabled &&
    draft.hourlyTips === 0 &&
    !draft.materialsEnabled &&
    !draft.roofingEnabled &&
    !draft.heavyEnabled &&
    !draft.doubleRateEnabled &&
    !draft.suburbEnabled
  );
}

export function loadCalculatorDraft(
  tariffs: TariffSettings,
  timerActive = false
): CalculatorState {
  const defaults = createInitialCalculatorState(tariffs);
  try {
    const raw = localStorage.getItem(ACTIVE_CALC_DRAFT_STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<CalculatorState>;
    if (!parsed || typeof parsed !== 'object') return defaults;

    const merged: CalculatorState = {
      ...defaults,
      ...parsed,
      selectedDate:
        typeof parsed.selectedDate === 'string' &&
        /^\d{4}-\d{2}-\d{2}$/.test(parsed.selectedDate)
          ? parsed.selectedDate
          : defaults.selectedDate,
      hourlyMemberDurations: Array.isArray(parsed.hourlyMemberDurations) &&
        parsed.hourlyMemberDurations.length > 0
        ? parsed.hourlyMemberDurations.map((d) => ({
            hours: typeof d?.hours === 'number' && Number.isFinite(d.hours) ? d.hours : 1,
            minutes: typeof d?.minutes === 'number' && Number.isFinite(d.minutes) ? d.minutes : 0,
          }))
        : defaults.hourlyMemberDurations,
      bags30: parsed.bags30 && typeof parsed.bags30 === 'object'
        ? {
            price: typeof parsed.bags30.price === 'number' ? parsed.bags30.price : 0,
            qty: typeof parsed.bags30.qty === 'number' ? parsed.bags30.qty : 0,
          }
        : defaults.bags30,
      bags40: parsed.bags40 && typeof parsed.bags40 === 'object'
        ? {
            price: typeof parsed.bags40.price === 'number' ? parsed.bags40.price : 0,
            qty: typeof parsed.bags40.qty === 'number' ? parsed.bags40.qty : 0,
          }
        : defaults.bags40,
      drywall: parsed.drywall && typeof parsed.drywall === 'object'
        ? {
            price: typeof parsed.drywall.price === 'number' ? parsed.drywall.price : 0,
            qty: typeof parsed.drywall.qty === 'number' ? parsed.drywall.qty : 0,
          }
        : defaults.drywall,
      heavyItems: Array.isArray(parsed.heavyItems)
        ? parsed.heavyItems.filter(
            (item) => item && typeof item.id === 'string'
          )
        : defaults.heavyItems,
      address: typeof parsed.address === 'string' ? parsed.address : '',
      source: typeof parsed.source === 'string' ? parsed.source : '',
      orderComment: typeof parsed.orderComment === 'string' ? parsed.orderComment : '',
      sourcePreOrderId:
        typeof parsed.sourcePreOrderId === 'string' && parsed.sourcePreOrderId.trim()
          ? parsed.sourcePreOrderId.trim()
          : undefined,
    };

    if (!timerActive && isIdleDefaultDraft(merged, defaults)) {
      merged.selectedDate = getTodayLocalISO();
    }

    return merged;
  } catch {
    return defaults;
  }
}

export function saveCalculatorDraft(state: CalculatorState): void {
  try {
    localStorage.setItem(ACTIVE_CALC_DRAFT_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors silently
  }
}

export function clearCalculatorDraft(): void {
  try {
    localStorage.removeItem(ACTIVE_CALC_DRAFT_STORAGE_KEY);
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
