import React, { useMemo, useRef, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { User } from 'firebase/auth';
import {
  AlertTriangle,
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  Cloud,
  CloudOff,
  Download,
  FileSpreadsheet,
  LogOut,
  MapPin,
  Pencil,
  Plus,
  RefreshCw,
  Share2,
  ShieldCheck,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  AppLanguage,
  IncomeEntry,
  MapProvider,
  Preorder,
  TariffSettings,
} from '../types/calculator';
import { EditIncomeEntryModal } from './EditIncomeEntryModal';
import {
  canShareBackupFile,
  downloadBackupFile,
  downloadIncomeCSV,
  loadLastBackupDate,
  ParsedBackup,
  parseBackupText,
  shareOrDownloadBackup,
} from '../utils/backup';
import {
  formatDateRU,
  formatIncomeEntrySummary,
  formatMoney,
  getTodayLocalISO,
} from '../utils/calculations';
import {
  getCurrency,
  MONTH_NAMES_BY_LANG,
  MONTH_SHORT_BY_LANG,
  tr,
  WEEKDAYS_BY_LANG,
} from '../utils/i18n';
import { buildMapUrl, extractAddressFromComment } from '../utils/maps';

interface IncomeDiaryViewProps {
  lang: AppLanguage;
  entries: IncomeEntry[];
  preorders: Preorder[];
  tariffs: TariffSettings;
  mapProvider: MapProvider;
  user: User | null;
  authReady: boolean;
  authError: string | null;
  syncStatus: 'idle' | 'syncing' | 'synced' | 'error';
  newEntriesSinceBackup: number;
  backupSnoozeAt: number;
  onBackupCompleted: () => void;
  onSnoozeBackupReminder: () => void;
  onSignInGoogle: () => void;
  onSignOutGoogle: () => void;
  onManualSync: () => void;
  onAddEntry: (entry: Omit<IncomeEntry, 'id' | 'createdAt'>) => void;
  onUpdateEntry: (updated: IncomeEntry) => void;
  onDeleteEntry: (id: string) => void;
  onImportBackup: (
    entries: IncomeEntry[],
    tariffs: TariffSettings | undefined,
    mode: 'merge' | 'replace',
    preorders?: Preorder[]
  ) => void;
  onNotify: (message: string) => void;
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function parseISODateUTC(iso: string): number {
  const [y, m, d] = iso.split('-').map(Number);
  return Date.UTC(y, m - 1, d);
}

function diffDaysInclusive(startISO: string, endISO: string): number {
  const diff = Math.round(
    (parseISODateUTC(endISO) - parseISODateUTC(startISO)) / 86400000
  );
  return Math.max(1, diff + 1);
}

export const IncomeDiaryView: React.FC<IncomeDiaryViewProps> = ({
  lang,
  entries,
  preorders,
  tariffs,
  mapProvider,
  user,
  authReady,
  authError,
  syncStatus,
  newEntriesSinceBackup,
  backupSnoozeAt,
  onBackupCompleted,
  onSnoozeBackupReminder,
  onSignInGoogle,
  onSignOutGoogle,
  onManualSync,
  onAddEntry,
  onUpdateEntry,
  onDeleteEntry,
  onImportBackup,
  onNotify,
}) => {
  const cur = getCurrency(lang);
  const personUnit = tr(lang, 'чел.', 'pers.');
  const monthNames = MONTH_NAMES_BY_LANG[lang];
  const monthShort = MONTH_SHORT_BY_LANG[lang];
  const weekdays = WEEKDAYS_BY_LANG[lang];

  const todayISO = getTodayLocalISO();
  const [todayY, todayM] = todayISO.split('-').map(Number);

  const [viewYear, setViewYear] = useState(todayY);
  const [viewMonth, setViewMonth] = useState(todayM - 1); // 0-indexed
  const [selectedDate, setSelectedDate] = useState(todayISO);

  // Manual entry form
  const [showManualForm, setShowManualForm] = useState(false);
  const [manualAmount, setManualAmount] = useState('');
  const [manualSummary, setManualSummary] = useState('');
  const [manualOrderComment, setManualOrderComment] = useState('');

  // Edit modal state
  const [editingEntry, setEditingEntry] = useState<IncomeEntry | null>(null);

  // Backup & Restore state
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const backupSectionRef = useRef<HTMLElement | null>(null);
  const [lastBackupAt, setLastBackupAt] = useState<string | null>(() =>
    loadLastBackupDate()
  );
  const [pendingRestore, setPendingRestore] = useState<ParsedBackup | null>(
    null
  );
  const [restoreError, setRestoreError] = useState<string | null>(null);
  const supportsShareFile = useMemo(() => canShareBackupFile(), []);

  const isGoogleSynced = Boolean(user && syncStatus !== 'error');
  const backupReminderThreshold = isGoogleSynced ? 40 : 10;
  const shouldShowBackupReminder =
    entries.length > 0 &&
    newEntriesSinceBackup >= backupSnoozeAt + backupReminderThreshold;

  // Map date -> entries & totals
  const byDate = useMemo(() => {
    const map = new Map<string, { total: number; items: IncomeEntry[] }>();
    for (const entry of entries) {
      const existing = map.get(entry.date);
      if (existing) {
        existing.total += entry.amount;
        existing.items.push(entry);
      } else {
        map.set(entry.date, { total: entry.amount, items: [entry] });
      }
    }
    return map;
  }, [entries]);

  const monthPrefix = `${viewYear}-${pad2(viewMonth + 1)}`;
  const yearPrefix = `${viewYear}-`;

  const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();

  const earliestAllISO = useMemo(() => {
    let minDate: string | null = null;
    for (const e of entries) {
      if (!minDate || e.date < minDate) {
        minDate = e.date;
      }
    }
    return minDate;
  }, [entries]);

  const monthStats = useMemo(() => {
    let total = 0;
    let count = 0;
    let latestInMonthISO: string | null = null;
    const daysSet = new Set<string>();
    for (const e of entries) {
      if (e.date.startsWith(monthPrefix)) {
        total += e.amount;
        count += 1;
        daysSet.add(e.date);
        if (!latestInMonthISO || e.date > latestInMonthISO) {
          latestInMonthISO = e.date;
        }
      }
    }
    const activeDays = daysSet.size;
    const avgPerOrder = count > 0 ? Math.round(total / count) : 0;

    const monthStartISO = `${viewYear}-${pad2(viewMonth + 1)}-01`;
    const monthEndISO = `${viewYear}-${pad2(viewMonth + 1)}-${pad2(daysInMonth)}`;

    let calendarDays = 0;
    let periodStartISO = monthStartISO;

    if (count > 0) {
      periodStartISO =
        earliestAllISO && earliestAllISO > monthStartISO
          ? earliestAllISO
          : monthStartISO;

      let periodEndISO: string;
      if (monthEndISO < todayISO) {
        periodEndISO = monthEndISO;
      } else if (monthStartISO <= todayISO) {
        periodEndISO =
          latestInMonthISO && latestInMonthISO > todayISO
            ? latestInMonthISO
            : todayISO;
      } else {
        periodEndISO = latestInMonthISO || monthStartISO;
      }

      if (periodEndISO < periodStartISO) {
        periodEndISO = periodStartISO;
      }
      calendarDays = diffDaysInclusive(periodStartISO, periodEndISO);
    }

    const avgPerCalendarDay =
      calendarDays > 0 ? Math.round(total / calendarDays) : 0;

    return {
      total,
      count,
      activeDays,
      avgPerOrder,
      calendarDays,
      periodStartISO,
      avgPerCalendarDay,
    };
  }, [
    entries,
    monthPrefix,
    viewYear,
    viewMonth,
    daysInMonth,
    earliestAllISO,
    todayISO,
  ]);

  const yearStats = useMemo(() => {
    let total = 0;
    let count = 0;
    let latestInYearISO: string | null = null;
    for (const e of entries) {
      if (e.date.startsWith(yearPrefix)) {
        total += e.amount;
        count += 1;
        if (!latestInYearISO || e.date > latestInYearISO) {
          latestInYearISO = e.date;
        }
      }
    }

    const yearStartISO = `${viewYear}-01-01`;
    const yearEndISO = `${viewYear}-12-31`;
    let calendarDays = 0;

    if (count > 0) {
      const periodStartISO =
        earliestAllISO && earliestAllISO > yearStartISO
          ? earliestAllISO
          : yearStartISO;
      let periodEndISO: string;
      if (yearEndISO < todayISO) {
        periodEndISO = yearEndISO;
      } else if (yearStartISO <= todayISO) {
        periodEndISO =
          latestInYearISO && latestInYearISO > todayISO
            ? latestInYearISO
            : todayISO;
      } else {
        periodEndISO = latestInYearISO || yearStartISO;
      }

      if (periodEndISO < periodStartISO) {
        periodEndISO = periodStartISO;
      }
      calendarDays = diffDaysInclusive(periodStartISO, periodEndISO);
    }

    const avgPerCalendarDay =
      calendarDays > 0 ? Math.round(total / calendarDays) : 0;

    return { total, count, calendarDays, avgPerCalendarDay };
  }, [entries, yearPrefix, viewYear, earliestAllISO, todayISO]);

  // Calendar grid (Monday first: Mon=0 .. Sun=6)
  const calendarCells = useMemo(() => {
    const firstDayJS = new Date(viewYear, viewMonth, 1).getDay(); // 0=Sun..6=Sat
    const leadingEmpty = (firstDayJS + 6) % 7;
    const cells: Array<{ day: number | null; iso: string | null }> = [];
    for (let i = 0; i < leadingEmpty; i++) {
      cells.push({ day: null, iso: null });
    }
    for (let d = 1; d <= daysInMonth; d++) {
      cells.push({
        day: d,
        iso: `${viewYear}-${pad2(viewMonth + 1)}-${pad2(d)}`,
      });
    }
    return cells;
  }, [viewYear, viewMonth, daysInMonth]);

  // Daily chart data for selected month
  const dailyChartData = useMemo(() => {
    const data = [];
    for (let d = 1; d <= daysInMonth; d++) {
      const iso = `${viewYear}-${pad2(viewMonth + 1)}-${pad2(d)}`;
      const dayTotal = byDate.get(iso)?.total ?? 0;
      data.push({
        day: String(d),
        iso,
        amount: dayTotal,
      });
    }
    return data;
  }, [daysInMonth, viewYear, viewMonth, byDate]);

  // Monthly chart data for selected year (12 months)
  const monthlyChartData = useMemo(() => {
    const sums = new Array<number>(12).fill(0);
    for (const e of entries) {
      if (e.date.startsWith(yearPrefix)) {
        const monthIdx = parseInt(e.date.slice(5, 7), 10) - 1;
        if (monthIdx >= 0 && monthIdx < 12) {
          sums[monthIdx] += e.amount;
        }
      }
    }
    return monthShort.map((name, idx) => ({
      name,
      monthIndex: idx,
      amount: sums[idx],
    }));
  }, [entries, yearPrefix, monthShort]);

  const selectedDayInfo = byDate.get(selectedDate) ?? { total: 0, items: [] };
  const selectedYearMonthAmount = monthlyChartData[viewMonth]?.amount ?? 0;

  const restorePreviewStats = useMemo(() => {
    if (!pendingRestore) return null;
    const list = pendingRestore.entries;
    if (list.length === 0) {
      return {
        totalAmount: 0,
        minDate: null as string | null,
        maxDate: null as string | null,
        sample: [] as IncomeEntry[],
      };
    }
    let totalAmount = 0;
    let minDate = list[0].date;
    let maxDate = list[0].date;
    for (const item of list) {
      totalAmount += item.amount;
      if (item.date < minDate) minDate = item.date;
      if (item.date > maxDate) maxDate = item.date;
    }
    const sample = [...list]
      .sort((a, b) => b.date.localeCompare(a.date))
      .slice(0, 3);
    return { totalAmount, minDate, maxDate, sample };
  }, [pendingRestore]);

  const handlePrevMonth = () => {
    if (viewMonth === 0) {
      setViewYear((y) => y - 1);
      setViewMonth(11);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    if (viewMonth === 11) {
      setViewYear((y) => y + 1);
      setViewMonth(0);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const handleGoToday = () => {
    setViewYear(todayY);
    setViewMonth(todayM - 1);
    setSelectedDate(todayISO);
  };

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const amt = Math.round(parseFloat(manualAmount) || 0);
    if (amt <= 0) return;
    const trimmedOrderComment = manualOrderComment.trim();
    onAddEntry({
      date: selectedDate,
      amount: amt,
      summary:
        manualSummary.trim() || tr(lang, 'Запись вручную', 'Adăugat manual'),
      ...(trimmedOrderComment ? { orderComment: trimmedOrderComment } : {}),
    });
    setManualAmount('');
    setManualSummary('');
    setManualOrderComment('');
    setShowManualForm(false);
  };

  return (
    <div className="mx-auto max-w-6xl px-3 sm:px-6 pt-4 pb-24 lg:pb-12 space-y-5">
      {/* Top KPI Summary */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <div className="text-xs font-semibold text-slate-500">
            {monthNames[viewMonth]} {viewYear}
          </div>
          <div className="mt-1 font-mono text-2xl sm:text-3xl font-extrabold text-slate-900 tabular-nums">
            {formatMoney(monthStats.total)} {cur}
          </div>
          <div className="mt-1.5 text-xs text-slate-500">
            {tr(
              lang,
              `${monthStats.count} заказ. · ${monthStats.activeDays} раб. дн.${
                monthStats.calendarDays > 0
                  ? ` из ${monthStats.calendarDays} календ.`
                  : ''
              }`,
              `${monthStats.count} comenzi · ${monthStats.activeDays} zile lucr.${
                monthStats.calendarDays > 0
                  ? ` din ${monthStats.calendarDays} calend.`
                  : ''
              }`
            )}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <div className="text-xs font-semibold text-slate-500">
            {tr(
              lang,
              'В среднем в день (календарный)',
              'Media pe zi (calendaristic)'
            )}
          </div>
          <div className="mt-1 font-mono text-2xl sm:text-3xl font-extrabold text-emerald-700 tabular-nums">
            {formatMoney(monthStats.avgPerCalendarDay)} {cur}
          </div>
          <div className="mt-1.5 text-xs text-slate-500">
            {monthStats.calendarDays > 0
              ? tr(
                  lang,
                  `За ${monthStats.calendarDays} календ. дн. (с ${formatDateRU(monthStats.periodStartISO).slice(0, 5)}) · заказ: ${formatMoney(monthStats.avgPerOrder)} ${cur}`,
                  `Pentru ${monthStats.calendarDays} zile calend. (din ${formatDateRU(monthStats.periodStartISO).slice(0, 5)}) · comandă: ${formatMoney(monthStats.avgPerOrder)} ${cur}`
                )
              : tr(
                  lang,
                  'Заказов за этот месяц пока нет',
                  'Nu există comenzi în această lună'
                )}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <div className="text-xs font-semibold text-slate-500">
            {tr(lang, `Итого за ${viewYear} год`, `Total pentru anul ${viewYear}`)}
          </div>
          <div className="mt-1 font-mono text-2xl sm:text-3xl font-extrabold text-slate-900 tabular-nums">
            {formatMoney(yearStats.total)} {cur}
          </div>
          <div className="mt-1.5 text-xs text-slate-500">
            {yearStats.calendarDays > 0
              ? tr(
                  lang,
                  `${yearStats.count} заказ. · в день: ${formatMoney(yearStats.avgPerCalendarDay)} ${cur} (${yearStats.calendarDays} дн.)`,
                  `${yearStats.count} comenzi · pe zi: ${formatMoney(yearStats.avgPerCalendarDay)} ${cur} (${yearStats.calendarDays} zile)`
                )
              : tr(
                  lang,
                  'Всего 0 записей за год',
                  'Total 0 înregistrări pe an'
                )}
          </div>
        </div>
      </div>

      {/* Calendar + Selected Day Details */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Calendar Card */}
        <section className="lg:col-span-7 rounded-2xl border border-slate-200 bg-white p-4">
          <div className="flex items-center justify-between gap-2 pb-4">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handlePrevMonth}
                aria-label={tr(lang, 'Предыдущий месяц', 'Luna precedentă')}
                className="flex h-11 w-11 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-800 hover:bg-slate-100"
              >
                <ChevronLeft className="h-5 w-5" />
              </button>
              <h2 className="min-w-[140px] text-center text-base font-bold text-slate-900">
                {monthNames[viewMonth]} {viewYear}
              </h2>
              <button
                type="button"
                onClick={handleNextMonth}
                aria-label={tr(lang, 'Следующий месяц', 'Luna următoare')}
                className="flex h-11 w-11 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-800 hover:bg-slate-100"
              >
                <ChevronRight className="h-5 w-5" />
              </button>
            </div>

            <button
              type="button"
              onClick={handleGoToday}
              className="min-h-[40px] rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap"
            >
              {tr(lang, 'Сегодня', 'Azi')}
            </button>
          </div>

          <div className="grid grid-cols-7 gap-1 text-center text-xs font-semibold text-slate-400 pb-2">
            {weekdays.map((wd) => (
              <div key={wd}>{wd}</div>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-1">
            {calendarCells.map((cell, idx) => {
              if (!cell.day || !cell.iso) {
                return <div key={`empty-${idx}`} className="h-14 sm:h-16" />;
              }

              const dayData = byDate.get(cell.iso);
              const isSelected = cell.iso === selectedDate;
              const isToday = cell.iso === todayISO;
              const hasIncome = !!dayData && dayData.total > 0;

              return (
                <button
                  key={cell.iso}
                  type="button"
                  onClick={() => setSelectedDate(cell.iso!)}
                  className={`flex h-14 sm:h-16 flex-col items-center justify-between rounded-xl p-1.5 transition-colors ${
                    isSelected
                      ? 'bg-slate-900 text-white'
                      : hasIncome
                        ? 'bg-emerald-50 text-slate-900 hover:bg-emerald-100/80'
                        : 'bg-slate-50/60 text-slate-700 hover:bg-slate-100'
                  } ${isToday && !isSelected ? 'ring-1 ring-amber-600' : ''}`}
                >
                  <span
                    className={`text-xs font-bold ${
                      isSelected
                        ? 'text-white'
                        : isToday
                          ? 'text-amber-700'
                          : 'text-slate-700'
                    }`}
                  >
                    {cell.day}
                  </span>

                  {hasIncome ? (
                    <span
                      className={`font-mono text-[10px] sm:text-[11px] font-bold tabular-nums leading-none truncate max-w-full ${
                        isSelected ? 'text-emerald-300' : 'text-emerald-800'
                      }`}
                    >
                      {formatMoney(dayData.total)}
                    </span>
                  ) : (
                    <span className="text-[10px] text-transparent select-none">
                      0
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </section>

        {/* Selected Day Details */}
        <section className="lg:col-span-5 rounded-2xl border border-slate-200 bg-white p-4 space-y-4">
          <div className="flex items-center justify-between gap-3 border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2 min-w-0">
              <CalendarIcon className="h-4 w-4 text-slate-500 shrink-0" />
              <h3 className="text-base font-bold text-slate-900 truncate">
                {formatDateRU(selectedDate)}
              </h3>
            </div>
            <span className="font-mono text-base font-extrabold text-emerald-700 tabular-nums shrink-0">
              {formatMoney(selectedDayInfo.total)} {cur}
            </span>
          </div>

          {selectedDayInfo.items.length === 0 ? (
            <div className="py-6 text-center text-sm text-slate-500">
              {tr(
                lang,
                'За этот день пока нет записей о доходе.',
                'Nu există încă înregistrări de venit pentru această zi.'
              )}
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {selectedDayInfo.items.map((item) => {
                const tipsCommentText = item.tipsComment?.trim() || '';
                const orderCommentText = item.orderComment?.trim() || '';
                const detectedAddress = extractAddressFromComment(orderCommentText);
                const tipsShareValue =
                  item.tipsPerLoader ??
                  (item.tipsTotal && item.tipsTotal > 0
                    ? Math.round(
                        item.tipsTotal / Math.max(1, item.loadersCount ?? 1)
                      )
                    : 0);

                return (
                  <div
                    key={item.id}
                    className="flex items-start justify-between gap-3 py-3"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="text-sm font-semibold text-slate-900 break-words">
                        {formatIncomeEntrySummary(item, lang)}
                      </div>

                      {(item.doubleRateEnabled ||
                        item.suburbEnabled ||
                        item.roofAccessEnabled) && (
                        <div className="flex flex-wrap items-center gap-1">
                          {item.doubleRateEnabled && (
                            <span className="inline-flex items-center rounded-md bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-900">
                              {tr(lang, 'Тариф ×2', 'Tarif ×2')}
                            </span>
                          )}
                          {item.suburbEnabled && (
                            <span className="inline-flex items-center rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold text-slate-700">
                              {tr(lang, 'Пригород', 'Suburbie')}
                            </span>
                          )}
                          {item.roofAccessEnabled && (
                            <span className="inline-flex items-center rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold text-slate-700">
                              {tr(lang, 'Крыша', 'Acoperiș')}
                            </span>
                          )}
                        </div>
                      )}

                      <div className="text-xs text-slate-500">
                        {item.orderTotal
                          ? tr(
                              lang,
                              `Заказ целиком: ${formatMoney(item.orderTotal)} ${cur}`,
                              `Total comandă: ${formatMoney(item.orderTotal)} ${cur}`
                            )
                          : tr(lang, 'Добавлено вручную', 'Adăugat manual')}
                      </div>

                      {(tipsShareValue > 0 || tipsCommentText) && (
                        <div>
                          {tipsShareValue > 0 && (
                            <div className="text-xs font-semibold text-emerald-700">
                              {tr(lang, 'Чаевые', 'Bacșiș')}: +
                              {formatMoney(tipsShareValue)} {cur}/{personUnit}
                              {item.tipsTotal &&
                              item.tipsTotal > tipsShareValue
                                ? tr(
                                    lang,
                                    ` (всего ${formatMoney(item.tipsTotal)} ${cur})`,
                                    ` (total ${formatMoney(item.tipsTotal)} ${cur})`
                                  )
                                : ''}
                            </div>
                          )}
                          {tipsCommentText && (
                            <div className="text-[11px] text-slate-500 break-words">
                              {tipsCommentText}
                            </div>
                          )}
                        </div>
                      )}

                      {orderCommentText && (
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-600">
                          <span className="break-words">
                            {tr(lang, 'Заметка', 'Notă')}: {orderCommentText}
                          </span>
                          {detectedAddress && (
                            <a
                              href={buildMapUrl(detectedAddress, mapProvider)}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-bold text-slate-700 hover:bg-slate-100 hover:text-slate-950 shrink-0"
                            >
                              <MapPin className="h-3 w-3 text-amber-600 shrink-0" />
                              <span>{tr(lang, 'На карте', 'Pe hartă')}</span>
                            </a>
                          )}
                        </div>
                      )}
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <span className="mr-1 font-mono text-sm font-bold text-slate-900 tabular-nums">
                        +{formatMoney(item.amount)} {cur}
                      </span>
                      <button
                        type="button"
                        onClick={() => setEditingEntry(item)}
                        aria-label={tr(
                          lang,
                          'Редактировать запись',
                          'Editează înregistrarea'
                        )}
                        title={tr(lang, 'Редактировать', 'Editează')}
                        className="flex h-11 w-11 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                      >
                        <Pencil className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteEntry(item.id)}
                        aria-label={tr(
                          lang,
                          'Удалить запись',
                          'Șterge înregistrarea'
                        )}
                        title={tr(lang, 'Удалить', 'Șterge')}
                        className="flex h-11 w-11 items-center justify-center rounded-xl text-slate-400 hover:bg-red-50 hover:text-red-700"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {!showManualForm ? (
            <button
              type="button"
              onClick={() => setShowManualForm(true)}
              className="inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-slate-50 px-4 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-100"
            >
              <Plus className="h-4 w-4" />
              <span>
                {tr(
                  lang,
                  'Добавить запись вручную',
                  'Adaugă înregistrare manual'
                )}
              </span>
            </button>
          ) : (
            <form
              onSubmit={handleManualSubmit}
              className="space-y-2.5 border-t border-slate-100 pt-3"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <input
                  type="number"
                  inputMode="numeric"
                  min={1}
                  required
                  value={manualAmount}
                  onChange={(e) => setManualAmount(e.target.value)}
                  placeholder={tr(lang, 'Сумма, лей', 'Sumă, lei')}
                  className="h-11 rounded-xl border border-slate-300 px-3 font-mono text-sm font-bold text-slate-900 focus:border-slate-900 focus:outline-none"
                />
                <input
                  type="text"
                  value={manualSummary}
                  onChange={(e) => setManualSummary(e.target.value)}
                  placeholder={tr(
                    lang,
                    'Описание (напр. Переезд)',
                    'Descriere (ex. Mutare)'
                  )}
                  className="h-11 rounded-xl border border-slate-300 px-3 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
                />
              </div>
              <input
                type="text"
                value={manualOrderComment}
                onChange={(e) => setManualOrderComment(e.target.value)}
                placeholder={tr(
                  lang,
                  'Комментарий к заказу (адрес, клиент — необязат.)',
                  'Comentariu la comandă (adresă, client — opțional)'
                )}
                className="h-11 w-full rounded-xl border border-slate-300 px-3 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
              />
              <div className="flex items-center gap-2">
                <button
                  type="submit"
                  className="min-h-[44px] flex-1 rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800"
                >
                  {tr(lang, 'Сохранить', 'Salvează')}
                </button>
                <button
                  type="button"
                  onClick={() => setShowManualForm(false)}
                  className="min-h-[44px] rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                >
                  {tr(lang, 'Отмена', 'Anulează')}
                </button>
              </div>
            </form>
          )}
        </section>
      </div>

      {/* Recharts Bar Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Daily Chart */}
        <section className="rounded-2xl border border-slate-200 bg-white p-4">
          <div className="flex items-center justify-between gap-2 pb-2.5">
            <div>
              <h3 className="text-base font-bold text-slate-900">
                {tr(lang, 'Доход по дням месяца', 'Venit pe zile ale lunii')}
              </h3>
              <p className="text-xs text-slate-500">
                {monthNames[viewMonth]} {viewYear} ·{' '}
                {tr(
                  lang,
                  'нажмите на столбец для выбора дня',
                  'apăsați pe bară pentru a selecta ziua'
                )}
              </p>
            </div>
            <span className="font-mono text-sm font-bold text-slate-900 tabular-nums shrink-0">
              {formatMoney(monthStats.total)} {cur}
            </span>
          </div>

          {/* Selected Day Strip */}
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs">
            <div className="flex items-center gap-1.5 text-slate-700 font-semibold">
              <span>{tr(lang, 'Выбранный день:', 'Ziua selectată:')}</span>
              <strong className="font-mono text-slate-900">
                {formatDateRU(selectedDate)}
              </strong>
              <span className="text-slate-400">·</span>
              <span className="text-slate-600">
                {selectedDayInfo.items.length}{' '}
                {tr(lang, 'заказ.', 'comenzi')}
              </span>
            </div>
            <span className="font-mono text-sm font-extrabold text-emerald-700 tabular-nums">
              {formatMoney(selectedDayInfo.total)} {cur}
            </span>
          </div>

          <div className="h-60 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={dailyChartData}
                margin={{ top: 8, right: 6, left: 6, bottom: 0 }}
              >
                <CartesianGrid
                  strokeDasharray="3 3"
                  vertical={false}
                  stroke="#E2E8F0"
                />
                <XAxis
                  dataKey="day"
                  tick={{ fontSize: 11, fill: '#64748B' }}
                  tickLine={false}
                  axisLine={{ stroke: '#E2E8F0' }}
                  interval="preserveStartEnd"
                />
                <YAxis
                  tick={{ fontSize: 11, fill: '#64748B' }}
                  tickLine={false}
                  axisLine={false}
                  width={58}
                />
                <Tooltip
                  cursor={{ fill: '#F1F5F9' }}
                  content={({ active, payload }) => {
                    if (!active || !payload?.length) return null;
                    const row = payload[0].payload as {
                      iso: string;
                      amount: number;
                    };
                    return (
                      <div className="rounded-xl border border-slate-200 bg-white px-3 py-2 shadow-md text-xs">
                        <div className="font-semibold text-slate-600">
                          {formatDateRU(row.iso)}
                        </div>
                        <div className="font-mono text-sm font-bold text-slate-900 tabular-nums">
                          {formatMoney(row.amount)} {cur}
                        </div>
                      </div>
                    );
                  }}
                />
                <Bar
                  dataKey="amount"
                  radius={[4, 4, 0, 0]}
                  onClick={(_data, index) => {
                    const target = dailyChartData[index];
                    if (target?.iso) {
                      setSelectedDate(target.iso);
                    }
                  }}
                  className="cursor-pointer"
                >
                  {dailyChartData.map((entry) => (
                    <Cell
                      key={entry.iso}
                      fill={
                        entry.iso === selectedDate
                          ? '#0F172A'
                          : entry.amount > 0
                            ? '#047857'
                            : '#E2E8F0'
                      }
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        {/* 12 Months Chart */}
        <section className="rounded-2xl border border-slate-200 bg-white p-4">
          <div className="flex items-center justify-between gap-2 pb-2.5">
            <div>
              <h3 className="text-base font-bold text-slate-900">
                {tr(
                  lang,
                  'Доход по 12 месяцам года',
                  'Venit pe cele 12 luni ale anului'
                )}
              </h3>
              <p className="text-xs text-slate-500">
                {tr(
                  lang,
                  `Сравнение заработка за ${viewYear} год`,
                  `Comparația venitului pentru anul ${viewYear}`
                )}
              </p>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => setViewYear((y) => y - 1)}
                aria-label={tr(lang, 'Предыдущий год', 'Anul precedent')}
                className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-100"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <span className="min-w-[48px] text-center font-mono text-sm font-bold text-slate-900">
                {viewYear}
              </span>
              <button
                type="button"
                onClick={() => setViewYear((y) => y + 1)}
                aria-label={tr(lang, 'Следующий год', 'Anul următor')}
                className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-100"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Selected Month Strip */}
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-orange-50/75 px-3 py-2 text-xs">
            <div className="flex items-center gap-1.5 font-semibold text-slate-800">
              <span>{tr(lang, 'Выбранный месяц:', 'Luna selectată:')}</span>
              <strong className="text-slate-950">
                {monthNames[viewMonth]} {viewYear}
              </strong>
              <span className="text-slate-400">·</span>
              <span className="text-slate-600">
                {monthStats.count} {tr(lang, 'заказ.', 'comenzi')}
              </span>
            </div>
            <span className="font-mono text-sm font-extrabold text-amber-800 tabular-nums">
              {formatMoney(selectedYearMonthAmount)} {cur}
            </span>
          </div>

          <div className="h-60 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={monthlyChartData}
                margin={{ top: 8, right: 6, left: 6, bottom: 0 }}
              >
                <CartesianGrid
                  strokeDasharray="3 3"
                  vertical={false}
                  stroke="#E2E8F0"
                />
                <XAxis
                  dataKey="name"
                  tick={{ fontSize: 11, fill: '#64748B' }}
                  tickLine={false}
                  axisLine={{ stroke: '#E2E8F0' }}
                />
                <YAxis
                  tick={{ fontSize: 11, fill: '#64748B' }}
                  tickLine={false}
                  axisLine={false}
                  width={58}
                />
                <Tooltip
                  cursor={{ fill: '#F1F5F9' }}
                  content={({ active, payload }) => {
                    if (!active || !payload?.length) return null;
                    const row = payload[0].payload as {
                      monthIndex: number;
                      amount: number;
                    };
                    return (
                      <div className="rounded-xl border border-slate-200 bg-white px-3 py-2 shadow-md text-xs">
                        <div className="font-semibold text-slate-600">
                          {monthNames[row.monthIndex]} {viewYear}
                        </div>
                        <div className="font-mono text-sm font-bold text-slate-900 tabular-nums">
                          {formatMoney(row.amount)} {cur}
                        </div>
                      </div>
                    );
                  }}
                />
                <Bar
                  dataKey="amount"
                  radius={[4, 4, 0, 0]}
                  onClick={(_data, index) => {
                    const target = monthlyChartData[index];
                    if (typeof target?.monthIndex === 'number') {
                      setViewMonth(target.monthIndex);
                    }
                  }}
                  className="cursor-pointer"
                >
                  {monthlyChartData.map((entry) => (
                    <Cell
                      key={entry.name}
                      fill={
                        entry.monthIndex === viewMonth
                          ? '#D97706'
                          : entry.amount > 0
                            ? '#0F172A'
                            : '#E2E8F0'
                      }
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>
      </div>

      {/* Backup & Data Protection */}
      {/* Google Account Cloud Sync */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <span
              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                user
                  ? 'bg-emerald-100 text-emerald-700'
                  : 'bg-[#0F172A] text-[#FACC15]'
              }`}
            >
              {user ? <Cloud className="h-5 w-5" /> : <CloudOff className="h-5 w-5" />}
            </span>
            <div>
              <h3 className="text-base font-bold text-slate-900">
                {tr(
                  lang,
                  'Синхронизация через Google-аккаунт',
                  'Sincronizare prin cont Google'
                )}
              </h3>
              <p className="text-xs text-slate-500">
                {user
                  ? tr(
                      lang,
                      `Подключено: ${user.email || user.displayName || 'Google'} · Записи доступны только вам и синхронизируются между устройствами.`,
                      `Conectat: ${user.email || user.displayName || 'Google'} · Datele sunt private și se sincronizează automat între dispozitive.`
                    )
                  : tr(
                      lang,
                      'Войдите по желанию через Google, чтобы ваши записи и тарифы автоматически сохранялись в облаке и не пропали при смене телефона.',
                      'Conectați-vă opțional cu Google pentru a salva automat înregistrările și tarifele în cloud pe orice dispozitiv.'
                    )}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {!authReady ? (
              <span className="text-xs font-semibold text-slate-400">
                {tr(lang, 'Проверка...', 'Verificare...')}
              </span>
            ) : user ? (
              <>
                <span
                  className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-bold ${
                    syncStatus === 'syncing'
                      ? 'bg-amber-50 text-amber-700 border border-amber-200'
                      : syncStatus === 'error'
                        ? 'bg-red-50 text-red-700 border border-red-200'
                        : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                  }`}
                >
                  <RefreshCw
                    className={`h-3.5 w-3.5 ${
                      syncStatus === 'syncing' ? 'animate-spin' : ''
                    }`}
                  />
                  {syncStatus === 'syncing'
                    ? tr(lang, 'Синхронизация...', 'Sincronizare...')
                    : syncStatus === 'error'
                      ? tr(lang, 'Ошибка связи', 'Eroare sincronizare')
                      : tr(lang, 'Синхронизировано', 'Sincronizat')}
                </span>

                <button
                  type="button"
                  onClick={onManualSync}
                  disabled={syncStatus === 'syncing'}
                  className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-50"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  <span>{tr(lang, 'Обновить', 'Actualizează')}</span>
                </button>

                <button
                  type="button"
                  onClick={onSignOutGoogle}
                  className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  <span>{tr(lang, 'Выйти', 'Deconectare')}</span>
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={onSignInGoogle}
                className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#0F172A] px-4 py-2.5 text-xs font-bold text-[#FACC15] hover:bg-slate-800 shadow-xs whitespace-nowrap"
              >
                <Cloud className="h-4 w-4 shrink-0" />
                <span>
                  {tr(lang, 'Войти через Google', 'Conectare cu Google')}
                </span>
              </button>
            )}
          </div>
        </div>
        {authError && !user && (
          <div className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs font-medium text-amber-900">
            {authError}
          </div>
        )}
      </section>

      {/* Local Backup & Transfer */}
      <section
        ref={backupSectionRef}
        className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 space-y-4"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-3">
          <div className="flex items-start gap-2.5">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-900">
              <ShieldCheck className="h-5 w-5" />
            </span>
            <div>
              <h3 className="text-base font-bold text-slate-900">
                {tr(
                  lang,
                  'Резервная копия и перенос данных',
                  'Copie de rezervă și transfer date'
                )}
              </h3>
              <p className="text-xs text-slate-500">
                {tr(
                  lang,
                  'Сохраняйте файл (.json / .csv) на устройство или в Telegram — удобно переносить и как страховка.',
                  'Salvați fișierul (.json / .csv) pe dispozitiv sau în Telegram — util ca copie de siguranță.'
                )}
              </p>
            </div>
          </div>
          <div className="text-xs text-slate-500 whitespace-nowrap shrink-0">
            {tr(lang, 'Записей:', 'Înregistrări:')}{' '}
            <strong className="text-slate-900">{entries.length}</strong> ·{' '}
            {lastBackupAt
              ? tr(
                  lang,
                  `Копия от ${formatDateRU(lastBackupAt.slice(0, 10))}`,
                  `Copie din ${formatDateRU(lastBackupAt.slice(0, 10))}`
                )
              : tr(lang, 'Копия ещё не делалась', 'Nu există încă o copie')}
          </div>
        </div>

        {/* Smart Non-Intrusive Backup Reminder */}
        {shouldShowBackupReminder && (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-amber-300 bg-orange-50/80 px-3.5 py-2.5">
            <div className="text-xs text-slate-800">
              <span className="font-bold text-slate-950">
                {tr(
                  lang,
                  `Добавлено новых записей: ${newEntriesSinceBackup}.`,
                  `Înregistrări noi adăugate: ${newEntriesSinceBackup}.`
                )}
              </span>{' '}
              {isGoogleSynced
                ? tr(
                    lang,
                    'Google-синхронизация включена, но на всякий случай можно скачать локальный файл.',
                    'Sincronizarea Google este activă, dar puteți descărca și o copie locală.'
                  )
                : tr(
                    lang,
                    'Рекомендуем сохранить резервную копию, чтобы записи не потерялись при переустановке.',
                    'Recomandăm salvarea unei copii de rezervă pentru siguranță.'
                  )}
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => {
                  const ts = downloadBackupFile(entries, tariffs, preorders);
                  setLastBackupAt(ts);
                  onBackupCompleted();
                  onNotify(
                    tr(
                      lang,
                      'Резервная копия скачана в Загрузки',
                      'Copia de rezervă a fost descărcată'
                    )
                  );
                }}
                className="min-h-[36px] rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-bold text-[#FACC15] hover:bg-slate-800"
              >
                {tr(lang, 'Сохранить копию', 'Salvează copia')}
              </button>
              <button
                type="button"
                onClick={onSnoozeBackupReminder}
                className="min-h-[36px] rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-50"
              >
                {tr(lang, 'Позже', 'Mai târziu')}
              </button>
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          {supportsShareFile && (
            <button
              type="button"
              onClick={async () => {
                try {
                  const res = await shareOrDownloadBackup(
                    entries,
                    tariffs,
                    lang,
                    preorders
                  );
                  setLastBackupAt(res.timestamp);
                  onBackupCompleted();
                  onNotify(
                    res.shared
                      ? tr(
                          lang,
                          'Резервная копия отправлена',
                          'Copia de rezervă a fost trimisă'
                        )
                      : tr(
                          lang,
                          'Резервная копия скачана',
                          'Copia de rezervă a fost descărcată'
                        )
                  );
                } catch (err) {
                  if ((err as Error)?.name !== 'AbortError') {
                    const ts = downloadBackupFile(entries, tariffs, preorders);
                    setLastBackupAt(ts);
                    onBackupCompleted();
                    onNotify(
                      tr(
                        lang,
                        'Резервная копия скачана на устройство',
                        'Copia de rezervă a fost salvată pe dispozitiv'
                      )
                    );
                  }
                }
              }}
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-semibold text-white hover:bg-slate-800 whitespace-nowrap"
            >
              <Share2 className="h-4 w-4 shrink-0" />
              <span>
                {tr(
                  lang,
                  'Отправить в Telegram / диск',
                  'Trimite în Telegram / cloud'
                )}
              </span>
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              const ts = downloadBackupFile(entries, tariffs, preorders);
              setLastBackupAt(ts);
              onBackupCompleted();
              onNotify(
                tr(
                  lang,
                  'Резервная копия сохранена в Загрузки',
                  'Copia de rezervă a fost salvată în Descărcări'
                )
              );
            }}
            className={`inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs font-semibold whitespace-nowrap ${
              supportsShareFile
                ? 'border border-slate-300 bg-white text-slate-800 hover:bg-slate-50'
                : 'bg-slate-900 text-white hover:bg-slate-800'
            }`}
          >
            <Download className="h-4 w-4 shrink-0" />
            <span>
              {tr(lang, 'Скачать копию (.json)', 'Descarcă copia (.json)')}
            </span>
          </button>

          <button
            type="button"
            disabled={entries.length === 0}
            onClick={() => {
              const ts = downloadIncomeCSV(entries, lang);
              setLastBackupAt(ts);
              onBackupCompleted();
              onNotify(
                tr(lang, 'Таблица CSV скачана', 'Tabelul CSV a fost descărcat')
              );
            }}
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-xs font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-40 whitespace-nowrap"
          >
            <FileSpreadsheet className="h-4 w-4 shrink-0" />
            <span>
              {tr(lang, 'Таблица Excel (.csv)', 'Tabel Excel (.csv)')}
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              setRestoreError(null);
              fileInputRef.current?.click();
            }}
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-slate-300 bg-slate-50 px-4 py-2.5 text-xs font-semibold text-slate-800 hover:bg-slate-100 whitespace-nowrap"
          >
            <Upload className="h-4 w-4 shrink-0" />
            <span>
              {tr(
                lang,
                'Восстановить (.json / .csv)',
                'Restaurează (.json / .csv)'
              )}
            </span>
          </button>
        </div>

        <input
          ref={fileInputRef}
          type="file"
          accept=".json,.csv,application/json,text/csv"
          className="hidden"
          onChange={async (e) => {
            const file = e.target.files?.[0];
            e.target.value = '';
            if (!file) return;
            try {
              const text = await file.text();
              const parsed = parseBackupText(text, lang, file.name);
              setPendingRestore(parsed);
              setRestoreError(null);
            } catch (err) {
              setPendingRestore(null);
              setRestoreError(
                err instanceof Error
                  ? err.message
                  : tr(
                      lang,
                      'Не удалось прочитать файл копии',
                      'Nu s-a putut citi fișierul de rezervă'
                    )
              );
            }
          }}
        />

        {restoreError && (
          <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-semibold text-red-700">
            {restoreError}
          </div>
        )}

        {pendingRestore && restorePreviewStats && (
          <div className="rounded-xl border border-slate-300 bg-slate-50 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs font-bold text-slate-900">
                {tr(
                  lang,
                  `Предпросмотр файла (${pendingRestore.format.toUpperCase()}):`,
                  `Previzualizare fișier (${pendingRestore.format.toUpperCase()}):`
                )}{' '}
                <span className="text-emerald-700">
                  {pendingRestore.entries.length}{' '}
                  {tr(lang, 'записей', 'înregistrări')}
                </span>
                {pendingRestore.preorders?.length
                  ? tr(
                      lang,
                      ` · ${pendingRestore.preorders.length} предзаказ.`,
                      ` · ${pendingRestore.preorders.length} precomenzi`
                    )
                  : ''}
                {pendingRestore.tariffs
                  ? tr(lang, ' · тарифы', ' · tarife')
                  : ''}
              </div>
              <span className="font-mono text-xs font-extrabold text-slate-900">
                {formatMoney(restorePreviewStats.totalAmount)} {cur}
              </span>
            </div>

            {restorePreviewStats.minDate && restorePreviewStats.maxDate && (
              <div className="text-[11px] text-slate-500">
                {tr(lang, 'Период:', 'Perioadă:')}{' '}
                {formatDateRU(restorePreviewStats.minDate)} —{' '}
                {formatDateRU(restorePreviewStats.maxDate)}
              </div>
            )}

            {restorePreviewStats.sample.length > 0 && (
              <div className="space-y-1 rounded-lg border border-slate-200 bg-white p-2.5">
                {restorePreviewStats.sample.map((sampleItem, sIdx) => (
                  <div
                    key={sIdx}
                    className="flex items-center justify-between gap-2 text-[11px] text-slate-700"
                  >
                    <span className="truncate">
                      <strong className="font-mono text-slate-900">
                        {formatDateRU(sampleItem.date)}
                      </strong>{' '}
                      · {formatIncomeEntrySummary(sampleItem, lang)}
                    </span>
                    <span className="font-mono font-bold text-slate-900 shrink-0">
                      {formatMoney(sampleItem.amount)} {cur}
                    </span>
                  </div>
                ))}
                {pendingRestore.entries.length > 3 && (
                  <div className="text-[11px] text-slate-400">
                    {tr(
                      lang,
                      `…и ещё ${pendingRestore.entries.length - 3}`,
                      `…și încă ${pendingRestore.entries.length - 3}`
                    )}
                  </div>
                )}
              </div>
            )}

            {entries.length > 0 && (
              <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] text-amber-900">
                <AlertTriangle className="h-4 w-4 shrink-0 text-amber-700 mt-0.5" />
                <span>
                  {tr(
                    lang,
                    `Безопаснее нажать «Добавить к текущим». Режим «Заменить всё» удалит ваши текущие ${entries.length} записей.`,
                    `Mai sigur este «Adaugă la cele curente». «Înlocuiește tot» va șterge cele ${entries.length} înregistrări actuale.`
                  )}
                </span>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  onImportBackup(
                    pendingRestore.entries,
                    pendingRestore.tariffs,
                    'merge',
                    pendingRestore.preorders
                  );
                  onBackupCompleted();
                  setLastBackupAt(new Date().toISOString());
                  setPendingRestore(null);
                }}
                className="min-h-[40px] rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800"
              >
                {tr(lang, 'Добавить к текущим', 'Adaugă la cele curente')}
              </button>
              <button
                type="button"
                onClick={() => {
                  onImportBackup(
                    pendingRestore.entries,
                    pendingRestore.tariffs,
                    'replace',
                    pendingRestore.preorders
                  );
                  onBackupCompleted();
                  setLastBackupAt(new Date().toISOString());
                  setPendingRestore(null);
                }}
                className="min-h-[40px] rounded-xl border border-red-300 bg-white px-3.5 py-2 text-xs font-semibold text-red-700 hover:bg-red-50"
              >
                {tr(lang, 'Заменить всё', 'Înlocuiește tot')}
              </button>
              <button
                type="button"
                onClick={() => setPendingRestore(null)}
                className="min-h-[40px] rounded-xl px-3 py-2 text-xs font-semibold text-slate-500 hover:text-slate-900"
              >
                {tr(lang, 'Отмена', 'Anulează')}
              </button>
            </div>
          </div>
        )}
      </section>

      <EditIncomeEntryModal
        lang={lang}
        entry={editingEntry}
        tariffs={tariffs}
        onClose={() => setEditingEntry(null)}
        onSave={onUpdateEntry}
      />
    </div>
  );
};
