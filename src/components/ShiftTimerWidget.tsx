import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Clock,
  Pause,
  Play,
  RotateCcw,
  Square,
  Timer,
  X,
} from 'lucide-react';
import {
  AppLanguage,
  CalculatorState,
  ShiftTimerState,
  TariffSettings,
} from '../types/calculator';
import {
  calculateOrder,
  formatDuration,
  formatElapsedSpoken,
  formatMoney,
} from '../utils/calculations';
import { getCurrency, tr } from '../utils/i18n';

interface ShiftTimerWidgetProps {
  lang: AppLanguage;
  timerState: ShiftTimerState;
  calcState: CalculatorState;
  tariffs: TariffSettings;
  onStartOrder: (customStartedAt?: number) => void;
  onAdjustStart: (newStartedAt: number) => void;
  onPauseOrder: () => void;
  onResumeOrder: () => void;
  onResetTimer: () => void;
  onApplyElapsed: (hours: number, minutes: number) => void;
  onNotify?: (message: string) => void;
}

const QUICK_OFFSETS_MIN = [5, 10, 15, 30, 45, 60] as const;
const MAX_ELAPSED_MS = 24 * 60 * 60 * 1000;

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

function isBeforeToday(timestamp: number, nowTs: number): boolean {
  const startOfToday = new Date(nowTs);
  startOfToday.setHours(0, 0, 0, 0);
  return timestamp < startOfToday.getTime();
}

function formatStartDisplay(
  timestamp: number,
  nowTs: number,
  lang: AppLanguage
): string {
  const clock = formatClockTime(timestamp);
  if (!isBeforeToday(timestamp, nowTs)) {
    return lang === 'ro' ? `Pornit la ${clock}` : `Старт в ${clock}`;
  }
  const d = new Date(timestamp);
  const datePart = `${String(d.getDate()).padStart(2, '0')}.${String(
    d.getMonth() + 1
  ).padStart(2, '0')}`;
  return lang === 'ro'
    ? `Pornit ${datePart} la ${clock}`
    : `Старт ${datePart} в ${clock}`;
}

function formatEarlierConfirmLabel(
  timestamp: number,
  nowTs: number,
  lang: AppLanguage
): string {
  const clock = formatClockTime(timestamp);
  const startOfYesterday = new Date(nowTs);
  startOfYesterday.setHours(0, 0, 0, 0);
  startOfYesterday.setDate(startOfYesterday.getDate() - 1);

  if (timestamp >= startOfYesterday.getTime()) {
    return lang === 'ro' ? `ieri, ${clock}` : `вчера, ${clock}`;
  }
  const d = new Date(timestamp);
  const datePart = `${String(d.getDate()).padStart(2, '0')}.${String(
    d.getMonth() + 1
  ).padStart(2, '0')}`;
  return `${datePart}, ${clock}`;
}

function formatOffsetLabel(offsetMin: number, lang: AppLanguage): string {
  if (offsetMin === 60) {
    return lang === 'ro' ? '-1 h' : '-1 ч';
  }
  return lang === 'ro' ? `-${offsetMin} min` : `-${offsetMin} мин`;
}

