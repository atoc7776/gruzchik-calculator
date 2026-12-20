import {
  DEFAULT_CHISINAU_STREETS,
  DEFAULT_CHISINAU_STREETS_LATIN,
} from '../data/chisinauStreets';
import { AppLanguage, IncomeEntry, Preorder } from '../types/calculator';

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

const CYRILLIC_TO_LATIN_MAP: Record<string, string> = {
  а: 'a',
  б: 'b',
  в: 'v',
  г: 'g',
  д: 'd',
  е: 'e',
  ё: 'e',
  ж: 'j',
  з: 'z',
  и: 'i',
  й: 'i',
  к: 'c',
  л: 'l',
  м: 'm',
  н: 'n',
  о: 'o',
  п: 'p',
  р: 'r',
  с: 's',
  т: 't',
  у: 'u',
  ф: 'f',
  х: 'h',
  ц: 't',
  ч: 'c',
  ш: 's',
  щ: 's',
  ъ: '',
  ы: 'i',
  ь: '',
  э: 'e',
  ю: 'iu',
  я: 'ia',
};

/**
 * Phonetic cross-script key allowing Latin queries (e.g. "dacia", "alba", "creanga")
 * to match Cyrillic street names ("Дачия", "Алба Юлия", "Ион Крянгэ") and vice versa.
 */
export function toPhoneticSearchKey(raw: string): string {
  const base = normalizeAddressKey(raw)
    .replace(/k/g, 'c')
    .replace(/q/g, 'c')
    .replace(/w/g, 'v')
    .replace(/y/g, 'i')
    .replace(/ch/g, 'c')
    .replace(/sh/g, 's')
    .replace(/tz/g, 't')
    .replace(/ts/g, 't')
    .replace(/([бвгджзклмнпрстфхцчшщ])э/g, '$1a')
    .replace(/я/g, 'ia')
    .replace(/ю/g, 'iu');

  let out = '';
  for (const ch of base) {
    out += CYRILLIC_TO_LATIN_MAP[ch] ?? ch;
  }
  return out
    .replace(/ea/g, 'ia')
    .replace(/i+/g, 'i')
    .replace(/\s+/g, ' ');
}

function hasWordPrefix(text: string, query: string): boolean {
  if (text.startsWith(query)) return true;
  return (
    text.includes(` ${query}`) ||
    text.includes(`-${query}`) ||
    text.includes(`.${query}`)
  );
}

/**
 * Collects unique address suggestions:
 * 1) Recently saved / entered user addresses (entries, preorders, customAddresses), newest first
 * 2) Built-in Chișinău streets directory
 * Excludes any suppressed/deleted keys.
 */
export function buildAddressSuggestions(
  entries: IncomeEntry[],
  preorders: Preorder[],
  suppressedKeys: string[],
  customAddresses: string[] = [],
  lang: AppLanguage = 'ru'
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

  for (const addr of customAddresses) {
    addCandidate(addr);
  }
  for (const e of sortedEntries) {
    addCandidate(e.address);
  }
  for (const p of sortedPreorders) {
    addCandidate(p.address);
  }

  const orderedDirectories =
    lang === 'ro'
      ? [DEFAULT_CHISINAU_STREETS_LATIN, DEFAULT_CHISINAU_STREETS]
      : [DEFAULT_CHISINAU_STREETS, DEFAULT_CHISINAU_STREETS_LATIN];

  for (const directory of orderedDirectories) {
    for (const street of directory) {
      addCandidate(street);
    }
  }

  return suggestions;
}

/**
 * Filters and ranks address suggestions by current query:
 * - Empty query: returns top user-saved + default addresses
 * - Non-empty query: ranks prefix matches first, then word-start matches, then substring matches,
 *   plus cross-script Latin/Cyrillic fallback matches.
 */
export function filterAddressSuggestions(
  suggestions: string[],
  query: string,
  limit = 20
): string[] {
  const normalizedQuery = normalizeAddressKey(query);
  if (!normalizedQuery) {
    return suggestions.slice(0, limit);
  }

  const phoneticQuery = toPhoneticSearchKey(query);
  const tier1Prefix: string[] = [];
  const tier2WordStart: string[] = [];
  const tier3Substring: string[] = [];
  const tier4Phonetic: string[] = [];

  for (const item of suggestions) {
    const itemKey = normalizeAddressKey(item);
    if (itemKey === normalizedQuery) continue;

    if (itemKey.startsWith(normalizedQuery)) {
      tier1Prefix.push(item);
    } else if (hasWordPrefix(itemKey, normalizedQuery)) {
      tier2WordStart.push(item);
    } else if (itemKey.includes(normalizedQuery)) {
      tier3Substring.push(item);
    } else if (phoneticQuery.length >= 2) {
      const itemPhonetic = toPhoneticSearchKey(item);
      if (itemPhonetic.includes(phoneticQuery)) {
        tier4Phonetic.push(item);
      }
    }
  }

  return [
    ...tier1Prefix,
    ...tier2WordStart,
    ...tier3Substring,
    ...tier4Phonetic,
  ].slice(0, limit);
}

/**
 * Builds a free Yandex Maps search URL for an address.
 * Appends Chișinău / Кишинёв if neither city nor Moldova is already mentioned.
 */
export function buildYandexMapsUrl(
  rawAddress: string,
  lang: AppLanguage
): string | null {
  const trimmed = rawAddress.trim();
  if (!trimmed) return null;

  const key = normalizeAddressKey(trimmed);
  const hasLocationContext =
    key.includes('кишинев') ||
    key.includes('chisinau') ||
    key.includes('молдова') ||
    key.includes('moldova');

  const query = hasLocationContext
    ? trimmed
    : `${trimmed}, ${lang === 'ro' ? 'Chișinău' : 'Кишинёв'}`;

  return `https://yandex.ru/maps/?text=${encodeURIComponent(query)}`;
}

