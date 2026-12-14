import React, { useEffect, useState } from 'react';
import { Play, RotateCcw, Square } from 'lucide-react';
import { formatMoney } from '../utils/calculations';
import { loadShiftTimerStart, saveShiftTimerStart } from '../utils/storage';

interface ShiftTimerWidgetProps {
  subsequentHourRate: number;
  onApplyElapsed: (hours: number, minutes: number) => void;
}

function formatHMS(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const s = safe % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function formatMS(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function formatClockTime(timestamp: number): string {
  const d = new Date(timestamp);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

export const ShiftTimerWidget: React.FC<ShiftTimerWidgetProps> = ({
  subsequentHourRate,
  onApplyElapsed,
}) => {
  const [startedAt, setStartedAt] = useState<number | null>(() =>
    loadShiftTimerStart()
  );
  const [now, setNow] = useState<number>(() => Date.now());

  useEffect(() => {
    if (startedAt === null) return;

    setNow(Date.now());
    const tick = () => setNow(Date.now());
    const interval = window.setInterval(tick, 1000);

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        tick();
      }
    };

    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('focus', tick);

    return () => {
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('focus', tick);
    };
  }, [startedAt]);

  const handleStart = () => {
    const ts = Date.now();
    saveShiftTimerStart(ts);
    setStartedAt(ts);
    setNow(ts);
  };

  const handleReset = () => {
    saveShiftTimerStart(null);
    setStartedAt(null);
  };

  const handleStopAndApply = () => {
    if (startedAt === null) return;
    const elapsedSeconds = Math.max(0, Math.floor((Date.now() - startedAt) / 1000));
    const totalMinutes =
      elapsedSeconds > 0 && elapsedSeconds < 60
        ? 1
        : Math.min(24 * 60, Math.floor(elapsedSeconds / 60));
    const hours = Math.min(24, Math.floor(totalMinutes / 60));
    const minutes = totalMinutes >= 24 * 60 ? 0 : totalMinutes % 60;

    saveShiftTimerStart(null);
    setStartedAt(null);
    onApplyElapsed(hours, minutes);
  };

  if (startedAt === null) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5">
        <div className="min-w-0">
          <div className="text-xs font-bold text-slate-900">Таймер смены</div>
          <div className="text-[11px] text-slate-500">
            Отсечка 1-го часа и четвертей по 15 мин
          </div>
        </div>
        <button
          type="button"
          onClick={handleStart}
          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white transition-transform duration-100 active:scale-[0.98] hover:bg-slate-800 whitespace-nowrap shrink-0"
        >
          <Play className="h-3.5 w-3.5 fill-current" />
          <span>Старт заказа</span>
        </button>
      </div>
    );
  }

  const elapsedSeconds = Math.max(0, Math.floor((now - startedAt) / 1000));
  const isFirstHour = elapsedSeconds < 3600;
  const quarterRate = Math.round(subsequentHourRate / 4);

  let hintText = '';
  let progressPercent = 0;

  if (isFirstHour) {
    const remainingToOvertime = 3600 - elapsedSeconds;
    hintText = `Идёт 1-й час (минималка). До начала переработки: ${formatMS(remainingToOvertime)}`;
    progressPercent = Math.min(100, (elapsedSeconds / 3600) * 100);
  } else {
    const elapsedInQuarter = elapsedSeconds % 900;
    const remainingInQuarter = 900 - elapsedInQuarter;
    hintText = `До следующей четверти (+${formatMoney(quarterRate)} лей/чел.) осталось: ${formatMS(remainingInQuarter)}`;
    progressPercent = Math.min(100, (elapsedInQuarter / 900) * 100);
  }

  return (
    <div className="rounded-xl border border-amber-300 bg-amber-50/80 p-3.5 space-y-3">
      <div className="flex items-center justify-between gap-3">
        <div>
          <div className="text-[11px] font-semibold text-amber-900">
            Таймер смены · Старт в {formatClockTime(startedAt)}
          </div>
          <div className="mt-0.5 font-mono text-2xl font-extrabold text-slate-900 tabular-nums">
            {formatHMS(elapsedSeconds)}
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={handleStopAndApply}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-slate-900 px-3 py-2 text-xs font-semibold text-white transition-transform duration-100 active:scale-[0.98] hover:bg-slate-800 whitespace-nowrap"
          >
            <Square className="h-3.5 w-3.5 fill-current" />
            <span>Стоп и в расчёт</span>
          </button>
          <button
            type="button"
            onClick={handleReset}
            aria-label="Сбросить таймер смены"
            title="Сброс"
            className="inline-flex min-h-[44px] items-center gap-1 rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Сброс</span>
          </button>
        </div>
      </div>

      <div className="space-y-1.5">
        <div className="text-xs font-semibold text-slate-800 tabular-nums">
          {hintText}
        </div>
        <div className="h-2 w-full overflow-hidden rounded-full bg-amber-200/70">
          <div
            className="h-full rounded-full bg-amber-600 transition-[width] duration-300"
            style={{ width: `${progressPercent}%` }}
          />
        </div>
      </div>
    </div>
  );
};
