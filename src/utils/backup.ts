import {
  AppLanguage,
  IncomeEntry,
  Preorder,
  TariffSettings,
} from '../types/calculator';
import { formatIncomeEntrySummary, getTodayLocalISO } from './calculations';
import { getCurrency, tr } from './i18n';

const LAST_BACKUP_STORAGE_KEY = 'gruzchik_last_backup_v1';
const NEW_ENTRIES_SINCE_BACKUP_KEY = 'gruzchik_new_entries_since_backup_v1';
const BACKUP_SNOOZE_AT_KEY = 'gruzchik_backup_snooze_at_v1';

export interface BackupPayload {
  app: string;
  version: number;
  exportedAt: string;
  tariffs?: TariffSettings;
  incomeEntries: IncomeEntry[];
  preorders?: Preorder[];
  sourceTags?: string[];
  suppressedAddresses?: string[];
}

export function loadLastBackupDate(): string | null {
  try {
    return localStorage.getItem(LAST_BACKUP_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function saveLastBackupDate(isoTimestamp: string): void {
  try {
    localStorage.setItem(LAST_BACKUP_STORAGE_KEY, isoTimestamp);
  } catch {
    // Ignore quota errors
  }
}

export function loadNewEntriesSinceBackup(): number {
  try {
    const raw = localStorage.getItem(NEW_ENTRIES_SINCE_BACKUP_KEY);
    const parsed = raw ? Number(raw) : 0;
    return Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : 0;
  } catch {
    return 0;
  }
}

export function incrementNewEntriesSinceBackup(delta = 1): number {
  const next = Math.max(0, loadNewEntriesSinceBackup() + delta);
  try {
    localStorage.setItem(NEW_ENTRIES_SINCE_BACKUP_KEY, String(next));
  } catch {
    // Ignore quota errors
  }
  return next;
}

export function resetNewEntriesSinceBackup(): void {
  try {
    localStorage.setItem(NEW_ENTRIES_SINCE_BACKUP_KEY, '0');
    localStorage.setItem(BACKUP_SNOOZE_AT_KEY, '0');
  } catch {
    // Ignore quota errors
  }
}

export function loadBackupSnoozeAt(): number {
  try {
    const raw = localStorage.getItem(BACKUP_SNOOZE_AT_KEY);
    const parsed = raw ? Number(raw) : 0;
    return Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : 0;
  } catch {
    return 0;
  }
}

export function snoozeBackupReminder(): number {
  const current = loadNewEntriesSinceBackup();
  try {
    localStorage.setItem(BACKUP_SNOOZE_AT_KEY, String(current));
  } catch {
    // Ignore quota errors
  }
  return current;
}

export async function requestPersistentStorage(): Promise<void> {
  try {
    if (
      typeof navigator !== 'undefined' &&
      navigator.storage &&
      typeof navigator.storage.persist === 'function'
    ) {
      const already = await navigator.storage.persisted?.();
      if (!already) {
        await navigator.storage.persist();
      }
    }
  } catch {
    // Ignore unsupported environments
  }
}

export function buildBackupJson(
  entries: IncomeEntry[],
  tariffs: TariffSettings,
  preorders?: Preorder[],
  sourceTags?: string[],
  suppressedAddresses?: string[]
): { filename: string; content: string; blob: Blob } {
  const payload: BackupPayload = {
    app: 'tyazhelyj-podschet',
    version: 3,
    exportedAt: new Date().toISOString(),
    tariffs,
    incomeEntries: entries,
    ...(preorders && preorders.length > 0 ? { preorders } : {}),
    ...(sourceTags && sourceTags.length > 0 ? { sourceTags } : {}),
    ...(suppressedAddresses && suppressedAddresses.length > 0
      ? { suppressedAddresses }
      : {}),
  };
  const content = JSON.stringify(payload, null, 2);
  const filename = `tyazhelyj-podschet-backup-${getTodayLocalISO()}.json`;
  const blob = new Blob([content], { type: 'application/json' });
  return { filename, content, blob };
}

function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function downloadBackupFile(
  entries: IncomeEntry[],
  tariffs: TariffSettings,
  preorders?: Preorder[],
  sourceTags?: string[],
  suppressedAddresses?: string[]
): string {
  const { filename, blob } = buildBackupJson(
    entries,
    tariffs,
    preorders,
    sourceTags,
    suppressedAddresses
  );
  triggerDownload(blob, filename);
  const now = new Date().toISOString();
  saveLastBackupDate(now);
  resetNewEntriesSinceBackup();
  return now;
}

export function canShareBackupFile(): boolean {
  try {
    if (
      typeof navigator === 'undefined' ||
      !navigator.share ||
      !navigator.canShare
    ) {
      return false;
    }
    const testFile = new File(['{}'], 'test.json', {
      type: 'application/json',
    });
    return navigator.canShare({ files: [testFile] });
  } catch {
    return false;
  }
}

export async function shareOrDownloadBackup(
  entries: IncomeEntry[],
  tariffs: TariffSettings,
  lang: AppLanguage = 'ru',
  preorders?: Preorder[],
  sourceTags?: string[],
  suppressedAddresses?: string[]
): Promise<{ shared: boolean; timestamp: string }> {
  const { filename, content } = buildBackupJson(
    entries,
    tariffs,
    preorders,
    sourceTags,
    suppressedAddresses
  );
  const file = new File([content], filename, { type: 'application/json' });

  if (
    typeof navigator !== 'undefined' &&
    navigator.share &&
    navigator.canShare?.({ files: [file] })
  ) {
    await navigator.share({
      title: tr(
        lang,
        'Резервная копия — Тяжёлый подсчёт',
        'Copie de rezervă — Calcul Greu'
      ),
      text: tr(
        lang,
        'Резервная копия дневника доходов и тарифов',
        'Copie de rezervă a jurnalului de venituri și tarifelor'
      ),
      files: [file],
    });
    const now = new Date().toISOString();
    saveLastBackupDate(now);
    resetNewEntriesSinceBackup();
    return { shared: true, timestamp: now };
  }

  const timestamp = downloadBackupFile(
    entries,
    tariffs,
    preorders,
    sourceTags,
    suppressedAddresses
  );
  return { shared: false, timestamp };
}

function escapeCsvCell(value: string): string {
  const clean = value.replace(/"/g, '""');
  return `"${clean}"`;
}

export function downloadIncomeCSV(
  entries: IncomeEntry[],
  lang: AppLanguage = 'ru'
): string {
  const cur = getCurrency(lang);
  const sorted = [...entries].sort((a, b) => b.date.localeCompare(a.date));
  const header = [
    tr(lang, 'Дата', 'Data'),
    tr(lang, 'Описание работ', 'Descrierea lucrărilor'),
    tr(lang, `Моя доля (${cur})`, `Partea mea (${cur})`),
    tr(lang, `Сумма заказа (${cur})`, `Total comandă (${cur})`),
    tr(lang, 'Адрес', 'Adresă'),
    tr(lang, 'От кого / источник', 'De la cine / sursă'),
    tr(lang, 'Заметка', 'Notă'),
  ];
  const rows = sorted.map((e) => [
    e.date,
    escapeCsvCell(
      formatIncomeEntrySummary(e, lang) || tr(lang, 'Заказ', 'Comandă')
    ),
    String(e.amount),
    e.orderTotal ? String(e.orderTotal) : '',
    escapeCsvCell(e.address?.trim() || ''),
    escapeCsvCell(e.source?.trim() || ''),
    escapeCsvCell(e.orderComment?.trim() || ''),
  ]);
  const csvBody = [header.join(';'), ...rows.map((r) => r.join(';'))].join(
    '\r\n'
  );
  const blob = new Blob(['\uFEFF' + csvBody], {
    type: 'text/csv;charset=utf-8;',
  });
  triggerDownload(blob, `dohod-${getTodayLocalISO()}.csv`);
  const now = new Date().toISOString();
  saveLastBackupDate(now);
  resetNewEntriesSinceBackup();
  return now;
}

export interface ParsedBackup {
  entries: IncomeEntry[];
  tariffs?: TariffSettings;
  preorders?: Preorder[];
  sourceTags?: string[];
  suppressedAddresses?: string[];
  format: 'json' | 'csv';
}

function normalizeDateToken(raw: string): string | null {
  const trimmed = raw.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;
  const ruMatch = trimmed.match(/^(\d{2})\.(\d{2})\.(\d{4})$/);
  if (ruMatch) {
    return `${ruMatch[3]}-${ruMatch[2]}-${ruMatch[1]}`;
  }
  const slashMatch = trimmed.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (slashMatch) {
    return `${slashMatch[3]}-${slashMatch[2]}-${slashMatch[1]}`;
  }
  return null;
}

function parseMoneyToken(raw: string | undefined): number | null {
  if (!raw) return null;
  const cleaned = raw
    .replace(/\u00a0/g, '')
    .replace(/\s+/g, '')
    .replace(/,/g, '.')
    .replace(/[^\d.-]/g, '');
  if (!cleaned) return null;
  const num = Number(cleaned);
  return Number.isFinite(num) ? Math.round(num) : null;
}

function parseCsvRows(text: string, delimiter: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const next = text[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        field += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      row.push(field);
      field = '';
    } else if (ch === '\r' && next === '\n') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
      i++;
    } else if (ch === '\n' || ch === '\r') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }
  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  return rows.filter((r) => r.some((cell) => cell.trim() !== ''));
}

function parseCsvBackupText(rawText: string, lang: AppLanguage): ParsedBackup {
  const clean = rawText.replace(/^\uFEFF/, '').trim();
  const firstLine = clean.split(/\r?\n/)[0] || '';
  const semiCount = (firstLine.match(/;/g) || []).length;
  const commaCount = (firstLine.match(/,/g) || []).length;
  const delimiter = semiCount >= commaCount ? ';' : ',';

  const rows = parseCsvRows(clean, delimiter);
  if (rows.length === 0) {
    throw new Error(
      tr(
        lang,
        'CSV-файл пуст или не содержит записей',
        'Fișierul CSV este gol sau nu conține înregistrări'
      )
    );
  }

  let dateIdx = 0;
  let summaryIdx = 1;
  let amountIdx = 2;
  let totalIdx = 3;
  let addressIdx = -1;
  let sourceIdx = -1;
  let commentIdx = -1;
  let startRow = 0;

  const headerLower = rows[0].map((c) => c.trim().toLowerCase());
  const looksLikeHeader =
    !normalizeDateToken(rows[0][0] || '') &&
    headerLower.some(
      (h) =>
        h.includes('дата') ||
        h.includes('data') ||
        h.includes('доля') ||
        h.includes('сумма') ||
        h.includes('suma') ||
        h.includes('partea') ||
        h.includes('опис') ||
        h.includes('descrier')
    );

  if (looksLikeHeader) {
    startRow = 1;
    const foundDate = headerLower.findIndex(
      (h) => h.includes('дата') || h === 'data' || h.includes('date')
    );
    const foundSummary = headerLower.findIndex(
      (h) =>
        h.includes('опис') || h.includes('descrier') || h.includes('summary')
    );
    const foundTotal = headerLower.findIndex(
      (h) => h.includes('сумма заказа') || h.includes('total')
    );
    const foundAmount = headerLower.findIndex(
      (h, idx) =>
        idx !== foundTotal &&
        (h.includes('доля') ||
          h.includes('partea') ||
          h.includes('заработ') ||
          h.includes('venit') ||
          h.includes('сумма') ||
          h.includes('suma') ||
          h.includes('amount'))
    );
    const foundAddress = headerLower.findIndex(
      (h) => h.includes('адрес') || h.includes('adres') || h.includes('address')
    );
    const foundSource = headerLower.findIndex(
      (h) =>
        h.includes('от кого') ||
        h.includes('источник') ||
        h.includes('surs') ||
        h.includes('source')
    );
    const foundComment = headerLower.findIndex(
      (h) =>
        h.includes('замет') ||
        h === 'notă' ||
        h === 'nota' ||
        h.includes('comment') ||
        h.includes('note')
    );
    if (foundDate >= 0) dateIdx = foundDate;
    if (foundSummary >= 0) summaryIdx = foundSummary;
    if (foundAmount >= 0) amountIdx = foundAmount;
    if (foundTotal >= 0) totalIdx = foundTotal;
    if (foundAddress >= 0) addressIdx = foundAddress;
    if (foundSource >= 0) sourceIdx = foundSource;
    if (foundComment >= 0) commentIdx = foundComment;
  }

  const entries: IncomeEntry[] = [];
  for (let i = startRow; i < rows.length; i++) {
    const r = rows[i];
    const isoDate = normalizeDateToken(r[dateIdx] || '');
    const amount = parseMoneyToken(r[amountIdx]);
    if (!isoDate || amount === null || amount <= 0) continue;

    const summaryRaw = (r[summaryIdx] || '').trim();
    const orderTotal = parseMoneyToken(r[totalIdx]);
    const addressRaw = addressIdx >= 0 ? (r[addressIdx] || '').trim() : '';
    const sourceRaw = sourceIdx >= 0 ? (r[sourceIdx] || '').trim() : '';
    const commentRaw = commentIdx >= 0 ? (r[commentIdx] || '').trim() : '';

    entries.push({
      id: `csv-${isoDate}-${amount}-${i}-${Math.random().toString(36).slice(2, 6)}`,
      date: isoDate,
      amount,
      ...(orderTotal !== null && orderTotal > 0 ? { orderTotal } : {}),
      summary: summaryRaw || tr(lang, 'Запись из CSV', 'Importat din CSV'),
      ...(addressRaw ? { address: addressRaw } : {}),
      ...(sourceRaw ? { source: sourceRaw } : {}),
      ...(commentRaw ? { orderComment: commentRaw } : {}),
      createdAt: `${isoDate}T12:00:00.000Z`,
    });
  }

  if (entries.length === 0) {
    throw new Error(
      tr(
        lang,
        'Не удалось распознать записи дохода в CSV-файле',
        'Nu s-au putut recunoaște înregistrările de venit din fișierul CSV'
      )
    );
  }

  return { entries, format: 'csv' };
}

export function parseBackupText(
  rawText: string,
  lang: AppLanguage = 'ru',
  fileName?: string
): ParsedBackup {
  const cleanText = rawText.replace(/^\uFEFF/, '').trim();
  const isLikelyCsv =
    fileName?.toLowerCase().endsWith('.csv') ||
    (!cleanText.startsWith('{') && !cleanText.startsWith('['));

  if (isLikelyCsv) {
    return parseCsvBackupText(cleanText, lang);
  }

  const parsed = JSON.parse(cleanText);

  const normalizeEntries = (list: unknown): IncomeEntry[] => {
    if (!Array.isArray(list)) return [];
    const valid: IncomeEntry[] = [];
    for (const item of list) {
      if (
        item &&
        typeof item === 'object' &&
        typeof (item as IncomeEntry).date === 'string' &&
        typeof (item as IncomeEntry).amount === 'number' &&
        Number.isFinite((item as IncomeEntry).amount)
      ) {
        const rec = item as IncomeEntry;
        valid.push({
          ...rec,
          id:
            typeof rec.id === 'string' && rec.id
              ? rec.id
              : `${rec.date}-${rec.amount}-${Math.random().toString(36).slice(2, 7)}`,
          date: rec.date,
          amount: Math.round(rec.amount),
          orderTotal:
            typeof rec.orderTotal === 'number'
              ? Math.round(rec.orderTotal)
              : undefined,
          summary:
            typeof rec.summary === 'string'
              ? rec.summary
              : tr(lang, 'Заказ', 'Comandă'),
          createdAt:
            typeof rec.createdAt === 'string'
              ? rec.createdAt
              : new Date().toISOString(),
        });
      }
    }
    return valid;
  };

  const normalizePreorders = (list: unknown): Preorder[] | undefined => {
    if (!Array.isArray(list)) return undefined;
    const valid: Preorder[] = [];
    for (const item of list) {
      if (
        item &&
        typeof item === 'object' &&
        typeof (item as Preorder).orderDate === 'string' &&
        typeof (item as Preorder).orderTime === 'string'
      ) {
        const rec = item as Preorder;
        valid.push({
          id:
            typeof rec.id === 'string' && rec.id
              ? rec.id
              : `pre-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          orderDate: rec.orderDate,
          orderTime: rec.orderTime,
          ...(typeof rec.alarmTime === 'string' && rec.alarmTime
            ? { alarmTime: rec.alarmTime }
            : {}),
          address: typeof rec.address === 'string' ? rec.address : '',
          ...(typeof rec.source === 'string' && rec.source.trim()
            ? { source: rec.source.trim().slice(0, 100) }
            : {}),
          ...(typeof rec.comment === 'string' && rec.comment
            ? { comment: rec.comment }
            : {}),
          createdAt:
            typeof rec.createdAt === 'string'
              ? rec.createdAt
              : new Date().toISOString(),
        });
      }
    }
    return valid.length > 0 ? valid : undefined;
  };

  if (Array.isArray(parsed)) {
    const entries = normalizeEntries(parsed);
    if (entries.length === 0) {
      throw new Error(
        tr(
          lang,
          'Файл не содержит записей дохода',
          'Fișierul nu conține înregistrări de venit'
        )
      );
    }
    return { entries, format: 'json' };
  }

  if (
    parsed &&
    typeof parsed === 'object' &&
    Array.isArray(parsed.incomeEntries)
  ) {
    const entries = normalizeEntries(parsed.incomeEntries);
    const tariffs =
      parsed.tariffs && typeof parsed.tariffs === 'object'
        ? (parsed.tariffs as TariffSettings)
        : undefined;
    const preorders = normalizePreorders(parsed.preorders);
    const sourceTags = Array.isArray(parsed.sourceTags)
      ? parsed.sourceTags.filter(
          (t: unknown): t is string => typeof t === 'string'
        )
      : undefined;
    const suppressedAddresses = Array.isArray(parsed.suppressedAddresses)
      ? parsed.suppressedAddresses.filter(
          (t: unknown): t is string => typeof t === 'string'
        )
      : undefined;
    return {
      entries,
      tariffs,
      preorders,
      sourceTags,
      suppressedAddresses,
      format: 'json',
    };
  }

  throw new Error(
    tr(
      lang,
      'Неверный формат файла резервной копии',
      'Format invalid al fișierului de rezervă'
    )
  );
}