export const ShiftTimerWidget: React.FC<ShiftTimerWidgetProps> = ({
  lang,
  timerState,
  calcState,
  tariffs,
  onStartOrder,
  onAdjustStart,
  onPauseOrder,
  onResumeOrder,
  onResetTimer,
  onApplyElapsed,
  onNotify,
}) => {
  const { startedAt, accumulatedSeconds, isPaused } = timerState;
  const isRunning = startedAt !== null && !isPaused;
  const isActive = isRunning || isPaused || accumulatedSeconds > 0;
  const cur = getCurrency(lang);

  const [now, setNow] = useState<number>(() => Date.now());
  const [showStartPicker, setShowStartPicker] = useState(false);
  const [manualTime, setManualTime] = useState<string>(() =>
    formatClockTime(Date.now())
  );
  const [pickerError, setPickerError] = useState<string | null>(null);
  const [pendingEarlierTs, setPendingEarlierTs] = useState<number | null>(null);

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

  const getCurrentElapsedSeconds = (nowTs: number): number => {
    if (!isActive) return 0;
    const runningSeg =
      isRunning && startedAt !== null
        ? Math.max(0, Math.floor((nowTs - startedAt) / 1000))
        : 0;
    return Math.max(0, accumulatedSeconds + runningSeg);
  };

  const elapsedSeconds = getCurrentElapsedSeconds(now);
  const effectiveStartTs = isActive ? now - elapsedSeconds * 1000 : now;

  const liveBilling = useMemo(() => {
    if (!isActive) return null;
    const totalMinutes =
      elapsedSeconds > 0 && elapsedSeconds < 60
        ? 1
        : Math.min(24 * 60, Math.floor(elapsedSeconds / 60));
    const hours = Math.min(24, Math.floor(totalMinutes / 60));
    const minutes = totalMinutes >= 24 * 60 ? 0 : totalMinutes % 60;

    const previewState: CalculatorState = calcState.hourlyIndividualEnabled
      ? {
          ...calcState,
          hourlyEnabled: true,
          hours,
          minutes,
          hourlyMemberDurations: calcState.hourlyMemberDurations.map((d, idx) =>
            idx === calcState.hourlyMyMemberIndex ? { hours, minutes } : d
          ),
        }
      : {
          ...calcState,
          hourlyEnabled: true,
          hours,
          minutes,
        };

    const result = calculateOrder(previewState, tariffs);
    const billedMinutes =
      result.billedMinutes > 0
        ? result.billedMinutes
        : 60 + Math.ceil(Math.max(0, totalMinutes - 60) / 15) * 15;

    return {
      totalMinutes,
      billedMinutes,
      grandTotal: result.grandTotal,
      hourlyTotal: result.hourlyTotal,
    };
  }, [isActive, elapsedSeconds, calcState, tariffs]);

  const openPicker = () => {
    if (showStartPicker) {
      setShowStartPicker(false);
      setPickerError(null);
      setPendingEarlierTs(null);
      return;
    }
    const nowTs = Date.now();
    setNow(nowTs);
    const currentElapsed = getCurrentElapsedSeconds(nowTs);
    const seedTs = isActive ? nowTs - currentElapsed * 1000 : nowTs;
    setManualTime(formatClockTime(seedTs));
    setPickerError(null);
    setPendingEarlierTs(null);
    setShowStartPicker(true);
  };

  const commitStartTimestamp = (targetTs: number) => {
    const nowTs = Date.now();
    if (targetTs > nowTs) {
      setPickerError(
        tr(
          lang,
          'Время начала не может быть в будущем',
          'Ora de start nu poate fi în viitor'
        )
      );
      return;
    }
    if (nowTs - targetTs > MAX_ELAPSED_MS) {
      setPickerError(
        tr(
          lang,
          'Максимальная длительность таймера — 24 часа',
          'Durata maximă a cronometrului este de 24 de ore'
        )
      );
      return;
    }

    setNow(nowTs);
    setPickerError(null);
    setPendingEarlierTs(null);

    if (isActive) {
      onAdjustStart(targetTs);
      setManualTime(formatClockTime(targetTs));
      onNotify?.(
        tr(
          lang,
          `Время старта изменено на ${formatClockTime(targetTs)}`,
          `Ora de start a fost schimbată la ${formatClockTime(targetTs)}`
        )
      );
    } else {
      onStartOrder(targetTs);
      setShowStartPicker(false);
      onNotify?.(
        tr(
          lang,
          `Таймер запущен с ${formatClockTime(targetTs)}`,
          `Cronometrul a pornit de la ${formatClockTime(targetTs)}`
        )
      );
    }
  };

  const handleQuickOffset = (offsetMinutes: number) => {
    const nowTs = Date.now();
    setNow(nowTs);
    const currentElapsed = getCurrentElapsedSeconds(nowTs);
    const baseTs = isActive ? nowTs - currentElapsed * 1000 : nowTs;
    const targetTs = baseTs - offsetMinutes * 60 * 1000;

    setPickerError(null);

    if (nowTs - targetTs > MAX_ELAPSED_MS) {
      setPendingEarlierTs(null);
      setPickerError(
        tr(
          lang,
          'Максимальная длительность таймера — 24 часа',
          'Durata maximă a cronometrului este de 24 de ore'
        )
      );
      return;
    }

    if (isBeforeToday(targetTs, nowTs)) {
      setPendingEarlierTs(targetTs);
      return;
    }

    commitStartTimestamp(targetTs);
  };

  const handleManualTimeSubmit = (e?: React.FormEvent) => {
    e?.preventDefault();
    const nowTs = Date.now();
    setNow(nowTs);

    const match = /^(\d{1,2}):(\d{2})$/.exec(manualTime.trim());
    if (!match) {
      setPendingEarlierTs(null);
      setPickerError(
        tr(
          lang,
          'Введите корректное время (ЧЧ:ММ)',
          'Introdu o oră validă (HH:MM)'
        )
      );
      return;
    }

    const hh = Number(match[1]);
    const mm = Number(match[2]);
    if (hh < 0 || hh > 23 || mm < 0 || mm > 59) {
      setPendingEarlierTs(null);
      setPickerError(
        tr(
          lang,
          'Введите корректное время (ЧЧ:ММ)',
          'Introdu o oră validă (HH:MM)'
        )
      );
      return;
    }

    const candidate = new Date(nowTs);
    candidate.setHours(hh, mm, 0, 0);
    const candidateTs = candidate.getTime();

    if (candidateTs > nowTs) {
      setPendingEarlierTs(null);
      setPickerError(
        tr(
          lang,
          'Время начала не может быть в будущем',
          'Ora de start nu poate fi în viitor'
        )
      );
      return;
    }

    commitStartTimestamp(candidateTs);
  };

  const handleStopAndApply = () => {
    if (!isActive) return;
    const nowTs = Date.now();
    const totalSeconds = getCurrentElapsedSeconds(nowTs);
    const totalMinutes =
      totalSeconds > 0 && totalSeconds < 60
        ? 1
        : Math.min(24 * 60, Math.floor(totalSeconds / 60));
    const hours = Math.min(24, Math.floor(totalMinutes / 60));
    const minutes = totalMinutes >= 24 * 60 ? 0 : totalMinutes % 60;

    setShowStartPicker(false);
    setPickerError(null);
    setPendingEarlierTs(null);
    onApplyElapsed(hours, minutes);
  };

  const handleReset = () => {
    setShowStartPicker(false);
    setPickerError(null);
    setPendingEarlierTs(null);
    onResetTimer();
  };

  const renderStartPickerPanel = () => {
    if (!showStartPicker) return null;

    const currentMaxTime = formatClockTime(now);

    return (
      <div className="border-t border-white/10 pt-3 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="text-xs font-bold text-[#FACC15]">
            {isActive
              ? tr(
                  lang,
                  'Сдвинуть время начала',
                  'Ajustează ora de start'
                )
              : tr(
                  lang,
                  'Запустить таймер задним числом',
                  'Pornește cronometrul retroactiv'
                )}
          </div>
          <button
            type="button"
            onClick={() => {
              setShowStartPicker(false);
              setPickerError(null);
              setPendingEarlierTs(null);
            }}
            aria-label={tr(lang, 'Закрыть', 'Închide')}
            className="flex h-7 w-7 items-center justify-center rounded-lg text-slate-400 hover:bg-white/10 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Quick negative offset buttons */}
        <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5">
          {QUICK_OFFSETS_MIN.map((offsetMin) => (
            <button
              key={offsetMin}
              type="button"
              onClick={() => handleQuickOffset(offsetMin)}
              className="min-h-[40px] rounded-lg border border-white/15 bg-white/10 px-2 py-1.5 font-mono text-xs font-bold text-white transition-colors hover:border-[#FACC15]/70 hover:bg-[#FACC15]/15 hover:text-[#FACC15] active:scale-[0.98]"
            >
              {formatOffsetLabel(offsetMin, lang)}
            </button>
          ))}
        </div>

        {/* Manual HH:MM input */}
        <form
          onSubmit={handleManualTimeSubmit}
          className="flex flex-wrap items-center gap-2"
        >
          <label className="flex items-center gap-2 text-xs font-medium text-slate-300">
            <span className="whitespace-nowrap">
              {tr(lang, 'Время старта:', 'Ora de start:')}
            </span>
            <input
              type="time"
              value={manualTime}
              max={currentMaxTime}
              onChange={(e) => {
                setManualTime(e.target.value);
                setPickerError(null);
                setPendingEarlierTs(null);
              }}
              aria-label={tr(lang, 'Время начала (ЧЧ:ММ)', 'Ora de start (HH:MM)')}
              className="h-10 rounded-lg border border-white/20 bg-slate-800 px-2.5 font-mono text-sm font-bold text-white [color-scheme:dark] focus:border-[#FACC15] focus:outline-none"
            />
          </label>

          <button
            type="submit"
            className="inline-flex min-h-[40px] items-center justify-center rounded-lg bg-[#FACC15] px-4 py-1.5 text-xs font-extrabold text-slate-950 transition-colors hover:bg-yellow-300 whitespace-nowrap"
          >
            {isActive
              ? tr(lang, 'Применить', 'Aplică')
              : tr(lang, 'Запустить', 'Pornește')}
          </button>
        </form>

        {/* Future time / validation error */}
        {pickerError && (
          <div
            role="alert"
            className="flex items-center gap-2 rounded-lg border border-rose-400/40 bg-rose-500/15 px-3 py-2 text-xs font-semibold text-rose-200"
          >
            <AlertTriangle className="h-4 w-4 shrink-0 text-rose-300" />
            <span>{pickerError}</span>
          </div>
        )}

        {/* Previous day confirmation */}
        {pendingEarlierTs !== null && (
          <div className="rounded-lg border border-amber-400/50 bg-amber-500/15 px-3 py-2.5 space-y-2">
            <div className="flex items-start gap-2 text-xs font-semibold text-amber-100">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
              <span>
                {tr(
                  lang,
                  `Выбранное время (${formatEarlierConfirmLabel(pendingEarlierTs, now, lang)}) раньше сегодняшнего дня. Продолжить?`,
                  `Ora aleasă (${formatEarlierConfirmLabel(pendingEarlierTs, now, lang)}) este înainte de ziua de azi. Continui?`
                )}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => commitStartTimestamp(pendingEarlierTs)}
                className="min-h-[34px] rounded-lg bg-amber-400 px-3 py-1 text-xs font-extrabold text-slate-950 hover:bg-amber-300"
              >
                {tr(lang, 'Подтвердить', 'Confirmă')}
              </button>
              <button
                type="button"
                onClick={() => setPendingEarlierTs(null)}
                className="min-h-[34px] rounded-lg border border-white/20 bg-white/10 px-3 py-1 text-xs font-semibold text-white hover:bg-white/20"
              >
                {tr(lang, 'Отмена', 'Anulează')}
              </button>
            </div>
          </div>
        )}
      </div>
    );
  };

  if (!isActive) {
    return (
      <div className="rounded-2xl border border-slate-800 bg-[#0F172A] p-3.5 sm:p-4 text-white shadow-sm space-y-3">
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

          <div className="flex items-center gap-2 shrink-0 w-full sm:w-auto">
            <button
              type="button"
              onClick={openPicker}
              aria-expanded={showStartPicker}
              className={`inline-flex min-h-[52px] items-center justify-center gap-1.5 rounded-xl border px-3.5 py-3 text-xs sm:text-sm font-bold transition-colors whitespace-nowrap ${
                showStartPicker
                  ? 'border-[#FACC15] bg-[#FACC15]/15 text-[#FACC15]'
                  : 'border-white/20 bg-white/10 text-white hover:bg-white/20'
              }`}
            >
              <Clock className="h-4 w-4 shrink-0" />
              <span>{tr(lang, 'Старт с…', 'Start de la…')}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setShowStartPicker(false);
                setPickerError(null);
                setPendingEarlierTs(null);
                onStartOrder();
              }}
              className="inline-flex min-h-[52px] flex-1 sm:flex-none items-center justify-center gap-2 rounded-xl bg-[#FACC15] px-5 py-3 text-sm font-extrabold text-slate-950 transition-transform duration-100 active:scale-[0.98] hover:bg-yellow-300 whitespace-nowrap"
            >
              <Play className="h-4 w-4 fill-current" />
              <span>{tr(lang, 'Старт заказа', 'Start comandă')}</span>
            </button>
          </div>
        </div>

        {renderStartPickerPanel()}
      </div>
    );
  }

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
                  `Почасовой таймер · На паузе (${formatStartDisplay(effectiveStartTs, now, lang)})`,
                  `Cronometru pe oră · În pauză (${formatStartDisplay(effectiveStartTs, now, lang)})`
                )
              : tr(
                  lang,
                  `Почасовой таймер · ${formatStartDisplay(effectiveStartTs, now, lang)}`,
                  `Cronometru pe oră · ${formatStartDisplay(effectiveStartTs, now, lang)}`
                )}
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
            onClick={openPicker}
            aria-expanded={showStartPicker}
            title={tr(lang, 'Изменить время старта', 'Modifică ora de start')}
            className={`inline-flex min-h-[48px] items-center gap-1.5 rounded-xl border px-3 py-2.5 text-xs sm:text-sm font-bold transition-colors whitespace-nowrap ${
              showStartPicker
                ? 'border-[#FACC15] bg-[#FACC15]/15 text-[#FACC15]'
                : 'border-white/20 bg-white/10 text-white hover:bg-white/20'
            }`}
          >
            <Clock className="h-3.5 w-3.5 shrink-0" />
            <span>{tr(lang, 'Старт с…', 'Start de la…')}</span>
          </button>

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
            title={tr(lang, 'Сбросить таймер', 'Resetează cronometrul')}
            className="inline-flex min-h-[48px] items-center gap-1.5 rounded-xl border border-white/15 bg-white/10 px-3 py-2.5 text-xs font-semibold text-white hover:bg-rose-500/20 hover:border-rose-400/50 hover:text-rose-200 whitespace-nowrap"
          >
            <RotateCcw className="h-4 w-4" />
            <span className="hidden sm:inline">
              {tr(lang, 'Сброс', 'Resetează')}
            </span>
          </button>
        </div>
      </div>

      {renderStartPickerPanel()}

      <div className="border-t border-white/10 pt-2.5 space-y-1">
        <div className="text-sm font-bold text-white tabular-nums">
          {spokenElapsed}
        </div>
        {liveBilling && (
          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-0.5 text-xs">
            <span className="text-slate-300 tabular-nums">
              {tr(
                lang,
                `К оплате (шаг 15 мин): ${formatDuration(liveBilling.billedMinutes, lang)}`,
                `De achitat (pas 15 min): ${formatDuration(liveBilling.billedMinutes, lang)}`
              )}
            </span>
            <span className="font-mono text-sm font-extrabold text-[#FACC15] tabular-nums">
              {formatMoney(liveBilling.grandTotal)} {cur}
            </span>
          </div>
        )}
        <div className="text-[11px] text-slate-400">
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
