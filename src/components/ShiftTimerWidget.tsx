import React, { useEffect, useState } from 'react';
import { Play, RotateCcw, Square, Timer } from 'lucide-react';
import { AppLanguage } from '../types/calculator';
import { formatElapsedSpoken } from '../utils/calculations';
import { tr } from '../utils/i18n';
import { loadShiftTimerStart, saveShiftTimerStart } from '../utils/storage';

interface ShiftTimerWidgetProps {
  lang: AppLanguage;
  onStartOrder: () => void;
  onApplyElapsed: (hours: number, minutes: number) => void;
}

function formatHMS(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const s = safe % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function formatClockTime(timestamp: number): string {
  const d = new Date(timestamp);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

export const ShiftTimerWidget: React.FC<ShiftTimerWidgetProps> = ({
  lang,
  onStartOrder,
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
    onStartOrder();
  };

  const handleReset = () => {
    saveShiftTimerStart(null);
    setStartedAt(null);
  };

  const handleStopAndApply = () => {
    if (startedAt === null) return;
    const elapsedSeconds = Math.max(
      0,
      Math.floor((Date.now() - startedAt) / 1000)
    );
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
      <div className="rounded-2xl border border-slate-800 bg-[#0F172A] p-3.5 sm:p-4 text-white shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/10 text-[#FACC15]">
              <Timer className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <div className="text-sm font-extrabold text-white">
                {tr(lang, 'Таймер почасовой работы', 'Cronometru lucru pe oră')}
              </div>
              <div className="text-xs text-slate-300">
                {tr(
                  lang,
                  'Минималка — 1 час, далее по 15 мин',
                  'Comandă minimă — 1 oră, apoi la fiecare 15 min'
                )}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={handleStart}
            className="inline-flex min-h-[52px] w-full sm:w-auto items-center justify-center gap-2 rounded-xl bg-[#FACC15] px-5 py-3 text-sm font-extrabold text-slate-950 transition-transform duration-100 active:scale-[0.98] hover:bg-yellow-300 whitespace-nowrap shrink-0"
          >
            <Play className="h-4 w-4 fill-current" />
            <span>{tr(lang, 'Старт заказа', 'Start comandă')}</span>
          </button>
        </div>
      </div>
    );
  }

  const elapsedSeconds = Math.max(0, Math.floor((now - startedAt) / 1000));
  const spokenElapsed = formatElapsedSpoken(elapsedSeconds, lang);

  return (
    <div className="rounded-2xl border-2 border-[#FACC15] bg-[#0F172A] p-4 text-white shadow-sm space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="text-xs font-semibold text-[#FACC15]">
            {tr(
              lang,
              `Почасовой таймер · Старт в ${formatClockTime(startedAt)}`,
              `Cronometru pe oră · Pornit la ${formatClockTime(startedAt)}`
            )}
          </div>
          <div className="mt-0.5 font-mono text-3xl font-extrabold text-white tabular-nums">
            {formatHMS(elapsedSeconds)}
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleStopAndApply}
            className="inline-flex min-h-[48px] items-center gap-1.5 rounded-xl bg-[#FACC15] px-4 py-2.5 text-xs sm:text-sm font-extrabold text-slate-950 transition-transform duration-100 active:scale-[0.98] hover:bg-yellow-300 whitespace-nowrap"
          >
            <Square className="h-3.5 w-3.5 fill-current" />
            <span>{tr(lang, 'Стоп и в расчёт', 'Stop / Finalizează')}</span>
          </button>
          <button
            type="button"
            onClick={handleReset}
            aria-label={tr(
              lang,
              'Сбросить таймер заказа',
              'Resetează cronometrul comenzii'
            )}
            title={tr(lang, 'Сброс', 'Resetează')}
            className="inline-flex min-h-[48px] items-center gap-1.5 rounded-xl border border-white/15 bg-white/10 px-3 py-2.5 text-xs font-semibold text-white hover:bg-white/20 whitespace-nowrap"
          >
            <RotateCcw className="h-4 w-4" />
            <span className="hidden sm:inline">
              {tr(lang, 'Сброс', 'Resetează')}
            </span>
          </button>
        </div>
      </div>

      <div className="border-t border-white/10 pt-2.5 space-y-0.5">
        <div className="text-sm font-bold text-white tabular-nums">
          {spokenElapsed}
        </div>
        <div className="text-xs text-slate-400">
          {tr(
            lang,
            'Минималка — 1 час, далее по 15 мин',
            'Comandă minimă — 1 oră, apoi la fiecare 15 min'
          )}
        </div>
      </div>
    </div>
  );
};
