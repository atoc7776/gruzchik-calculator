import React, { useEffect, useState } from 'react';
import { Pause, Play, RotateCcw, Square, Timer } from 'lucide-react';
import { AppLanguage, ShiftTimerState } from '../types/calculator';
import { formatElapsedSpoken } from '../utils/calculations';
import { tr } from '../utils/i18n';

interface ShiftTimerWidgetProps {
  lang: AppLanguage;
  timerState: ShiftTimerState;
  onStartOrder: () => void;
  onPauseOrder: () => void;
  onResumeOrder: () => void;
  onResetTimer: () => void;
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
  timerState,
  onStartOrder,
  onPauseOrder,
  onResumeOrder,
  onResetTimer,
  onApplyElapsed,
}) => {
  const { startedAt, accumulatedSeconds, isPaused } = timerState;
  const isRunning = startedAt !== null && !isPaused;
  const isActive = isRunning || isPaused || accumulatedSeconds > 0;

  const [now, setNow] = useState<number>(() => Date.now());

  useEffect(() => {
    if (!isRunning) return;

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
  }, [isRunning, startedAt]);

  const handleStopAndApply = () => {
    if (!isActive) return;
    const currentSegmentSeconds =
      isRunning && startedAt !== null
        ? Math.max(0, Math.floor((Date.now() - startedAt) / 1000))
        : 0;
    const elapsedSeconds = Math.max(
      0,
      accumulatedSeconds + currentSegmentSeconds
    );
    const totalMinutes =
      elapsedSeconds > 0 && elapsedSeconds < 60
        ? 1
        : Math.min(24 * 60, Math.floor(elapsedSeconds / 60));
    const hours = Math.min(24, Math.floor(totalMinutes / 60));
    const minutes = totalMinutes >= 24 * 60 ? 0 : totalMinutes % 60;

    onApplyElapsed(hours, minutes);
  };

  if (!isActive) {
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
            onClick={onStartOrder}
            className="inline-flex min-h-[52px] w-full sm:w-auto items-center justify-center gap-2 rounded-xl bg-[#FACC15] px-5 py-3 text-sm font-extrabold text-slate-950 transition-transform duration-100 active:scale-[0.98] hover:bg-yellow-300 whitespace-nowrap shrink-0"
          >
            <Play className="h-4 w-4 fill-current" />
            <span>{tr(lang, 'Старт заказа', 'Start comandă')}</span>
          </button>
        </div>
      </div>
    );
  }

  const runningSegmentSeconds =
    isRunning && startedAt !== null
      ? Math.max(0, Math.floor((now - startedAt) / 1000))
      : 0;
  const elapsedSeconds = Math.max(0, accumulatedSeconds + runningSegmentSeconds);
  const spokenElapsed = formatElapsedSpoken(elapsedSeconds, lang);

  return (
    <div
      className={`rounded-2xl border-2 ${
        isPaused ? 'border-amber-400/70' : 'border-[#FACC15]'
      } bg-[#0F172A] p-4 text-white shadow-sm space-y-3`}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="text-xs font-semibold text-[#FACC15]">
            {isPaused
              ? tr(
                  lang,
                  'Почасовой таймер · На паузе',
                  'Cronometru pe oră · În pauză'
                )
              : startedAt !== null
                ? tr(
                    lang,
                    `Почасовой таймер · Старт в ${formatClockTime(startedAt)}`,
                    `Cronometru pe oră · Pornit la ${formatClockTime(startedAt)}`
                  )
                : tr(lang, 'Почасовой таймер', 'Cronometru pe oră')}
          </div>
          <div className="mt-0.5 font-mono text-3xl font-extrabold text-white tabular-nums">
            {formatHMS(elapsedSeconds)}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {isPaused ? (
            <button
              type="button"
              onClick={onResumeOrder}
              className="inline-flex min-h-[48px] items-center gap-1.5 rounded-xl border border-emerald-400/40 bg-emerald-500/20 px-3.5 py-2.5 text-xs sm:text-sm font-bold text-emerald-200 transition-transform duration-100 active:scale-[0.98] hover:bg-emerald-500/30 whitespace-nowrap"
            >
              <Play className="h-3.5 w-3.5 fill-current" />
              <span>{tr(lang, 'Продолжить', 'Continuă')}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onPauseOrder}
              className="inline-flex min-h-[48px] items-center gap-1.5 rounded-xl border border-white/20 bg-white/10 px-3.5 py-2.5 text-xs sm:text-sm font-bold text-white transition-transform duration-100 active:scale-[0.98] hover:bg-white/20 whitespace-nowrap"
            >
              <Pause className="h-3.5 w-3.5" />
              <span>{tr(lang, 'Пауза', 'Pauză')}</span>
            </button>
          )}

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
            onClick={onResetTimer}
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
