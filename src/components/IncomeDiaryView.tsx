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
  Award,
  BarChart3,
  Calendar as CalendarIcon,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Cloud,
  CloudOff,
  Download,
  FileSpreadsheet,
  FileText,
  Loader2,
  LogOut,
  MapPin,
  Pencil,
  Plus,
  RefreshCw,
  Share2,
  ShieldCheck,
  Tag,
  Trash2,
  TrendingDown,
  TrendingUp,
  Upload,
  X,
} from 'lucide-react';
import {
  AppLanguage,
  IncomeEntry,
  Preorder,
  TariffSettings,
} from '../types/calculator';
import { AddressAutocompleteInput } from './AddressAutocompleteInput';
import { EditIncomeEntryModal } from './EditIncomeEntryModal';
import { SourceInputWithTags } from './SourceInputWithTags';
import { YandexMapsButton } from './YandexMapsButton';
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
import {
  computeSourceBreakdown,
  getSourceTagColor,
} from '../utils/sourceTagColors';

interface IncomeDiaryViewProps {
  lang: AppLanguage;
  entries: IncomeEntry[];
  preorders: Preorder[];
  tariffs: TariffSettings;
  sourceTags: string[];
  suppressedAddresses: string[];
  addressSuggestions: string[];
  onDeleteAddressSuggestion: (address: string) => void;
  onCommitAddress?: (address: string) => void;
  user: User | null;
  authReady: boolean;
  isSigningIn: boolean;
  authError: string | null;
  syncError: string | null;
  syncStatus: 'idle' | 'syncing' | 'synced' | 'error';
  newEntriesSinceBackup: number;
  backupSnoozeAt: number;
  onBackupCompleted: () => void;
  onSnoozeBackupReminder: () => void;
  onSignInGoogle: () => void;
  onSignOutGoogle: () => void;
  onManualSync: () => void;
  onDismissAuthError?: () => void;
  onAddEntry: (entry: Omit<IncomeEntry, 'id' | 'createdAt'>) => void;
  onUpdateEntry: (updated: IncomeEntry) => void;
  onDeleteEntry: (id: string) => void;
  onImportBackup: (
    entries: IncomeEntry[],
    tariffs: TariffSettings | undefined,
    mode: 'merge' | 'replace',
    preorders?: Preorder[],
    sourceTags?: string[],
    suppressedAddresses?: string[]
  ) => void;
  onNotify: (message: string) => void;
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function formatLocalISO(date: Date): string {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(
    date.getDate()
  )}`;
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
  sourceTags,
  suppressedAddresses,
  addressSuggestions,
  onDeleteAddressSuggestion,
  onCommitAddress,
  user,
  authReady,
  isSigningIn,
  authError,
  syncError,
  syncStatus,
  newEntriesSinceBackup,
  backupSnoozeAt,
  onBackupCompleted,
  onSnoozeBackupReminder,
  onSignInGoogle,
  onSignOutGoogle,
  onManualSync,
  onDismissAuthError,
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
  const [monthViewMode, setMonthViewMode] = useState<'calendar' | 'chart'>(
    'calendar'
  );
  const [statsSubtab, setStatsSubtab] = useState<
    'calendar' | 'analytics' | 'sources'
  >('calendar');
  const [sourceStatsPeriod, setSourceStatsPeriod] = useState<'month' | 'year'>(
    'month'
  );
  const [selectedSourceFilter, setSelectedSourceFilter] =
    useState<string>('all');
  const [filterResetNotice, setFilterResetNotice] = useState<string | null>(
    null
  );
  const [isServiceAccordionOpen, setIsServiceAccordionOpen] = useState(false);

  // Manual entry form
  const [showManualForm, setShowManualForm] = useState(false);
  const [manualAmount, setManualAmount] = useState('');
  const [manualSummary, setManualSummary] = useState('');
  const [manualAddress, setManualAddress] = useState('');
  const [manualSource, setManualSource] = useState('');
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

  // Monthly analytics: day tiers (working days > 0 only) & best day (personal income only)
  const monthAnalytics = useMemo(() => {
    let weak = 0; // 1–500
    let medium = 0; // 501–999
    let good = 0; // 1000–1499
    let excellent = 0; // >= 1500
    let bestDay: { iso: string; total: number } | null = null;

    for (let d = 1; d <= daysInMonth; d++) {
      const iso = `${viewYear}-${pad2(viewMonth + 1)}-${pad2(d)}`;
      const dayTotal = byDate.get(iso)?.total ?? 0;
      if (dayTotal <= 0) continue;

      if (dayTotal <= 500) weak += 1;
      else if (dayTotal <= 999) medium += 1;
      else if (dayTotal <= 1499) good += 1;
      else excellent += 1;

      if (!bestDay || dayTotal > bestDay.total) {
        bestDay = { iso, total: dayTotal };
      }
    }

    return { weak, medium, good, excellent, bestDay };
  }, [daysInMonth, viewYear, viewMonth, byDate]);

  // Strict Mon–Sun weekly trend anchored on todayISO (personal income only)
  const weekTrend = useMemo(() => {
    const [y, m, d] = todayISO.split('-').map(Number);
    const anchor = new Date(y, m - 1, d);
    const offsetToMonday = (anchor.getDay() + 6) % 7;

    const currMon = new Date(y, m - 1, d - offsetToMonday);
    const currSun = new Date(y, m - 1, d - offsetToMonday + 6);
    const prevMon = new Date(y, m - 1, d - offsetToMonday - 7);
    const prevSun = new Date(y, m - 1, d - offsetToMonday - 1);

    const currMonISO = formatLocalISO(currMon);
    const currSunISO = formatLocalISO(currSun);
    const prevMonISO = formatLocalISO(prevMon);
    const prevSunISO = formatLocalISO(prevSun);

    let currentTotal = 0;
    let currentCount = 0;
    let prevTotal = 0;
    let prevCount = 0;

    for (const e of entries) {
      if (e.date >= currMonISO && e.date <= currSunISO) {
        currentTotal += e.amount;
        currentCount += 1;
      } else if (e.date >= prevMonISO && e.date <= prevSunISO) {
        prevTotal += e.amount;
        prevCount += 1;
      }
    }

    const diff = currentTotal - prevTotal;
    const pct =
      prevTotal > 0
        ? Math.round((diff / prevTotal) * 100)
        : currentTotal > 0
          ? 100
          : 0;

    const fmtShort = (iso: string) => formatDateRU(iso).slice(0, 5);

    return {
      currentTotal,
      currentCount,
      prevTotal,
      prevCount,
      diff,
      pct,
      currRangeLabel: `${fmtShort(currMonISO)}–${fmtShort(currSunISO)}`,
      prevRangeLabel: `${fmtShort(prevMonISO)}–${fmtShort(prevSunISO)}`,
    };
  }, [entries, todayISO]);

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

  const sourceBreakdown = useMemo(() => {
    const prefix = sourceStatsPeriod === 'month' ? monthPrefix : yearPrefix;
    return computeSourceBreakdown(
      entries,
      prefix,
      tr(lang, 'Без тега', 'Fără etichetă'),
      sourceTags
    );
  }, [entries, sourceStatsPeriod, monthPrefix, yearPrefix, lang, sourceTags]);

  const currentPeriodKey =
    sourceStatsPeriod === 'month'
      ? `m:${monthPrefix}`
      : `y:${viewYear}`;
  const currentPeriodLabel =
    sourceStatsPeriod === 'month'
      ? `${monthNames[viewMonth]} ${viewYear}`
      : tr(lang, `${viewYear} год`, `Anul ${viewYear}`);

  const prevPeriodKeyRef = useRef<string>(currentPeriodKey);
  const selectedFilterLabelRef = useRef<string>('');

  const activeSourceRow = useMemo(
    () =>
      selectedSourceFilter === 'all'
        ? null
        : sourceBreakdown.rows.find((r) => r.key === selectedSourceFilter) ??
          null,
    [sourceBreakdown.rows, selectedSourceFilter]
  );

  if (activeSourceRow) {
    selectedFilterLabelRef.current = activeSourceRow.label;
  }

  React.useEffect(() => {
    if (prevPeriodKeyRef.current === currentPeriodKey) return;
    prevPeriodKeyRef.current = currentPeriodKey;

    if (selectedSourceFilter === 'all') {
      setFilterResetNotice(null);
      return;
    }

    const existsInPeriod = sourceBreakdown.rows.some(
      (r) => r.key === selectedSourceFilter
    );
    if (existsInPeriod) {
      setFilterResetNotice(null);
    } else {
      const missingLabel =
        selectedFilterLabelRef.current ||
        (selectedSourceFilter === '__untagged__'
          ? tr(lang, 'Без тега', 'Fără etichetă')
          : selectedSourceFilter);
      setSelectedSourceFilter('all');
      setFilterResetNotice(
        tr(
          lang,
          `За период «${currentPeriodLabel}» нет заказов с тегом «${missingLabel}» — показаны все заказы.`,
          `Pentru perioada „${currentPeriodLabel}” nu există comenzi cu eticheta „${missingLabel}” — sunt afișate toate comenzile.`
        )
      );
    }
  }, [
    currentPeriodKey,
    currentPeriodLabel,
    lang,
    selectedSourceFilter,
    sourceBreakdown.rows,
  ]);

  const periodFilterChips = useMemo(() => {
    const untaggedRow =
      sourceBreakdown.rows.find((r) => r.isUntagged) ?? null;
    const taggedRows = sourceBreakdown.rows.filter((r) => !r.isUntagged);
    return {
      totalCount: sourceBreakdown.totalCount,
      untaggedRow,
      taggedRows,
    };
  }, [sourceBreakdown]);

  const filteredPeriodEntries = useMemo(() => {
    const prefix = sourceStatsPeriod === 'month' ? monthPrefix : yearPrefix;
    const inPeriod = entries.filter(
      (e) => e.date.startsWith(prefix) && e.amount > 0
    );
    const matching =
      selectedSourceFilter === 'all'
        ? inPeriod
        : selectedSourceFilter === '__untagged__'
          ? inPeriod.filter((e) => !(e.source?.trim() ?? ''))
          : inPeriod.filter(
              (e) =>
                (e.source?.trim().toLowerCase() ?? '') === selectedSourceFilter
            );

    return [...matching].sort((a, b) => {
      const dateCmp = b.date.localeCompare(a.date);
      if (dateCmp !== 0) return dateCmp;
      return b.createdAt.localeCompare(a.createdAt);
    });
  }, [entries, monthPrefix, yearPrefix, sourceStatsPeriod, selectedSourceFilter]);

  const filteredPeriodSummary = useMemo(() => {
    let totalAmount = 0;
    for (const item of filteredPeriodEntries) {
      totalAmount += item.amount;
    }
    return {
      count: filteredPeriodEntries.length,
      totalAmount,
    };
  }, [filteredPeriodEntries]);

  const handleSelectSourceFilter = (key: string, label?: string) => {
    setFilterResetNotice(null);
    if (label) {
      selectedFilterLabelRef.current = label;
    }
    setSelectedSourceFilter(key);
  };

  const handleToggleBreakdownRow = (key: string, label: string) => {
    setFilterResetNotice(null);
    selectedFilterLabelRef.current = label;
    setSelectedSourceFilter((prev) => (prev === key ? 'all' : key));
  };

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
    const trimmedAddress = manualAddress.trim();
    const trimmedSource = manualSource.trim();
    const trimmedOrderComment = manualOrderComment.trim();
    onAddEntry({
      date: selectedDate,
      amount: amt,
      summary:
        manualSummary.trim() || tr(lang, 'Запись вручную', 'Adăugat manual'),
      ...(trimmedAddress ? { address: trimmedAddress } : {}),
      ...(trimmedSource ? { source: trimmedSource } : {}),
      ...(trimmedOrderComment ? { orderComment: trimmedOrderComment } : {}),
    });
    setManualAmount('');
    setManualSummary('');
    setManualAddress('');
    setManualSource('');
    setManualOrderComment('');
    setShowManualForm(false);
  };

  return (
    <div className="mx-auto max-w-6xl px-3 sm:px-6 pt-3.5 pb-24 lg:pb-12 space-y-4">
      {/* 1. Слой 1 — Заказы за сегодня (главный оперативный якорь) */}
      <section className="rounded-2xl border border-emerald-200/90 border-l-4 border-l-emerald-600 bg-white shadow-xs">
        <div className="flex flex-wrap items-start sm:items-center justify-between gap-x-3 gap-y-2 rounded-tr-[15px] border-b border-emerald-100/90 bg-emerald-50/75 px-3.5 sm:px-4 py-3">
          <div className="flex items-start sm:items-center gap-2.5 min-w-0 flex-1">
            <span className="mt-0.5 sm:mt-0 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-emerald-600 text-white shadow-xs">
              <CalendarIcon className="h-4 w-4" />
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <h3 className="text-base font-extrabold text-slate-950 leading-snug flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5">
                  <span>
                    {selectedDate === todayISO
                      ? tr(lang, 'Заказы за сегодня', 'Comenzile de azi')
                      : tr(lang, 'Заказы за', 'Comenzile din')}
                  </span>
                  <span className="whitespace-nowrap font-bold text-emerald-900 tabular-nums">
                    {selectedDate === todayISO
                      ? `· ${formatDateRU(selectedDate)}`
                      : formatDateRU(selectedDate)}
                  </span>
                </h3>
                {selectedDate !== todayISO && (
                  <button
                    type="button"
                    onClick={handleGoToday}
                    className="min-h-[26px] rounded-lg border border-emerald-300/80 bg-white px-2 text-xs font-semibold text-emerald-800 hover:bg-emerald-50 whitespace-nowrap"
                  >
                    {tr(lang, 'К сегодня', 'La azi')}
                  </button>
                )}
              </div>
              <p className="text-[11px] font-medium text-emerald-800/80 leading-snug">
                {selectedDate === todayISO
                  ? tr(
                      lang,
                      'Оперативный итог текущей смены',
                      'Total operativ al turei de azi'
                    )
                  : tr(
                      lang,
                      'Записи за выбранную дату',
                      'Înregistrări pentru data selectată'
                    )}
              </p>
            </div>
          </div>

          <div className="ml-auto text-right shrink-0">
            <div className="font-mono text-lg sm:text-xl font-extrabold text-emerald-800 tabular-nums leading-tight whitespace-nowrap">
              {formatMoney(selectedDayInfo.total)} {cur}
            </div>
            <div className="text-[11px] font-semibold text-emerald-700/80 tabular-nums whitespace-nowrap">
              {selectedDayInfo.items.length} {tr(lang, 'заказ.', 'comenzi')}
            </div>
          </div>
        </div>

        <div className="p-3.5 sm:p-4 space-y-3.5">
        {selectedDayInfo.items.length === 0 ? (
          <div className="py-4 text-center text-sm text-slate-500">
            {selectedDate === todayISO
              ? tr(
                  lang,
                  'За сегодня пока нет записей о доходе.',
                  'Nu există încă înregistrări de venit pentru azi.'
                )
              : tr(
                  lang,
                  'За этот день пока нет записей о доходе.',
                  'Nu există încă înregistrări de venit pentru această zi.'
                )}
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {selectedDayInfo.items.map((item) => {
              const addressText = item.address?.trim() || '';
              const sourceText = item.source?.trim() || '';
              const orderCommentText = item.orderComment?.trim() || '';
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
                  className="flex items-start justify-between gap-3 py-2.5"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="text-sm font-semibold text-slate-900 break-words">
                      {formatIncomeEntrySummary(item, lang)}
                    </div>

                    {(addressText || sourceText) && (
                      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs">
                        {addressText && (
                          <span className="inline-flex flex-wrap items-center gap-1.5 text-slate-700 font-medium break-words">
                            <span className="inline-flex items-center gap-1">
                              <MapPin className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                              <span>{addressText}</span>
                            </span>
                            <YandexMapsButton address={addressText} lang={lang} />
                          </span>
                        )}
                        {sourceText &&
                          (() => {
                            const color = getSourceTagColor(sourceText);
                            return (
                              <span
                                className={`inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[11px] font-bold ${color.badgeClass}`}
                              >
                                <Tag
                                  className={`h-3 w-3 shrink-0 ${color.iconClass}`}
                                />
                                <span>{sourceText}</span>
                              </span>
                            );
                          })()}
                      </div>
                    )}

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

                    {tipsShareValue > 0 && (
                      <div className="text-xs font-semibold text-emerald-700">
                        {tr(lang, 'Чаевые', 'Bacșiș')}: +
                        {formatMoney(tipsShareValue)} {cur}/{personUnit}
                        {item.tipsTotal && item.tipsTotal > tipsShareValue
                          ? tr(
                              lang,
                              ` (всего ${formatMoney(item.tipsTotal)} ${cur})`,
                              ` (total ${formatMoney(item.tipsTotal)} ${cur})`
                            )
                          : ''}
                      </div>
                    )}

                    {orderCommentText && (
                      <div className="flex items-start gap-1.5 rounded-lg border border-slate-200/70 bg-slate-50/90 px-2 py-1 text-[11px] text-slate-600">
                        <FileText className="mt-0.5 h-3 w-3 shrink-0 text-slate-400" />
                        <span className="line-clamp-2 break-words leading-snug">
                          {orderCommentText}
                        </span>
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
                      className="flex h-10 w-10 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 hover:text-slate-900"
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
                      className="flex h-10 w-10 items-center justify-center rounded-xl text-slate-400 hover:bg-red-50 hover:text-red-700"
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
            className="inline-flex min-h-[42px] w-full items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-slate-50 px-4 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-100"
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

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <div className="space-y-1">
                <AddressAutocompleteInput
                  lang={lang}
                  value={manualAddress}
                  onChange={setManualAddress}
                  suggestions={addressSuggestions}
                  onDeleteSuggestion={onDeleteAddressSuggestion}
                  onCommitAddress={onCommitAddress}
                  placeholder={tr(
                    lang,
                    'Адрес (напр. Дачия 50)',
                    'Adresă (ex. Dacia 50)'
                  )}
                  inputClassName="h-11 w-full rounded-xl border border-slate-300 px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none"
                />
                {manualAddress.trim() && (
                  <div>
                    <YandexMapsButton address={manualAddress} lang={lang} />
                  </div>
                )}
              </div>
              <SourceInputWithTags
                lang={lang}
                value={manualSource}
                onChange={setManualSource}
                sourceTags={sourceTags}
                placeholder={tr(
                  lang,
                  'От кого / источник',
                  'De la cine / sursă'
                )}
                inputClassName="h-11 w-full rounded-xl border border-slate-300 px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none"
              />
            </div>

            <input
              type="text"
              maxLength={500}
              value={manualOrderComment}
              onChange={(e) => setManualOrderComment(e.target.value)}
              placeholder={tr(
                lang,
                'Заметка / нюансы (необязательно)',
                'Notă / detalii (opțional)'
              )}
              aria-label={tr(lang, 'Заметка', 'Notă')}
              className="h-11 w-full rounded-xl border border-slate-300 px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none"
            />

            <div className="flex items-center gap-2">
              <button
                type="submit"
                className="min-h-[42px] flex-1 rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800"
              >
                {tr(lang, 'Сохранить', 'Salvează')}
              </button>
              <button
                type="button"
                onClick={() => setShowManualForm(false)}
                className="min-h-[42px] rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                {tr(lang, 'Отмена', 'Anulează')}
              </button>
            </div>
          </form>
        )}
        </div>
      </section>

      {/* 2. Слой 2 — Спокойная карточка сводки за месяц и год */}
      <section className="rounded-2xl border border-slate-200 bg-white p-3.5 sm:p-4 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-500">
              <TrendingUp className="h-3.5 w-3.5 text-slate-400 shrink-0" />
              <span>{tr(lang, 'Сводка доходов', 'Rezumat venituri')}</span>
              <span aria-hidden="true">·</span>
              <span className="text-slate-700">
                {monthNames[viewMonth]} {viewYear}
              </span>
            </div>
            <div className="mt-0.5 font-mono text-2xl sm:text-3xl font-extrabold text-slate-900 tabular-nums leading-tight">
              {formatMoney(monthStats.total)} {cur}
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 sm:gap-2.5">
            <div className="rounded-xl border border-slate-200/80 bg-slate-50/90 px-2.5 py-1.5">
              <div className="text-[11px] font-medium text-slate-500">
                {tr(lang, 'Средний заказ', 'Medie comandă')}
              </div>
              <div className="font-mono text-sm font-bold text-slate-900 tabular-nums">
                {formatMoney(monthStats.avgPerOrder)} {cur}
              </div>
            </div>

            <div className="rounded-xl border border-slate-200/80 bg-slate-50/90 px-2.5 py-1.5">
              <div className="text-[11px] font-medium text-slate-500">
                {tr(lang, 'В день (календ.)', 'Media pe zi')}
              </div>
              <div className="font-mono text-sm font-bold text-emerald-700 tabular-nums">
                {formatMoney(monthStats.avgPerCalendarDay)} {cur}
              </div>
            </div>

            <div className="rounded-xl border border-slate-200/80 bg-slate-50/90 px-2.5 py-1.5">
              <div className="text-[11px] font-medium text-slate-500">
                {tr(lang, 'Заказов', 'Comenzi')}
              </div>
              <div className="font-mono text-sm font-bold text-slate-900 tabular-nums">
                {monthStats.count}
              </div>
            </div>

            <div className="rounded-xl border border-slate-200/80 bg-slate-50/90 px-2.5 py-1.5">
              <div className="text-[11px] font-medium text-slate-500">
                {tr(lang, 'Рабочих дн.', 'Zile lucr.')}
              </div>
              <div className="font-mono text-sm font-bold text-slate-900 tabular-nums">
                {monthStats.activeDays}
                {monthStats.calendarDays > 0
                  ? `/${monthStats.calendarDays}`
                  : ''}
              </div>
            </div>
          </div>
        </div>

        {/* Приглушённая строка итога за выбранный год */}
        <div className="border-t border-slate-100 pt-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
          <div className="flex items-baseline gap-2">
            <span className="font-medium text-slate-500">
              {tr(lang, `Итого за ${viewYear} год`, `Total anul ${viewYear}`)}
            </span>
            <span className="font-mono text-sm font-bold text-slate-700 tabular-nums">
              {formatMoney(yearStats.total)} {cur}
            </span>
          </div>
          <div className="text-slate-500 font-medium tabular-nums">
            {yearStats.calendarDays > 0
              ? tr(
                  lang,
                  `${yearStats.count} заказ. · ${formatMoney(yearStats.avgPerCalendarDay)} ${cur}/день (${yearStats.calendarDays} дн.)`,
                  `${yearStats.count} comenzi · ${formatMoney(yearStats.avgPerCalendarDay)} ${cur}/zi (${yearStats.calendarDays} zile)`
                )
              : tr(lang, '0 записей за год', '0 înregistrări pe an')}
          </div>
        </div>
      </section>

      {/* 3. Слой 3 — Единая зона статистики и переключателей */}
      <section className="rounded-2xl border border-slate-300/75 bg-[#ECEFF4] p-3 sm:p-4 space-y-3">
        <div className="flex items-center justify-between gap-2 px-0.5">
          <div className="flex items-center gap-2 min-w-0">
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-slate-200/90 bg-white text-slate-700">
              <BarChart3 className="h-3.5 w-3.5" />
            </span>
            <div className="min-w-0">
              <h3 className="text-sm font-bold text-slate-900 leading-tight truncate">
                {tr(lang, 'Статистика и динамика', 'Statistici și dinamică')}
              </h3>
              <p className="text-[11px] font-medium text-slate-500 truncate">
                {tr(
                  lang,
                  'Календарь смен, тренды и источники заказов',
                  'Calendar, tendințe și surse ale comenzilor'
                )}
              </p>
            </div>
          </div>
        </div>

        <div
          role="tablist"
          aria-label={tr(lang, 'Разделы статистики', 'Secțiuni statistici')}
          className="grid grid-cols-3 gap-1 rounded-xl border border-slate-300/70 bg-white/80 p-1"
        >
          <button
            type="button"
            role="tab"
            aria-selected={statsSubtab === 'calendar'}
            onClick={() => setStatsSubtab('calendar')}
            className={`inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg px-2 text-xs sm:text-sm font-bold transition-colors whitespace-nowrap ${
              statsSubtab === 'calendar'
                ? 'bg-slate-900 text-[#FACC15] shadow-sm'
                : 'text-slate-600 hover:bg-slate-100/80 hover:text-slate-900'
            }`}
          >
            <CalendarIcon className="h-3.5 w-3.5 shrink-0" />
            <span>{tr(lang, 'Календарь', 'Calendar')}</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={statsSubtab === 'analytics'}
            onClick={() => setStatsSubtab('analytics')}
            className={`inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg px-2 text-xs sm:text-sm font-bold transition-colors whitespace-nowrap ${
              statsSubtab === 'analytics'
                ? 'bg-slate-900 text-[#FACC15] shadow-sm'
                : 'text-slate-600 hover:bg-slate-100/80 hover:text-slate-900'
            }`}
          >
            <TrendingUp className="h-3.5 w-3.5 shrink-0" />
            <span>{tr(lang, 'Аналитика', 'Analiză')}</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={statsSubtab === 'sources'}
            onClick={() => setStatsSubtab('sources')}
            className={`inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg px-2 text-xs sm:text-sm font-bold transition-colors whitespace-nowrap ${
              statsSubtab === 'sources'
                ? 'bg-slate-900 text-[#FACC15] shadow-sm'
                : 'text-slate-600 hover:bg-slate-100/80 hover:text-slate-900'
            }`}
          >
            <Tag className="h-3.5 w-3.5 shrink-0" />
            <span>{tr(lang, 'Источники', 'Surse')}</span>
          </button>
        </div>

        {statsSubtab === 'calendar' && (
          <div className="rounded-xl border border-slate-200/90 bg-white p-3.5 sm:p-4 space-y-3">
        {/* Header with Month Navigation + Mode Switcher */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={handlePrevMonth}
              aria-label={tr(lang, 'Предыдущий месяц', 'Luna precedentă')}
              className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-800 hover:bg-slate-100"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <h2 className="min-w-[130px] text-center text-sm sm:text-base font-bold text-slate-900">
              {monthNames[viewMonth]} {viewYear}
            </h2>
            <button
              type="button"
              onClick={handleNextMonth}
              aria-label={tr(lang, 'Следующий месяц', 'Luna următoare')}
              className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-800 hover:bg-slate-100"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={handleGoToday}
              className="min-h-[40px] rounded-xl border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap"
            >
              {tr(lang, 'Сегодня', 'Azi')}
            </button>
          </div>

          {/* Segmented Mode Switcher: Календарь / График дней */}
          <div
            role="group"
            aria-label={tr(lang, 'Режим просмотра месяца', 'Mod vizualizare lună')}
            className="inline-flex rounded-xl border border-slate-200 bg-slate-100 p-0.5"
          >
            <button
              type="button"
              onClick={() => setMonthViewMode('calendar')}
              aria-pressed={monthViewMode === 'calendar'}
              className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-[9px] px-2.5 text-xs font-bold transition-colors ${
                monthViewMode === 'calendar'
                  ? 'bg-slate-900 text-[#FACC15] shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <CalendarIcon className="h-3.5 w-3.5" />
              <span>{tr(lang, 'Календарь', 'Calendar')}</span>
            </button>
            <button
              type="button"
              onClick={() => setMonthViewMode('chart')}
              aria-pressed={monthViewMode === 'chart'}
              className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-[9px] px-2.5 text-xs font-bold transition-colors ${
                monthViewMode === 'chart'
                  ? 'bg-slate-900 text-[#FACC15] shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <BarChart3 className="h-3.5 w-3.5" />
              <span>{tr(lang, 'График дней', 'Grafic zile')}</span>
            </button>
          </div>
        </div>

        {monthViewMode === 'calendar' ? (
          <div>
            <div className="grid grid-cols-7 gap-1 text-center text-xs font-semibold text-slate-400 pb-1.5">
              {weekdays.map((wd) => (
                <div key={wd}>{wd}</div>
              ))}
            </div>

            <div className="grid grid-cols-7 gap-1">
              {calendarCells.map((cell, idx) => {
                if (!cell.day || !cell.iso) {
                  return <div key={`empty-${idx}`} className="h-12 sm:h-14" />;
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
                    className={`flex h-12 sm:h-14 flex-col items-center justify-between rounded-xl p-1.5 transition-colors ${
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
          </div>
        ) : (
          <div className="space-y-2.5">
            {/* Selected Day Strip */}
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs">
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

            <div className="h-52 w-full">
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
                    width={60}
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
          </div>
        )}
      </div>
        )}

        {statsSubtab === 'analytics' && (
          <div className="space-y-3">
      <div className="rounded-xl border border-slate-200/90 bg-white p-3.5 sm:p-4 space-y-3.5">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-base font-bold text-slate-900">
            {tr(
              lang,
              'Аналитика месяца и тренд недели',
              'Analiză lună și tendință săptămână'
            )}
          </h3>
          <span className="text-[11px] font-semibold text-slate-400">
            {tr(lang, 'личный доход', 'venit propriu')}
          </span>
        </div>

        {/* Working Days Classification (> 0 lei only) */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs">
            <span className="font-bold text-slate-700">
              {tr(
                lang,
                `Рабочие дни за ${monthNames[viewMonth].toLowerCase()}`,
                `Zile lucrătoare în ${monthNames[viewMonth].toLowerCase()}`
              )}
            </span>
            <span className="text-slate-500">
              {monthStats.activeDays} {tr(lang, 'дн.', 'zile')}
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            <div className="rounded-xl border border-rose-200/80 bg-rose-50/70 px-2.5 py-1.5 flex items-center justify-between gap-2">
              <div>
                <div className="text-[11px] font-bold text-rose-800">
                  {tr(lang, 'Слабые', 'Slabe')}
                </div>
                <div className="text-[10px] text-rose-700/80 font-mono">
                  1–500 {cur}
                </div>
              </div>
              <span className="font-mono text-base font-extrabold text-rose-900 tabular-nums">
                {monthAnalytics.weak}
              </span>
            </div>

            <div className="rounded-xl border border-amber-200/80 bg-amber-50/70 px-2.5 py-1.5 flex items-center justify-between gap-2">
              <div>
                <div className="text-[11px] font-bold text-amber-900">
                  {tr(lang, 'Средние', 'Medii')}
                </div>
                <div className="text-[10px] text-amber-800/80 font-mono">
                  501–999 {cur}
                </div>
              </div>
              <span className="font-mono text-base font-extrabold text-amber-950 tabular-nums">
                {monthAnalytics.medium}
              </span>
            </div>

            <div className="rounded-xl border border-sky-200/80 bg-sky-50/70 px-2.5 py-1.5 flex items-center justify-between gap-2">
              <div>
                <div className="text-[11px] font-bold text-sky-900">
                  {tr(lang, 'Хорошие', 'Bune')}
                </div>
                <div className="text-[10px] text-sky-800/80 font-mono">
                  1000–1499 {cur}
                </div>
              </div>
              <span className="font-mono text-base font-extrabold text-sky-950 tabular-nums">
                {monthAnalytics.good}
              </span>
            </div>

            <div className="rounded-xl border border-emerald-200/80 bg-emerald-50/80 px-2.5 py-1.5 flex items-center justify-between gap-2">
              <div>
                <div className="text-[11px] font-bold text-emerald-900">
                  {tr(lang, 'Отличные', 'Excelente')}
                </div>
                <div className="text-[10px] text-emerald-800/80 font-mono">
                  ≥ 1500 {cur}
                </div>
              </div>
              <span className="font-mono text-base font-extrabold text-emerald-950 tabular-nums">
                {monthAnalytics.excellent}
              </span>
            </div>
          </div>
        </div>

        {/* Best Day of Month & Average per Order */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {monthAnalytics.bestDay ? (
            <button
              type="button"
              onClick={() => setSelectedDate(monthAnalytics.bestDay!.iso)}
              className="flex items-center justify-between gap-2 rounded-xl border border-amber-200 bg-orange-50/70 px-3 py-2 text-left hover:bg-orange-100/70 transition-colors"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-1 text-[11px] font-bold text-amber-900">
                  <Award className="h-3.5 w-3.5 shrink-0" />
                  <span>{tr(lang, 'Лучший день', 'Cea mai bună zi')}</span>
                </div>
                <div className="font-mono text-xs font-semibold text-slate-700">
                  {formatDateRU(monthAnalytics.bestDay.iso)}
                </div>
              </div>
              <span className="font-mono text-sm font-extrabold text-amber-900 tabular-nums shrink-0">
                {formatMoney(monthAnalytics.bestDay.total)} {cur}
              </span>
            </button>
          ) : (
            <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-500">
              {tr(lang, 'Лучший день: —', 'Cea mai bună zi: —')}
            </div>
          )}

          <div className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2">
            <div className="text-[11px] font-semibold text-slate-600">
              {tr(lang, 'Средний с заказа', 'Mediu per comandă')}
            </div>
            <span className="font-mono text-sm font-extrabold text-slate-900 tabular-nums shrink-0">
              {formatMoney(monthStats.avgPerOrder)} {cur}
            </span>
          </div>
        </div>

        {/* Week Trend (Strict Mon–Sun) */}
        <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3 space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold text-slate-700">
              {tr(lang, 'Тренд недели (Пн–Вс)', 'Tendință săptămână (Lu–Du)')}
            </span>
            <span
              className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 font-mono text-xs font-extrabold tabular-nums ${
                weekTrend.diff > 0
                  ? 'bg-emerald-100 text-emerald-800'
                  : weekTrend.diff < 0
                    ? 'bg-red-100 text-red-700'
                    : 'bg-slate-200 text-slate-700'
              }`}
            >
              {weekTrend.diff > 0 ? (
                <TrendingUp className="h-3.5 w-3.5" />
              ) : weekTrend.diff < 0 ? (
                <TrendingDown className="h-3.5 w-3.5" />
              ) : null}
              {weekTrend.diff > 0 ? '+' : ''}
              {formatMoney(weekTrend.diff)} {cur} (
              {weekTrend.diff > 0 ? '+' : ''}
              {weekTrend.pct}%)
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2 pt-0.5 text-xs">
            <div>
              <div className="text-[11px] text-slate-500">
                {tr(lang, 'Эта неделя', 'Săptămâna curentă')} (
                {weekTrend.currRangeLabel})
              </div>
              <div className="font-mono text-sm font-extrabold text-slate-900 tabular-nums">
                {formatMoney(weekTrend.currentTotal)} {cur}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-slate-500">
                {tr(lang, 'Прошлая', 'Precedenta')} ({weekTrend.prevRangeLabel})
              </div>
              <div className="font-mono text-sm font-bold text-slate-700 tabular-nums">
                {formatMoney(weekTrend.prevTotal)} {cur}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* 6. Блок «Доход по 12 месяцам» */}
      <div className="rounded-xl border border-slate-200/90 bg-white p-3.5 sm:p-4">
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
        <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-orange-50/75 px-3 py-2 text-xs">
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

        <div className="h-52 w-full">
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
                width={60}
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
      </div>
          </div>
        )}

        {statsSubtab === 'sources' && (
          <div className="space-y-3">
          <div className="rounded-xl border border-slate-200/90 bg-white p-3.5 sm:p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0">
            <h3 className="text-base font-bold text-slate-900">
              {tr(lang, 'По источникам / тегам', 'După surse / etichete')}
            </h3>
            <p className="text-xs text-slate-500">
              {currentPeriodLabel} · {sourceBreakdown.totalCount}{' '}
              {tr(lang, 'заказ.', 'comenzi')} ·{' '}
              <span className="font-mono font-semibold text-slate-700 tabular-nums">
                {formatMoney(sourceBreakdown.totalAmount)} {cur}
              </span>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 shrink-0">
            <div className="inline-flex items-center gap-1">
              <button
                type="button"
                onClick={() =>
                  sourceStatsPeriod === 'month'
                    ? handlePrevMonth()
                    : setViewYear((y) => y - 1)
                }
                aria-label={
                  sourceStatsPeriod === 'month'
                    ? tr(lang, 'Предыдущий месяц', 'Luna precedentă')
                    : tr(lang, 'Предыдущий год', 'Anul precedent')
                }
                className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() =>
                  sourceStatsPeriod === 'month'
                    ? handleNextMonth()
                    : setViewYear((y) => y + 1)
                }
                aria-label={
                  sourceStatsPeriod === 'month'
                    ? tr(lang, 'Следующий месяц', 'Luna următoare')
                    : tr(lang, 'Следующий год', 'Anul următor')
                }
                className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
              >
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>

            <div
              role="group"
              aria-label={tr(
                lang,
                'Период статистики по источникам',
                'Perioadă statistici surse'
              )}
              className="inline-flex rounded-xl border border-slate-200 bg-slate-100 p-0.5 shrink-0"
            >
              <button
                type="button"
                onClick={() => setSourceStatsPeriod('month')}
                aria-pressed={sourceStatsPeriod === 'month'}
                className={`min-h-[32px] rounded-[9px] px-2.5 text-xs font-bold transition-colors ${
                  sourceStatsPeriod === 'month'
                    ? 'bg-slate-900 text-[#FACC15] shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tr(lang, 'Месяц', 'Lună')}
              </button>
              <button
                type="button"
                onClick={() => setSourceStatsPeriod('year')}
                aria-pressed={sourceStatsPeriod === 'year'}
                className={`min-h-[32px] rounded-[9px] px-2.5 text-xs font-bold transition-colors ${
                  sourceStatsPeriod === 'year'
                    ? 'bg-slate-900 text-[#FACC15] shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tr(lang, 'Год', 'An')}
              </button>
            </div>
          </div>
        </div>

        {sourceBreakdown.rows.length === 0 ? (
          <div className="rounded-xl border border-slate-100 bg-slate-50/70 py-4 text-center text-xs text-slate-500">
            {tr(
              lang,
              'Нет записей о доходе за выбранный период.',
              'Nu există înregistrări de venit pentru perioada selectată.'
            )}
          </div>
        ) : (
          <div className="space-y-2">
            {sourceBreakdown.rows.map((row) => {
              const color = row.isUntagged ? null : getSourceTagColor(row.label);
              const barColorClass = color ? color.dotClass : 'bg-slate-400';
              const widthPct = Math.max(2, Math.min(100, row.pctTenths / 10));
              const isSelectedRow = selectedSourceFilter === row.key;

              return (
                <button
                  key={row.key}
                  type="button"
                  onClick={() => handleToggleBreakdownRow(row.key, row.label)}
                  aria-pressed={isSelectedRow}
                  className={`w-full text-left rounded-xl border px-2.5 py-2 space-y-1.5 transition-colors cursor-pointer ${
                    isSelectedRow
                      ? 'border-slate-900 bg-slate-100/90 ring-1 ring-slate-900/15'
                      : 'border-slate-100 bg-slate-50/60 hover:border-slate-300 hover:bg-slate-100/70'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span
                        className={`inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[11px] font-bold truncate max-w-[170px] sm:max-w-xs ${
                          color
                            ? color.badgeClass
                            : 'border-slate-200 bg-slate-100 text-slate-600'
                        }`}
                      >
                        <Tag
                          className={`h-3 w-3 shrink-0 ${
                            color ? color.iconClass : 'text-slate-400'
                          }`}
                        />
                        <span className="truncate">{row.label}</span>
                      </span>
                      <span className="text-[11px] text-slate-500 shrink-0 tabular-nums">
                        {row.count} {tr(lang, 'зак.', 'com.')}
                      </span>
                    </div>

                    <div className="flex items-baseline gap-2 shrink-0">
                      <span className="font-mono text-xs font-extrabold text-slate-900 tabular-nums">
                        {formatMoney(row.amount)} {cur}
                      </span>
                      <span className="min-w-[42px] text-right font-mono text-[11px] font-bold text-slate-600 tabular-nums">
                        {row.percentLabel}
                      </span>
                    </div>
                  </div>

                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200/70">
                    <div
                      className={`h-full rounded-full transition-all ${barColorClass}`}
                      style={{ width: `${widthPct}%` }}
                    />
                  </div>
                </button>
              );
            })}

            <div className="flex items-center justify-between border-t border-slate-100 pt-2 text-[11px] text-slate-500">
              <span>
                {tr(lang, 'Итого за период', 'Total perioadă')} ·{' '}
                {sourceBreakdown.totalCount} {tr(lang, 'заказ.', 'comenzi')}
              </span>
              <span className="font-mono font-bold text-slate-800 tabular-nums">
                {formatMoney(sourceBreakdown.totalAmount)} {cur} · 100%
              </span>
            </div>
          </div>
        )}
      </div>

      {/* Список заказов за выбранный месяц / год с фильтром по тегам */}
      <div className="rounded-xl border border-slate-200/90 bg-white p-3.5 sm:p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0">
            <h3 className="text-base font-bold text-slate-900">
              {tr(
                lang,
                `Заказы за период · ${currentPeriodLabel}`,
                `Comenzi în perioadă · ${currentPeriodLabel}`
              )}
            </h3>
            <p className="text-[11px] text-slate-500">
              {tr(
                lang,
                'Нажмите на тег выше или выберите чипс для фильтрации',
                'Apăsați pe etichetă sau alegeți un filtru mai jos'
              )}
            </p>
          </div>
        </div>

        {/* Горизонтальная лента чипсов фильтрации */}
        <div
          role="group"
          aria-label={tr(
            lang,
            'Фильтр заказов по тегу',
            'Filtru comenzi după etichetă'
          )}
          className="flex items-center gap-1.5 overflow-x-auto pb-1"
        >
          <button
            type="button"
            onClick={() => handleSelectSourceFilter('all')}
            aria-pressed={selectedSourceFilter === 'all'}
            className={`inline-flex min-h-[32px] shrink-0 items-center gap-1.5 rounded-xl border px-2.5 py-1 text-xs font-bold transition-colors whitespace-nowrap ${
              selectedSourceFilter === 'all'
                ? 'border-slate-900 bg-slate-900 text-[#FACC15] shadow-xs'
                : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
            }`}
          >
            <span>{tr(lang, 'Все', 'Toate')}</span>
            <span
              className={`font-mono text-[11px] tabular-nums ${
                selectedSourceFilter === 'all'
                  ? 'text-[#FACC15]/90'
                  : 'text-slate-500'
              }`}
            >
              {periodFilterChips.totalCount}
            </span>
          </button>

          {periodFilterChips.untaggedRow && (() => {
            const uRow = periodFilterChips.untaggedRow;
            const isSelected = selectedSourceFilter === uRow.key;
            return (
              <button
                key={uRow.key}
                type="button"
                onClick={() => handleSelectSourceFilter(uRow.key, uRow.label)}
                aria-pressed={isSelected}
                className={`inline-flex min-h-[32px] shrink-0 items-center gap-1.5 rounded-xl border px-2.5 py-1 text-xs font-bold transition-colors whitespace-nowrap ${
                  isSelected
                    ? 'border-slate-900 bg-slate-800 text-white shadow-xs ring-2 ring-slate-900/15'
                    : 'border-slate-300 bg-slate-100 text-slate-700 hover:bg-slate-200/80'
                }`}
              >
                <span>{uRow.label}</span>
                <span
                  className={`font-mono text-[11px] tabular-nums ${
                    isSelected ? 'text-slate-200' : 'text-slate-500'
                  }`}
                >
                  {uRow.count}
                </span>
              </button>
            );
          })()}

          {periodFilterChips.taggedRows.map((row) => {
            const color = getSourceTagColor(row.label);
            const isSelected = selectedSourceFilter === row.key;
            return (
              <button
                key={row.key}
                type="button"
                onClick={() => handleSelectSourceFilter(row.key, row.label)}
                aria-pressed={isSelected}
                className={`inline-flex min-h-[32px] shrink-0 items-center gap-1.5 rounded-xl border px-2.5 py-1 text-xs font-bold transition-colors whitespace-nowrap ${
                  isSelected ? color.chipActiveClass : color.chipClass
                }`}
              >
                <Tag
                  className={`h-3 w-3 shrink-0 ${
                    isSelected ? 'text-white' : color.iconClass
                  }`}
                />
                <span>{row.label}</span>
                <span
                  className={`font-mono text-[11px] tabular-nums ${
                    isSelected ? 'text-white/90' : 'opacity-75'
                  }`}
                >
                  {row.count}
                </span>
              </button>
            );
          })}
        </div>

        {/* Подсказка при автоматическом сбросе фильтра после смены периода */}
        {filterResetNotice && (
          <div className="flex items-start justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50/80 px-3 py-2 text-xs text-amber-950">
            <span>{filterResetNotice}</span>
            <button
              type="button"
              onClick={() => setFilterResetNotice(null)}
              aria-label={tr(lang, 'Скрыть подсказку', 'Ascunde mesajul')}
              className="shrink-0 rounded p-0.5 text-amber-700 hover:bg-amber-100"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {/* Компактная строка итога по активному фильтру */}
        {selectedSourceFilter !== 'all' && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs">
            <div className="flex flex-wrap items-center gap-1.5 text-slate-700">
              <span className="font-semibold">
                {tr(lang, 'Итого по фильтру:', 'Total filtru:')}
              </span>
              <span className="font-bold text-slate-900">
                {activeSourceRow?.label ||
                  selectedFilterLabelRef.current ||
                  (selectedSourceFilter === '__untagged__'
                    ? tr(lang, 'Без тега', 'Fără etichetă')
                    : selectedSourceFilter)}
              </span>
              <span className="text-slate-400">·</span>
              <span className="font-medium tabular-nums">
                {filteredPeriodSummary.count} {tr(lang, 'заказ.', 'comenzi')}
              </span>
            </div>

            <div className="flex items-center gap-2.5 ml-auto">
              <span className="font-mono text-sm font-extrabold text-emerald-700 tabular-nums">
                {formatMoney(filteredPeriodSummary.totalAmount)} {cur}
              </span>
              <button
                type="button"
                onClick={() => handleSelectSourceFilter('all')}
                className="min-h-[26px] rounded-lg border border-slate-300 bg-white px-2 text-[11px] font-semibold text-slate-700 hover:bg-slate-100"
              >
                {tr(lang, 'Сбросить', 'Resetează')}
              </button>
            </div>
          </div>
        )}

        {/* Список отфильтрованных заказов периода */}
        {filteredPeriodEntries.length === 0 ? (
          <div className="rounded-xl border border-slate-100 bg-slate-50/70 py-4 px-3 text-center space-y-2">
            <p className="text-xs text-slate-500">
              {selectedSourceFilter === 'all'
                ? tr(
                    lang,
                    'Нет заказов за выбранный период.',
                    'Nu există comenzi pentru perioada selectată.'
                  )
                : tr(
                    lang,
                    'Нет заказов с выбранным тегом за этот период.',
                    'Nu există comenzi cu eticheta selectată în această perioadă.'
                  )}
            </p>
            {selectedSourceFilter !== 'all' && (
              <button
                type="button"
                onClick={() => handleSelectSourceFilter('all')}
                className="inline-flex min-h-[32px] items-center rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-100"
              >
                {tr(lang, 'Показать все', 'Arată toate')}
              </button>
            )}
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {filteredPeriodEntries.map((item) => {
              const addressText = item.address?.trim() || '';
              const sourceText = item.source?.trim() || '';
              const orderCommentText = item.orderComment?.trim() || '';
              const tipsShareValue =
                item.tipsPerLoader ??
                (item.tipsTotal && item.tipsTotal > 0
                  ? Math.round(
                      item.tipsTotal / Math.max(1, item.loadersCount ?? 1)
                    )
                  : 0);

              return (
                <div
                  key={`period-${item.id}`}
                  className="flex items-start justify-between gap-3 py-2.5"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                      <span className="font-mono text-xs font-bold text-slate-500 tabular-nums whitespace-nowrap">
                        {formatDateRU(item.date)}
                      </span>
                      <span className="text-sm font-semibold text-slate-900 break-words">
                        {formatIncomeEntrySummary(item, lang)}
                      </span>
                    </div>

                    {(addressText || sourceText) && (
                      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs">
                        {addressText && (
                          <span className="inline-flex flex-wrap items-center gap-1.5 text-slate-700 font-medium break-words">
                            <span className="inline-flex items-center gap-1">
                              <MapPin className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                              <span>{addressText}</span>
                            </span>
                            <YandexMapsButton address={addressText} lang={lang} />
                          </span>
                        )}
                        {sourceText &&
                          (() => {
                            const color = getSourceTagColor(sourceText);
                            return (
                              <span
                                className={`inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[11px] font-bold ${color.badgeClass}`}
                              >
                                <Tag
                                  className={`h-3 w-3 shrink-0 ${color.iconClass}`}
                                />
                                <span>{sourceText}</span>
                              </span>
                            );
                          })()}
                      </div>
                    )}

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

                    {tipsShareValue > 0 && (
                      <div className="text-xs font-semibold text-emerald-700">
                        {tr(lang, 'Чаевые', 'Bacșiș')}: +
                        {formatMoney(tipsShareValue)} {cur}/{personUnit}
                        {item.tipsTotal && item.tipsTotal > tipsShareValue
                          ? tr(
                              lang,
                              ` (всего ${formatMoney(item.tipsTotal)} ${cur})`,
                              ` (total ${formatMoney(item.tipsTotal)} ${cur})`
                            )
                          : ''}
                      </div>
                    )}

                    {orderCommentText && (
                      <div className="flex items-start gap-1.5 rounded-lg border border-slate-200/70 bg-slate-50/90 px-2 py-1 text-[11px] text-slate-600">
                        <FileText className="mt-0.5 h-3 w-3 shrink-0 text-slate-400" />
                        <span className="line-clamp-2 break-words leading-snug">
                          {orderCommentText}
                        </span>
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
                      className="flex h-10 w-10 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 hover:text-slate-900"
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
                      className="flex h-10 w-10 items-center justify-center rounded-xl text-slate-400 hover:bg-red-50 hover:text-red-700"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
          </div>
        )}
      </section>

      {/* 4. Компактный свёрнутый аккордеон: Синхронизация и резервная копия */}
      <section
        ref={backupSectionRef}
        className="rounded-2xl border border-slate-200 bg-white overflow-hidden"
      >
        <button
          type="button"
          onClick={() => setIsServiceAccordionOpen((prev) => !prev)}
          aria-expanded={isServiceAccordionOpen}
          className="flex w-full min-h-[52px] items-center justify-between gap-3 px-4 py-3 text-left transition-colors hover:bg-slate-50/80"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <span
              className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${
                user
                  ? 'bg-emerald-100 text-emerald-700'
                  : 'bg-[#0F172A] text-[#FACC15]'
              }`}
            >
              {user ? <Cloud className="h-4 w-4" /> : <ShieldCheck className="h-4 w-4" />}
            </span>
            <span className="text-sm sm:text-base font-bold text-slate-900 truncate">
              {tr(
                lang,
                'Синхронизация и резервная копия',
                'Sincronizare și copie de rezervă'
              )}
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <span
              className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-bold border ${
                !authReady
                  ? 'border-slate-200 bg-slate-50 text-slate-500'
                  : user
                    ? syncStatus === 'syncing'
                      ? 'border-amber-200 bg-amber-50 text-amber-700'
                      : syncStatus === 'error' || authError || syncError
                        ? 'border-red-200 bg-red-50 text-red-700'
                        : 'border-emerald-200 bg-emerald-50 text-emerald-700'
                    : authError || syncError
                      ? 'border-red-200 bg-red-50 text-red-700'
                      : 'border-slate-200 bg-slate-100 text-slate-600'
              }`}
            >
              {!authReady
                ? tr(lang, 'Проверка...', 'Verificare...')
                : user
                  ? syncStatus === 'syncing'
                    ? tr(lang, 'Синхронизация...', 'Sincronizare...')
                    : syncStatus === 'error' || authError || syncError
                      ? tr(lang, 'Ошибка связи', 'Eroare sincronizare')
                      : tr(lang, 'Синхронизировано', 'Sincronizat')
                  : authError || syncError
                    ? tr(lang, 'Ошибка входа', 'Eroare conectare')
                    : tr(lang, 'Локально', 'Local')}
            </span>

            {isServiceAccordionOpen ? (
              <ChevronUp className="h-4 w-4 text-slate-500" />
            ) : (
              <ChevronDown className="h-4 w-4 text-slate-500" />
            )}
          </div>
        </button>

        {isServiceAccordionOpen && (
          <div className="border-t border-slate-100 p-4 sm:p-5 space-y-5">
            {/* Google Account Cloud Sync */}
            <div className="space-y-3">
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
                disabled={isSigningIn}
                className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#0F172A] px-4 py-2.5 text-xs font-bold text-[#FACC15] hover:bg-slate-800 disabled:opacity-60 shadow-xs whitespace-nowrap"
              >
                {isSigningIn ? (
                  <Loader2 className="h-4 w-4 shrink-0 animate-spin" />
                ) : (
                  <Cloud className="h-4 w-4 shrink-0" />
                )}
                <span>
                  {isSigningIn
                    ? tr(lang, 'Вход...', 'Conectare...')
                    : tr(lang, 'Войти через Google', 'Conectare cu Google')}
                </span>
              </button>
            )}
          </div>
        </div>
        {(authError || syncError) && (
          <div className="flex items-start justify-between gap-2 rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-xs font-medium text-amber-950">
            <div className="flex items-start gap-2 min-w-0">
              <AlertTriangle className="h-4 w-4 shrink-0 text-amber-700 mt-0.5" />
              <span className="break-words">{authError || syncError}</span>
            </div>
            {onDismissAuthError && (
              <button
                type="button"
                onClick={onDismissAuthError}
                aria-label={tr(lang, 'Скрыть сообщение', 'Ascunde mesajul')}
                className="shrink-0 rounded-md p-0.5 text-amber-700 hover:bg-amber-100"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        )}
            </div>

            {/* Local Backup & Transfer */}
            <div className="border-t border-slate-100 pt-4 space-y-4">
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
                  const ts = downloadBackupFile(
                    entries,
                    tariffs,
                    preorders,
                    sourceTags,
                    suppressedAddresses
                  );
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
                    preorders,
                    sourceTags,
                    suppressedAddresses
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
                    const ts = downloadBackupFile(
                      entries,
                      tariffs,
                      preorders,
                      sourceTags,
                      suppressedAddresses
                    );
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
              const ts = downloadBackupFile(
                entries,
                tariffs,
                preorders,
                sourceTags,
                suppressedAddresses
              );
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
                    pendingRestore.preorders,
                    pendingRestore.sourceTags,
                    pendingRestore.suppressedAddresses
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
                    pendingRestore.preorders,
                    pendingRestore.sourceTags,
                    pendingRestore.suppressedAddresses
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
            </div>
          </div>
        )}
      </section>

      <EditIncomeEntryModal
        lang={lang}
        entry={editingEntry}
        tariffs={tariffs}
        addressSuggestions={addressSuggestions}
        onDeleteAddressSuggestion={onDeleteAddressSuggestion}
        onCommitAddress={onCommitAddress}
        sourceTags={sourceTags}
        onClose={() => setEditingEntry(null)}
        onSave={onUpdateEntry}
      />
    </div>
  );
};
