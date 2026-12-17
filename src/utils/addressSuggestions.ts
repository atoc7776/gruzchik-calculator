import { IncomeEntry, Preorder } from '../types/calculator';

/**
 * Normalizes an address string for case- and diacritic-insensitive matching/dedup.
 * Handles Romanian diacritics (ș/ş, ț/ţ, ă, â, î) and Russian ё cleanly.
 */
export function normalizeAddressKey(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[șş]/g, 's')
    .replace(/[țţ]/g, 't')
    .replace(/ё/g, 'е')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ');
}

/**
 * Collects unique saved addresses from income entries and preorders,
 * newest first, excluding any suppressed/deleted typo keys.
 */
export function buildAddressSuggestions(
  entries: IncomeEntry[],
  preorders: Preorder[],
  suppressedKeys: string[]
): string[] {
  const suppressedSet = new Set(suppressedKeys.map(normalizeAddressKey));
  const seen = new Set<string>();
  const suggestions: string[] = [];

  const sortedEntries = [...entries].sort((a, b) =>
    b.createdAt.localeCompare(a.createdAt)
  );
  const sortedPreorders = [...preorders].sort((a, b) =>
    b.createdAt.localeCompare(a.createdAt)
  );

  const addCandidate = (raw?: string) => {
    if (!raw) return;
    const trimmed = raw.trim();
    if (!trimmed) return;
    const key = normalizeAddressKey(trimmed);
    if (!key || suppressedSet.has(key) || seen.has(key)) return;
    seen.add(key);
    suggestions.push(trimmed);
  };

  for (const e of sortedEntries) {
    addCandidate(e.address);
  }
  for (const p of sortedPreorders) {
    addCandidate(p.address);
  }

  return suggestions;
}

/**
 * Filters address suggestions by current query, case- and diacritic-insensitively.
 */
export function filterAddressSuggestions(
  suggestions: string[],
  query: string,
  limit = 8
): string[] {
  const normalizedQuery = normalizeAddressKey(query);
  if (!normalizedQuery) {
    return suggestions.slice(0, limit);
  }
  const matches: string[] = [];
  for (const item of suggestions) {
    const itemKey = normalizeAddressKey(item);
    if (itemKey === normalizedQuery) continue;
    if (itemKey.includes(normalizedQuery)) {
      matches.push(item);
      if (matches.length >= limit) break;
    }
  }
  return matches;
}
