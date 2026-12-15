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
import {
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  Download,
  FileSpreadsheet,
  Pencil,
  Plus,
  Share2,
  ShieldCheck,
  Trash2,
  Upload,
} from 'lucide-react';
import { IncomeEntry, TariffSettings } from '../types/calculator';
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
  formatMoney,
  getTodayLocalISO,
} from '../utils/calculations';

interface IncomeDiaryViewProps {
  entries: IncomeEntry[];
  tariffs: TariffSettings;
  onAddEntry: (entry: Omit<IncomeEntry, 'id' | 'createdAt'>) => void;
  onUpdateEntry: (updated: IncomeEntry) => void;
  onDeleteEntry: (id: string) => void;
  onImportBackup: (
    entries: IncomeEntry[],
    tariffs: TariffSettings | undefined,
    mode: 'merge' | 'replace'
  ) => void;
  onNotify: (message: string) => void;
}

const MONTH_NAMES = [
  'Январь',
  'Февраль',
  'Март',
  'Апрель',
  'Май',
  'Июнь',
  'Июль',
  'Август',
  'Сентябрь',
  'Октябрь',
  'Ноябрь',
  'Декабрь',
];

const MONTH_SHORT = [
  'Янв',
  'Фев',
  'Мар',
  'Апр',
  'Май',
  'Июн',
  'Июл',
  'Авг',
  'Сен',
  'Окт',
  'Ноя',
  'Дек',
];

