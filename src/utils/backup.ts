import { IncomeEntry, TariffSettings } from '../types/calculator';
import { getTodayLocalISO } from './calculations';

const LAST_BACKUP_STORAGE_KEY = 'gruzchik_last_backup_v1';

export interface BackupPayload {
  app: string;
  version: number;
  exportedAt: string;
  tariffs?: TariffSettings;
  incomeEntries: IncomeEntry[];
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
  tariffs: TariffSettings
): { filename: string; content: string; blob: Blob } {
  const payload: BackupPayload = {
    app: 'tyazhelyj-podschet',
    version: 1,
    exportedAt: new Date().toISOString(),
    tariffs,
    incomeEntries: entries,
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
  tariffs: TariffSettings
): string {
  const { filename, blob } = buildBackupJson(entries, tariffs);
  triggerDownload(blob, filename);
  const now = new Date().toISOString();
  saveLastBackupDate(now);
  return now;
}

export function canShareBackupFile(): boolean {
  try {
    if (typeof navigator === 'undefined' || !navigator.share || !navigator.canShare) {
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
  tariffs: TariffSettings
): Promise<{ shared: boolean; timestamp: string }> {
  const { filename, content } = buildBackupJson(entries, tariffs);
  const file = new File([content], filename, { type: 'application/json' });

  if (
    typeof navigator !== 'undefined' &&
    navigator.share &&
    navigator.canShare?.({ files: [file] })
  ) {
    await navigator.share({
      title: 'Резервная копия — Тяжелый подсчёт',
      text: 'Резервная копия дневника доходов и тарифов',
      files: [file],
    });
    const now = new Date().toISOString();
    saveLastBackupDate(now);
    return { shared: true, timestamp: now };
  }

  const timestamp = downloadBackupFile(entries, tariffs);
  return { shared: false, timestamp };
}

function escapeCsvCell(value: string): string {
  const clean = value.replace(/"/g, '""');
  return `"${clean}"`;
}

export function downloadIncomeCSV(entries: IncomeEntry[]): void {
  const sorted = [...entries].sort((a, b) => b.date.localeCompare(a.date));
  const header = ['Дата', 'Описание работ', 'Моя доля (лей)', 'Сумма заказа (лей)'];
  const rows = sorted.map((e) => [
    e.date,
    escapeCsvCell(e.summary || 'Заказ'),
    String(e.amount),
    e.orderTotal ? String(e.orderTotal) : '',
  ]);
  const csvBody = [header.join(';'), ...rows.map((r) => r.join(';'))].join('\r\n');
  const blob = new Blob(['\uFEFF' + csvBody], {
    type: 'text/csv;charset=utf-8;',
  });
  triggerDownload(blob, `dohod-${getTodayLocalISO()}.csv`);
}

export interface ParsedBackup {
  entries: IncomeEntry[];
  tariffs?: TariffSettings;
}

export function parseBackupText(rawText: string): ParsedBackup {
  const parsed = JSON.parse(rawText);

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
          id:
            typeof rec.id === 'string' && rec.id
              ? rec.id
              : `${rec.date}-${rec.amount}-${Math.random().toString(36).slice(2, 7)}`,
          date: rec.date,
          amount: Math.round(rec.amount),
          orderTotal:
            typeof rec.orderTotal === 'number' ? Math.round(rec.orderTotal) : undefined,
          summary: typeof rec.summary === 'string' ? rec.summary : 'Заказ',
          createdAt:
            typeof rec.createdAt === 'string'
              ? rec.createdAt
              : new Date().toISOString(),
        });
      }
    }
    return valid;
  };

  if (Array.isArray(parsed)) {
    const entries = normalizeEntries(parsed);
    if (entries.length === 0) {
      throw new Error('Файл не содержит записей дохода');
    }
    return { entries };
  }

  if (parsed && typeof parsed === 'object' && Array.isArray(parsed.incomeEntries)) {
    const entries = normalizeEntries(parsed.incomeEntries);
    const tariffs =
      parsed.tariffs && typeof parsed.tariffs === 'object'
        ? (parsed.tariffs as TariffSettings)
        : undefined;
    return { entries, tariffs };
  }

  throw new Error('Неверный формат файла резервной копии');
}