const WEEKDAYS = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'];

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
  entries,
  tariffs,
  onAddEntry,
  onUpdateEntry,
  onDeleteEntry,
  onImportBackup,
  onNotify,
}) => {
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
  const [lastBackupAt, setLastBackupAt] = useState<string | null>(() =>
    loadLastBackupDate()
  );
  const [pendingRestore, setPendingRestore] = useState<ParsedBackup | null>(
    null
  );
  const [restoreError, setRestoreError] = useState<string | null>(null);
  const supportsShareFile = useMemo(() => canShareBackupFile(), []);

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
    return MONTH_SHORT.map((name, idx) => ({
      name,
      monthIndex: idx,
      amount: sums[idx],
    }));
  }, [entries, yearPrefix]);

  const selectedDayInfo = byDate.get(selectedDate) ?? { total: 0, items: [] };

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
      summary: manualSummary.trim() || 'Запись вручную',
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
            {MONTH_NAMES[viewMonth]} {viewYear}
          </div>
          <div className="mt-1 font-mono text-2xl sm:text-3xl font-extrabold text-slate-900 tabular-nums">
            {formatMoney(monthStats.total)} лей
          </div>
          <div className="mt-1.5 text-xs text-slate-500">
            {monthStats.count} заказ. · {monthStats.activeDays} раб. дн.
            {monthStats.calendarDays > 0
              ? ` из ${monthStats.calendarDays} календ.`
              : ''}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <div className="text-xs font-semibold text-slate-500">
            В среднем в день (календарный)
          </div>
          <div className="mt-1 font-mono text-2xl sm:text-3xl font-extrabold text-emerald-700 tabular-nums">
            {formatMoney(monthStats.avgPerCalendarDay)} лей
          </div>
          <div className="mt-1.5 text-xs text-slate-500">
            {monthStats.calendarDays > 0
              ? `За ${monthStats.calendarDays} календ. дн. (с ${formatDateRU(monthStats.periodStartISO).slice(0, 5)}) · заказ: ${formatMoney(monthStats.avgPerOrder)} лей`
              : 'Заказов за этот месяц пока нет'}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <div className="text-xs font-semibold text-slate-500">
            Итого за {viewYear} год
          </div>
          <div className="mt-1 font-mono text-2xl sm:text-3xl font-extrabold text-slate-900 tabular-nums">
            {formatMoney(yearStats.total)} лей
          </div>
          <div className="mt-1.5 text-xs text-slate-500">
            {yearStats.calendarDays > 0
              ? `${yearStats.count} заказ. · в день: ${formatMoney(yearStats.avgPerCalendarDay)} лей (${yearStats.calendarDays} дн.)`
              : 'Всего 0 записей за год'}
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
                aria-label="Предыдущий месяц"
                className="flex h-11 w-11 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-800 hover:bg-slate-100"
              >
                <ChevronLeft className="h-5 w-5" />
              </button>
              <h2 className="min-w-[140px] text-center text-base font-bold text-slate-900">
                {MONTH_NAMES[viewMonth]} {viewYear}
              </h2>
              <button
                type="button"
                onClick={handleNextMonth}
                aria-label="Следующий месяц"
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
              Сегодня
            </button>
          </div>

          <div className="grid grid-cols-7 gap-1 text-center text-xs font-semibold text-slate-400 pb-2">
            {WEEKDAYS.map((wd) => (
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
              {formatMoney(selectedDayInfo.total)} лей
            </span>
          </div>

          {selectedDayInfo.items.length === 0 ? (
            <div className="py-6 text-center text-sm text-slate-500">
              За этот день пока нет записей о доходе.
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {selectedDayInfo.items.map((item) => {
                const tipsCommentText = item.tipsComment?.trim() || '';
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
                    className="flex items-start justify-between gap-3 py-3"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="text-sm font-semibold text-slate-900 break-words">
                        {item.summary}
                      </div>

                      {(item.doubleRateEnabled ||
                        item.suburbEnabled ||
                        item.roofAccessEnabled) && (
                        <div className="flex flex-wrap items-center gap-1">
                          {item.doubleRateEnabled && (
                            <span className="inline-flex items-center rounded-md bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-900">
                              Тариф ×2
                            </span>
                          )}
                          {item.suburbEnabled && (
                            <span className="inline-flex items-center rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold text-slate-700">
                              Пригород
                            </span>
                          )}
                          {item.roofAccessEnabled && (
                            <span className="inline-flex items-center rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold text-slate-700">
                              Крыша
                            </span>
                          )}
                        </div>
                      )}

                      <div className="text-xs text-slate-500">
                        {item.orderTotal
                          ? `Заказ целиком: ${formatMoney(item.orderTotal)} лей`
                          : 'Добавлено вручную'}
                      </div>

                      {(tipsShareValue > 0 || tipsCommentText) && (
                        <div>
                          {tipsShareValue > 0 && (
                            <div className="text-xs font-semibold text-emerald-700">
                              Чаевые: +{formatMoney(tipsShareValue)} лей/чел.
                              {item.tipsTotal &&
                              item.tipsTotal > tipsShareValue
                                ? ` (всего ${formatMoney(item.tipsTotal)} лей)`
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
                        <div className="text-xs text-slate-600 break-words">
                          Заметка: {orderCommentText}
                        </div>
                      )}
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <span className="mr-1 font-mono text-sm font-bold text-slate-900 tabular-nums">
                        +{formatMoney(item.amount)} лей
                      </span>
                      <button
                        type="button"
                        onClick={() => setEditingEntry(item)}
                        aria-label="Редактировать запись"
                        title="Редактировать"
                        className="flex h-11 w-11 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                      >
                        <Pencil className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteEntry(item.id)}
                        aria-label="Удалить запись"
                        title="Удалить"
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
              <span>Добавить запись вручную</span>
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
                  placeholder="Сумма, лей"
                  className="h-11 rounded-xl border border-slate-300 px-3 font-mono text-sm font-bold text-slate-900 focus:border-slate-900 focus:outline-none"
                />
                <input
                  type="text"
                  value={manualSummary}
                  onChange={(e) => setManualSummary(e.target.value)}
                  placeholder="Описание (напр. Переезд)"
                  className="h-11 rounded-xl border border-slate-300 px-3 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
                />
              </div>
              <input
                type="text"
                value={manualOrderComment}
                onChange={(e) => setManualOrderComment(e.target.value)}
                placeholder="Комментарий к заказу (адрес, клиент — необязат.)"
                className="h-11 w-full rounded-xl border border-slate-300 px-3 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
              />
              <div className="flex items-center gap-2">
                <button
                  type="submit"
                  className="min-h-[44px] flex-1 rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800"
                >
                  Сохранить
                </button>
                <button
                  type="button"
                  onClick={() => setShowManualForm(false)}
                  className="min-h-[44px] rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Отмена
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
          <div className="flex items-center justify-between gap-2 pb-4">
            <div>
              <h3 className="text-base font-bold text-slate-900">
                Доход по дням месяца
              </h3>
              <p className="text-xs text-slate-500">
                {MONTH_NAMES[viewMonth]} {viewYear} · нажмите на столбец для
                выбора дня
              </p>
            </div>
            <span className="font-mono text-sm font-bold text-slate-900 tabular-nums">
              {formatMoney(monthStats.total)} лей
            </span>
          </div>

          <div className="h-60 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={dailyChartData}
                margin={{ top: 8, right: 4, left: -12, bottom: 0 }}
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
                  width={48}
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
                          {formatMoney(row.amount)} лей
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
          <div className="flex items-center justify-between gap-2 pb-4">
            <div>
              <h3 className="text-base font-bold text-slate-900">
                Доход по 12 месяцам года
              </h3>
              <p className="text-xs text-slate-500">
                Сравнение заработка за {viewYear} год
              </p>
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setViewYear((y) => y - 1)}
                aria-label="Предыдущий год"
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
                aria-label="Следующий год"
                className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-100"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div className="h-60 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={monthlyChartData}
                margin={{ top: 8, right: 4, left: -12, bottom: 0 }}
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
                  width={48}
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
                          {MONTH_NAMES[row.monthIndex]} {viewYear}
                        </div>
                        <div className="font-mono text-sm font-bold text-slate-900 tabular-nums">
                          {formatMoney(row.amount)} лей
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
      <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-3">
          <div className="flex items-start gap-2.5">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-900">
              <ShieldCheck className="h-5 w-5" />
            </span>
            <div>
              <h3 className="text-base font-bold text-slate-900">
                Резервная копия и перенос данных
              </h3>
              <p className="text-xs text-slate-500">
                Чтобы не потерять записи при удалении приложения или смене
                телефона, сохраните файл на устройство или отправьте себе в
                Telegram / облако.
              </p>
            </div>
          </div>
          <div className="text-xs text-slate-500 whitespace-nowrap shrink-0">
            Записей: <strong className="text-slate-900">{entries.length}</strong>{' '}
            ·{' '}
            {lastBackupAt
              ? `Копия от ${formatDateRU(lastBackupAt.slice(0, 10))}`
              : 'Копия ещё не делалась'}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          {supportsShareFile && (
            <button
              type="button"
              onClick={async () => {
                try {
                  const res = await shareOrDownloadBackup(entries, tariffs);
                  setLastBackupAt(res.timestamp);
                  onNotify(
                    res.shared
                      ? 'Резервная копия отправлена'
                      : 'Резервная копия скачана'
                  );
                } catch (err) {
                  if ((err as Error)?.name !== 'AbortError') {
                    const ts = downloadBackupFile(entries, tariffs);
                    setLastBackupAt(ts);
                    onNotify('Резервная копия скачана на устройство');
                  }
                }
              }}
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-semibold text-white hover:bg-slate-800 whitespace-nowrap"
            >
              <Share2 className="h-4 w-4 shrink-0" />
              <span>Отправить в Telegram / диск</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              const ts = downloadBackupFile(entries, tariffs);
              setLastBackupAt(ts);
              onNotify('Резервная копия сохранена в Загрузки');
            }}
            className={`inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs font-semibold whitespace-nowrap ${
              supportsShareFile
                ? 'border border-slate-300 bg-white text-slate-800 hover:bg-slate-50'
                : 'bg-slate-900 text-white hover:bg-slate-800'
            }`}
          >
            <Download className="h-4 w-4 shrink-0" />
            <span>Скачать копию (.json)</span>
          </button>

          <button
            type="button"
            disabled={entries.length === 0}
            onClick={() => {
              downloadIncomeCSV(entries);
              onNotify('Таблица CSV скачана');
            }}
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-xs font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-40 whitespace-nowrap"
          >
            <FileSpreadsheet className="h-4 w-4 shrink-0" />
            <span>Таблица Excel (.csv)</span>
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
            <span>Восстановить из файла</span>
          </button>
        </div>

        <input
          ref={fileInputRef}
          type="file"
          accept=".json,application/json"
          className="hidden"
          onChange={async (e) => {
            const file = e.target.files?.[0];
            e.target.value = '';
            if (!file) return;
            try {
              const text = await file.text();
              const parsed = parseBackupText(text);
              setPendingRestore(parsed);
              setRestoreError(null);
            } catch (err) {
              setPendingRestore(null);
              setRestoreError(
                err instanceof Error
                  ? err.message
                  : 'Не удалось прочитать файл копии'
              );
            }
          }}
        />

        {restoreError && (
          <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-semibold text-red-700">
            {restoreError}
          </div>
        )}

        {pendingRestore && (
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 space-y-3">
            <div className="text-xs text-slate-700">
              Найдено записей в файле:{' '}
              <strong className="text-slate-900">
                {pendingRestore.entries.length}
              </strong>
              {pendingRestore.tariffs ? ' · включая настройки тарифов' : ''}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  onImportBackup(
                    pendingRestore.entries,
                    pendingRestore.tariffs,
                    'merge'
                  );
                  setPendingRestore(null);
                }}
                className="min-h-[40px] rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800"
              >
                Добавить к текущим
              </button>
              <button
                type="button"
                onClick={() => {
                  onImportBackup(
                    pendingRestore.entries,
                    pendingRestore.tariffs,
                    'replace'
                  );
                  setPendingRestore(null);
                }}
                className="min-h-[40px] rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-100"
              >
                Заменить всё
              </button>
              <button
                type="button"
                onClick={() => setPendingRestore(null)}
                className="min-h-[40px] rounded-xl px-3 py-2 text-xs font-semibold text-slate-500 hover:text-slate-900"
              >
                Отмена
              </button>
            </div>
          </div>
        )}
      </section>

      <EditIncomeEntryModal
        entry={editingEntry}
        tariffs={tariffs}
        onClose={() => setEditingEntry(null)}
        onSave={onUpdateEntry}
      />
    </div>
  );
};
