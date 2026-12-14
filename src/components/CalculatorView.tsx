import React, { useMemo, useState } from 'react';
import {
  Calendar,
  Check,
  ChevronDown,
  FileText,
  Moon,
  Package,
  Piano,
  Plus,
  RotateCcw,
  Timer,
  Trash2,
  Users,
  Wallet,
} from 'lucide-react';
import {
  CalculationResult,
  CalculatorState,
  TariffSettings,
} from '../types/calculator';
import {
  formatDuration,
  formatEstimateText,
  formatMoney,
} from '../utils/calculations';
import { MessengerShareButtons } from './MessengerShareButtons';
import { NumericInput } from './NumericInput';
import { ShiftTimerWidget } from './ShiftTimerWidget';
import { StepperInput } from './StepperInput';
import { ToggleSwitch } from './ToggleSwitch';

interface CalculatorViewProps {
  state: CalculatorState;
  calc: CalculationResult;
  tariffs: TariffSettings;
  onChange: React.Dispatch<React.SetStateAction<CalculatorState>>;
  onReset: () => void;
  onOpenEstimate: () => void;
  onSaveToIncome: () => void;
}

export const CalculatorView: React.FC<CalculatorViewProps> = ({
  state,
  calc,
  tariffs,
  onChange,
  onReset,
  onOpenEstimate,
  onSaveToIncome,
}) => {
  const [tipsSectionOpen, setTipsSectionOpen] = useState(false);

  const update = (patch: Partial<CalculatorState>) => {
    onChange((prev) => ({ ...prev, ...patch }));
  };

  const estimateText = useMemo(
    () => formatEstimateText(state, calc, tariffs),
    [state, calc, tariffs]
  );

  const hasTipsOrExpenses = state.tipsAmount > 0 || state.expensesAmount > 0;
  const showShareHint =
    hasTipsOrExpenses &&
    (calc.myShareTotal !== calc.baseMyShareTotal || calc.myShareTotal > 0);

  const shareAdjustmentHint = useMemo(() => {
    if (!showShareHint) return '';
    const parts: string[] = [];
    if (state.tipsAmount > 0) {
      parts.push(`чаевых +${formatMoney(calc.tipsPerLoader)}`);
    }
    if (state.expensesAmount > 0) {
      parts.push(`расхода −${formatMoney(calc.expensesPerLoader)}`);
    }
    return parts.length > 0 ? `с учётом ${parts.join(' и ')} на чел.` : '';
  }, [
    showShareHint,
    state.tipsAmount,
    state.expensesAmount,
    calc.tipsPerLoader,
    calc.expensesPerLoader,
  ]);

  const handleMinutesStep = (nextMinutes: number) => {
    if (nextMinutes >= 60) {
      update({ hours: Math.min(24, state.hours + 1), minutes: 0 });
    } else if (nextMinutes < 0) {
      if (state.hours > 0) {
        update({ hours: state.hours - 1, minutes: 55 });
      } else {
        update({ minutes: 0 });
      }
    } else {
      update({ minutes: nextMinutes });
    }
  };

  const effectiveWalkUpHours = state.walkUpSynced
    ? Math.floor(calc.billedMinutes / 60)
    : state.walkUpHours;
  const effectiveWalkUpMinutes = state.walkUpSynced
    ? calc.billedMinutes % 60
    : state.walkUpMinutes;

  const setWalkUpTotalMinutes = (rawMins: number) => {
    const clamped = Math.max(0, Math.min(24 * 60, rawMins));
    onChange((prev) => {
      const prevTotalMinutes = prev.hours * 60 + prev.minutes;
      const expandMain = clamped > prevTotalMinutes;
      return {
        ...prev,
        walkUpSynced: false,
        walkUpHours: Math.floor(clamped / 60),
        walkUpMinutes: clamped % 60,
        ...(expandMain
          ? {
              hours: Math.floor(clamped / 60),
              minutes: clamped % 60,
            }
          : {}),
      };
    });
  };

  const handleWalkUpMinutesStep = (nextMin: number) => {
    const currentTotal = effectiveWalkUpHours * 60 + effectiveWalkUpMinutes;
    const diff = nextMin - effectiveWalkUpMinutes;
    setWalkUpTotalMinutes(currentTotal + diff);
  };

  const handleAddHeavyItem = () => {
    const newItem = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      title: '',
      price: 0,
    };
    update({ heavyItems: [...state.heavyItems, newItem] });
  };

  const handleUpdateHeavyItem = (
    id: string,
    patch: Partial<{ title: string; price: number }>
  ) => {
    update({
      heavyItems: state.heavyItems.map((item) =>
        item.id === id ? { ...item, ...patch } : item
      ),
    });
  };

  const handleRemoveHeavyItem = (id: string) => {
    update({
      heavyItems: state.heavyItems.filter((item) => item.id !== id),
    });
  };

  const showSharedLoadersControl =
    !state.hourlyEnabled &&
    ((state.heavyEnabled && state.heavyItems.length > 0) ||
      state.roofingEnabled ||
      state.materialsEnabled);

  const isHourlyActive = state.hourlyEnabled && calc.hourlyTotal > 0;
  const isHeavyActive =
    state.heavyEnabled && calc.pianoTotal + calc.heavyItemsTotal > 0;
  const isRoofingActive = state.roofingEnabled && calc.roofingTotal > 0;
  const isMaterialsActive = state.materialsEnabled && calc.materialsTotal > 0;

  return (
    <div className="mx-auto max-w-6xl px-3 sm:px-6 pt-4 pb-60 lg:pb-10">
      <div className="lg:grid lg:grid-cols-12 lg:items-start lg:gap-6">
        {/* Left Column: Work Blocks */}
        <div className="space-y-4 lg:col-span-7">
          {/* Block A: Hourly & Walk-up */}
          <section
            className={`rounded-2xl border overflow-hidden transition-colors ${
              isHourlyActive
                ? 'border-amber-300 bg-orange-50/45'
                : 'border-slate-200 bg-white'
            }`}
          >
            <div
              className={`flex items-center justify-between gap-3 px-4 py-3 border-b ${
                isHourlyActive
                  ? 'border-amber-200/80 bg-orange-100/65'
                  : 'border-slate-100'
              }`}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <span
                  className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                    isHourlyActive
                      ? 'bg-amber-200/75 text-amber-950'
                      : 'bg-slate-100 text-slate-900'
                  }`}
                >
                  <Timer className="h-5 w-5" />
                </span>
                <div className="min-w-0">
                  <h2 className="text-base font-bold text-slate-900 truncate">
                    Почасовая работа
                  </h2>
                  <p className="text-xs text-slate-500 truncate">
                    {tariffs.firstHourRate} лей 1-й час ·{' '}
                    {tariffs.subsequentHourRate} лей/ч далее
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {state.hourlyEnabled && (
                  <span className="font-mono text-sm font-bold text-slate-900 tabular-nums">
                    {formatMoney(calc.hourlyTotal)} лей
                  </span>
                )}
                <ToggleSwitch
                  checked={state.hourlyEnabled}
                  onChange={(val) => update({ hourlyEnabled: val })}
                  ariaLabel="Включить почасовую работу"
                />
              </div>
            </div>

            {state.hourlyEnabled && (
              <div className="p-4 space-y-4">
                <ShiftTimerWidget
                  subsequentHourRate={tariffs.subsequentHourRate}
                  onApplyElapsed={(hours, minutes) =>
                    update({ hours, minutes })
                  }
                />

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <StepperInput
                    label="Грузчиков"
                    value={state.loadersCount}
                    onChange={(v) => update({ loadersCount: v })}
                    min={1}
                    max={20}
                    suffix="чел."
                  />
                  <StepperInput
                    label="Часы"
                    value={state.hours}
                    onChange={(v) => update({ hours: v })}
                    min={0}
                    max={24}
                    suffix="ч"
                  />
                  <div className="flex flex-col gap-1.5">
                    <span className="text-xs font-semibold text-slate-600">
                      Минуты (шаг 5)
                    </span>
                    <div className="inline-flex items-center rounded-xl border border-slate-200 bg-slate-50 p-1">
                      <button
                        type="button"
                        onClick={() => handleMinutesStep(state.minutes - 5)}
                        disabled={state.hours === 0 && state.minutes === 0}
                        aria-label="Уменьшить минуты"
                        className="h-12 w-12 flex shrink-0 items-center justify-center rounded-lg bg-white text-slate-900 shadow-xs border border-slate-200 text-xl font-bold transition-transform duration-100 active:scale-95 disabled:opacity-35 hover:bg-slate-100"
                      >
                        −
                      </button>
                      <div className="flex flex-1 items-center justify-center gap-1 px-2 min-w-[56px]">
                        <NumericInput
                          value={state.minutes}
                          onChange={(val) => update({ minutes: val })}
                          min={0}
                          max={59}
                          placeholder="0"
                          ariaLabel="Минуты"
                          className="w-12 bg-transparent text-center font-mono text-lg font-bold text-slate-900 tabular-nums placeholder:text-slate-400 focus:outline-none"
                        />
                        <span className="text-xs font-semibold text-slate-500">
                          мин
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleMinutesStep(state.minutes + 5)}
                        aria-label="Увеличить минуты"
                        className="h-12 w-12 flex shrink-0 items-center justify-center rounded-lg bg-slate-900 text-white shadow-xs text-xl font-bold transition-transform duration-100 active:scale-95 hover:bg-slate-800"
                      >
                        +
                      </button>
                    </div>
                  </div>
                </div>

                {/* Live rounding summary in hours and minutes */}
                <div className="rounded-xl bg-slate-50 px-3.5 py-2.5 text-xs text-slate-600 flex flex-wrap items-center justify-between gap-2">
                  {calc.rawTotalMinutes === 0 ? (
                    <span>Укажите время работы (минимум 1 час)</span>
                  ) : calc.rawTotalMinutes <= 60 ? (
                    <span>
                      Минималка 1 час ·{' '}
                      <strong className="text-slate-900">
                        {formatMoney(tariffs.firstHourRate)} лей/чел.
                      </strong>
                    </span>
                  ) : (
                    <span>
                      К оплате:{' '}
                      <strong className="text-slate-900">
                        {formatDuration(calc.billedMinutes)}
                      </strong>{' '}
                      (1-й час + {formatDuration(calc.subsequentMinutes)} по{' '}
                      {formatMoney(tariffs.subsequentHourRate)} лей/ч)
                    </span>
                  )}
                  <span className="font-mono font-bold text-slate-900 tabular-nums">
                    {formatMoney(calc.hourlyPerLoader)} лей/чел.
                  </span>
                </div>

                {/* Walk-up toggle & fields */}
                <div
                  className={
                    state.walkUpEnabled
                      ? 'rounded-xl border border-amber-300 bg-orange-50/85 p-3 space-y-3'
                      : 'border-t border-slate-100 pt-3 space-y-3'
                  }
                >
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <div className="text-sm font-semibold text-slate-900">
                        Работа пешком без лифта выше 5-го этажа
                      </div>
                      <div className="text-xs text-slate-500">
                        С 6-го этажа +{tariffs.extraFloorRate} лей за этаж/час
                        на грузчика
                      </div>
                    </div>
                    <ToggleSwitch
                      checked={state.walkUpEnabled}
                      onChange={(val) =>
                        update({
                          walkUpEnabled: val,
                          walkUpSynced: true,
                        })
                      }
                      ariaLabel="Включить доплату за этажность без лифта"
                    />
                  </div>

                  {state.walkUpEnabled && (
                    <div className="space-y-3 pt-1">
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div>
                          <StepperInput
                            label="Этаж"
                            value={state.walkUpFloor}
                            onChange={(v) => update({ walkUpFloor: v })}
                            min={1}
                            max={30}
                            suffix="эт."
                            compact
                          />
                        </div>

                        <StepperInput
                          label="Пешком (часы)"
                          value={effectiveWalkUpHours}
                          onChange={(h) =>
                            setWalkUpTotalMinutes(
                              h * 60 + effectiveWalkUpMinutes
                            )
                          }
                          min={0}
                          max={24}
                          suffix="ч"
                          compact
                        />

                        <div className="flex flex-col gap-1.5">
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-semibold text-slate-600">
                              Пешком (минуты)
                            </span>
                            {!state.walkUpSynced && (
                              <button
                                type="button"
                                onClick={() => update({ walkUpSynced: true })}
                                className="text-xs font-semibold text-amber-700 hover:underline"
                              >
                                Весь заказ
                              </button>
                            )}
                          </div>
                          <div className="inline-flex items-center rounded-xl border border-slate-200 bg-white p-1">
                            <button
                              type="button"
                              onClick={() =>
                                handleWalkUpMinutesStep(
                                  effectiveWalkUpMinutes - 5
                                )
                              }
                              disabled={
                                effectiveWalkUpHours === 0 &&
                                effectiveWalkUpMinutes === 0
                              }
                              aria-label="Уменьшить минуты пешком"
                              className="h-11 w-11 flex shrink-0 items-center justify-center rounded-lg bg-slate-50 text-slate-900 shadow-xs border border-slate-200 text-lg font-bold transition-transform duration-100 active:scale-95 disabled:opacity-35"
                            >
                              −
                            </button>
                            <div className="flex flex-1 items-center justify-center gap-1 px-2 min-w-[56px]">
                              <NumericInput
                                value={effectiveWalkUpMinutes}
                                onChange={(m) =>
                                  setWalkUpTotalMinutes(
                                    effectiveWalkUpHours * 60 + m
                                  )
                                }
                                min={0}
                                max={59}
                                placeholder="0"
                                ariaLabel="Минуты пешком"
                                className="w-12 bg-transparent text-center font-mono text-base font-bold text-slate-900 tabular-nums placeholder:text-slate-400 focus:outline-none"
                              />
                              <span className="text-xs font-semibold text-slate-500">
                                мин
                              </span>
                            </div>
                            <button
                              type="button"
                              onClick={() =>
                                handleWalkUpMinutesStep(
                                  effectiveWalkUpMinutes + 5
                                )
                              }
                              disabled={
                                effectiveWalkUpHours * 60 +
                                  effectiveWalkUpMinutes >=
                                24 * 60
                              }
                              aria-label="Увеличить минуты пешком"
                              className="h-11 w-11 flex shrink-0 items-center justify-center rounded-lg bg-slate-900 text-white shadow-xs text-lg font-bold transition-transform duration-100 active:scale-95 disabled:opacity-35"
                            >
                              +
                            </button>
                          </div>
                        </div>
                      </div>

                      <div className="rounded-xl bg-white/90 border border-amber-200/70 px-3.5 py-2.5 text-xs text-slate-600 flex flex-wrap items-center justify-between gap-2">
                        <span>
                          {state.walkUpFloor <= 5 ? (
                            '1–5 этаж: доплата 0 лей'
                          ) : (
                            <>
                              {calc.elevatorMinutes > 0
                                ? `${formatDuration(calc.elevatorMinutes)} на лифте + `
                                : ''}
                              <strong className="text-slate-900">
                                {formatDuration(calc.walkUpBilledMinutes)} пешком
                              </strong>{' '}
                              на {state.walkUpFloor}-й этаж
                              {calc.walkUpRawMinutes !==
                              calc.walkUpBilledMinutes
                                ? ` (округл. с ${formatDuration(calc.walkUpRawMinutes)})`
                                : ''}
                            </>
                          )}
                        </span>
                        <span className="font-mono font-bold text-slate-900 tabular-nums">
                          +{formatMoney(calc.walkUpTotal)} лей
                        </span>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}
          </section>

          {/* Internal Tips & Brigade Expenses (collapsible) */}
          <section
            className={`rounded-2xl border overflow-hidden transition-colors ${
              hasTipsOrExpenses
                ? 'border-amber-300 bg-orange-50/45'
                : 'border-slate-200 bg-white'
            }`}
          >
            <button
              type="button"
              onClick={() => setTipsSectionOpen((open) => !open)}
              aria-expanded={tipsSectionOpen}
              className={`flex w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors ${
                hasTipsOrExpenses ? 'bg-orange-100/50' : 'hover:bg-slate-50'
              }`}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <span
                  className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                    hasTipsOrExpenses
                      ? 'bg-amber-200/75 text-amber-950'
                      : 'bg-slate-100 text-slate-900'
                  }`}
                >
                  <Wallet className="h-5 w-5" />
                </span>
                <div className="min-w-0">
                  <div className="text-sm font-bold text-slate-900 truncate">
                    Чаевые и расходы (только для себя)
                  </div>
                  <div className="text-xs text-slate-500 truncate">
                    Не попадает в смету клиента · на {calc.sharedLoadersCount}{' '}
                    чел.
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {hasTipsOrExpenses && (
                  <span
                    className={`font-mono text-xs sm:text-sm font-bold tabular-nums ${
                      calc.netAdjustmentPerLoader >= 0
                        ? 'text-emerald-700'
                        : 'text-red-700'
                    }`}
                  >
                    {calc.netAdjustmentPerLoader >= 0 ? '+' : '−'}
                    {formatMoney(Math.abs(calc.netAdjustmentPerLoader))} лей/чел.
                  </span>
                )}
                <ChevronDown
                  className={`h-5 w-5 text-slate-500 transition-transform duration-150 ${
                    tipsSectionOpen ? 'rotate-180' : ''
                  }`}
                />
              </div>
            </button>

            {tipsSectionOpen && (
              <div className="border-t border-slate-100 p-4 space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="block space-y-1">
                    <span className="text-xs font-semibold text-slate-600">
                      Чаевые сверху (лей)
                    </span>
                    <div className="relative flex items-center">
                      <NumericInput
                        value={state.tipsAmount}
                        onChange={(tipsAmount) => update({ tipsAmount })}
                        min={0}
                        emptyWhenZero
                        placeholder="0"
                        ariaLabel="Чаевые сверху в леях"
                        className="h-11 w-full rounded-xl border border-slate-300 bg-white pl-3 pr-10 font-mono text-sm font-bold text-slate-900 tabular-nums placeholder:text-slate-400 focus:border-slate-900 focus:outline-none"
                      />
                      <span className="pointer-events-none absolute right-3 text-xs font-semibold text-slate-400">
                        лей
                      </span>
                    </div>
                  </label>

                  <label className="block space-y-1">
                    <span className="text-xs font-semibold text-slate-600">
                      Общие расходы бригады (лей)
                    </span>
                    <div className="relative flex items-center">
                      <NumericInput
                        value={state.expensesAmount}
                        onChange={(expensesAmount) => update({ expensesAmount })}
                        min={0}
                        emptyWhenZero
                        placeholder="0"
                        ariaLabel="Общие расходы бригады в леях"
                        className="h-11 w-full rounded-xl border border-slate-300 bg-white pl-3 pr-10 font-mono text-sm font-bold text-slate-900 tabular-nums placeholder:text-slate-400 focus:border-slate-900 focus:outline-none"
                      />
                      <span className="pointer-events-none absolute right-3 text-xs font-semibold text-slate-400">
                        лей
                      </span>
                    </div>
                  </label>
                </div>

                <label className="block space-y-1">
                  <span className="text-xs font-semibold text-slate-600">
                    Комментарий к расходам (необязательно)
                  </span>
                  <input
                    type="text"
                    value={state.expensesComment}
                    onChange={(e) =>
                      update({ expensesComment: e.target.value })
                    }
                    placeholder="Например: ночное такси, вода, перекус"
                    className="h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none"
                  />
                </label>

                {hasTipsOrExpenses && (
                  <div className="rounded-xl bg-slate-50 px-3.5 py-2 text-xs text-slate-600 flex items-center justify-between gap-2">
                    <span>
                      Поправка на 1 человека (делим на {calc.sharedLoadersCount}{' '}
                      чел.)
                    </span>
                    <strong
                      className={`font-mono tabular-nums ${
                        calc.netAdjustmentPerLoader >= 0
                          ? 'text-emerald-700'
                          : 'text-red-700'
                      }`}
                    >
                      {calc.netAdjustmentPerLoader >= 0 ? '+' : '−'}
                      {formatMoney(Math.abs(calc.netAdjustmentPerLoader))} лей
                    </strong>
                  </div>
                )}
              </div>
            )}
          </section>

          {/* Block Д: Unified Multiplier (Night / Weekends & Holidays) */}
          <section
            className={`rounded-2xl border overflow-hidden transition-colors ${
              state.doubleRateEnabled
                ? 'border-amber-300 bg-orange-50/80'
                : 'border-slate-200 bg-white'
            }`}
          >
            <div className="flex items-center justify-between gap-3 px-4 py-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <span
                  className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                    state.doubleRateEnabled
                      ? 'bg-amber-200/75 text-amber-950'
                      : 'bg-slate-100 text-slate-900'
                  }`}
                >
                  <Moon className="h-5 w-5" />
                </span>
                <div className="min-w-0">
                  <div className="text-sm font-bold text-slate-900">
                    Тариф ×{tariffs.nightWeekendMultiplier} (ночь / выходной)
                  </div>
                  <div className="text-xs text-slate-500">
                    Ночь (21:00–07:00), выходные и праздники
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {state.doubleRateEnabled && (
                  <span className="font-mono text-sm font-bold text-amber-800 tabular-nums">
                    ×{tariffs.nightWeekendMultiplier}
                  </span>
                )}
                <ToggleSwitch
                  checked={state.doubleRateEnabled}
                  onChange={(val) => update({ doubleRateEnabled: val })}
                  ariaLabel="Включить повышенный тариф за ночь, выходные или праздники"
                />
              </div>
            </div>
          </section>

          {/* Block B: Piano & Heavy > 80kg */}
          <section
            className={`rounded-2xl border overflow-hidden transition-colors ${
              isHeavyActive
                ? 'border-amber-300 bg-orange-50/45'
                : 'border-slate-200 bg-white'
            }`}
          >
            <div
              className={`flex items-center justify-between gap-3 px-4 py-3 border-b ${
                isHeavyActive
                  ? 'border-amber-200/80 bg-orange-100/65'
                  : 'border-slate-100'
              }`}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <span
                  className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                    isHeavyActive
                      ? 'bg-amber-200/75 text-amber-950'
                      : 'bg-slate-100 text-slate-900'
                  }`}
                >
                  <Piano className="h-5 w-5" />
                </span>
                <div className="min-w-0">
                  <h2 className="text-base font-bold text-slate-900 truncate">
                    Пианино и тяжёлые грузы (&gt;80 кг)
                  </h2>
                  <p className="text-xs text-slate-500 truncate">
                    Пианино, сейфы, холодильники, сборка
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {state.heavyEnabled && (
                  <span className="font-mono text-sm font-bold text-slate-900 tabular-nums">
                    {formatMoney(calc.pianoTotal + calc.heavyItemsTotal)} лей
                  </span>
                )}
                <ToggleSwitch
                  checked={state.heavyEnabled}
                  onChange={(val) => update({ heavyEnabled: val })}
                  ariaLabel="Включить пианино и тяжёлые грузы"
                />
              </div>
            </div>

            {state.heavyEnabled && (
              <div className="p-4 space-y-4">
                {/* Piano sub-mode */}
                <div
                  className={
                    state.pianoEnabled
                      ? 'rounded-xl border border-amber-300 bg-orange-50/85 p-3 space-y-3'
                      : 'space-y-3'
                  }
                >
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <div className="text-sm font-bold text-slate-900">
                        Режим «Пианино»
                      </div>
                      <div className="text-xs text-slate-500">
                        База {tariffs.pianoBaseRate} лей/место ·{' '}
                        {tariffs.pianoFloorRate} лей за этаж
                      </div>
                    </div>
                    <ToggleSwitch
                      checked={state.pianoEnabled}
                      onChange={(val) => update({ pianoEnabled: val })}
                      ariaLabel="Включить режим пианино"
                    />
                  </div>

                  {state.pianoEnabled && (
                    <div className="space-y-3 pt-1">
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <StepperInput
                          label="Норматив (мест)"
                          value={state.pianoNorm}
                          onChange={(v) => update({ pianoNorm: v })}
                          min={1}
                          max={10}
                          compact
                        />
                        <StepperInput
                          label="Факт. грузчиков"
                          value={state.pianoActualLoaders}
                          onChange={(v) => update({ pianoActualLoaders: v })}
                          min={1}
                          max={6}
                          suffix="чел."
                          compact
                        />
                        <StepperInput
                          label="Сумма этажей (всего)"
                          value={state.pianoTotalFloors}
                          onChange={(v) => update({ pianoTotalFloors: v })}
                          min={0}
                          max={60}
                          suffix="эт."
                          compact
                        />
                      </div>

                      <div className="rounded-xl bg-white/90 border border-amber-200/70 px-3.5 py-2.5 text-xs text-slate-600 flex flex-wrap items-center justify-between gap-2">
                        <span>
                          База {formatMoney(calc.pianoBaseTotal)} + этажность{' '}
                          {formatMoney(calc.pianoFloorsTotal)} ={' '}
                          <strong className="text-slate-900">
                            {formatMoney(calc.pianoTotal)} лей
                          </strong>
                        </span>
                        <span className="font-mono font-bold text-amber-800 tabular-nums">
                          Доля 1 чел.: {formatMoney(calc.pianoPerLoader)} лей
                        </span>
                      </div>
                    </div>
                  )}
                </div>

                {/* Heavy items / assembly */}
                <div className="border-t border-slate-100 pt-3 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <div className="text-sm font-semibold text-slate-900">
                        Договорные позиции
                      </div>
                      <div className="text-xs text-slate-500">
                        Сейфы, холодильники &gt;80 кг, сборка/разборка
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={handleAddHeavyItem}
                      className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 whitespace-nowrap shrink-0"
                    >
                      <Plus className="h-4 w-4" />
                      <span>Добавить позицию</span>
                    </button>
                  </div>

                  {state.heavyItems.length > 0 && (
                    <div className="divide-y divide-slate-100 border-t border-slate-100">
                      {state.heavyItems.map((item, index) => (
                        <div
                          key={item.id}
                          className={`flex flex-col sm:flex-row sm:items-center gap-2 py-2.5 transition-colors ${
                            item.price > 0 ? 'bg-orange-50/90 -mx-4 px-4' : ''
                          }`}
                        >
                          <input
                            type="text"
                            value={item.title}
                            onChange={(e) =>
                              handleUpdateHeavyItem(item.id, {
                                title: e.target.value,
                              })
                            }
                            placeholder={`Позиция ${index + 1} (напр., Сейф 120 кг)`}
                            className="h-11 flex-1 rounded-xl border border-slate-300 px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none"
                          />
                          <div className="flex items-center gap-2">
                            <div className="relative flex-1 sm:w-36 sm:flex-none">
                              <NumericInput
                                value={item.price}
                                onChange={(price) =>
                                  handleUpdateHeavyItem(item.id, { price })
                                }
                                min={0}
                                emptyWhenZero
                                placeholder="Сумма"
                                ariaLabel="Сумма за позицию"
                                className="h-11 w-full rounded-xl border border-slate-300 pl-3 pr-10 font-mono text-sm font-bold text-slate-900 tabular-nums placeholder:font-sans placeholder:font-medium placeholder:text-slate-400 focus:border-slate-900 focus:outline-none"
                              />
                              <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs font-semibold text-slate-400">
                                лей
                              </span>
                            </div>
                            <button
                              type="button"
                              onClick={() => handleRemoveHeavyItem(item.id)}
                              aria-label="Удалить позицию"
                              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-slate-200 text-slate-500 hover:bg-red-50 hover:text-red-700"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}
          </section>

          {/* Block Г: Building Materials & Debris */}
          <section
            className={`rounded-2xl border overflow-hidden transition-colors ${
              isMaterialsActive
                ? 'border-amber-300 bg-orange-50/45'
                : 'border-slate-200 bg-white'
            }`}
          >
            <div
              className={`flex items-center justify-between gap-3 px-4 py-3 border-b ${
                isMaterialsActive
                  ? 'border-amber-200/80 bg-orange-100/65'
                  : 'border-slate-100'
              }`}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <span
                  className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                    isMaterialsActive
                      ? 'bg-amber-200/75 text-amber-950'
                      : 'bg-slate-100 text-slate-900'
                  }`}
                >
                  <Package className="h-5 w-5" />
                </span>
                <div className="min-w-0">
                  <h2 className="text-base font-bold text-slate-900 truncate">
                    Стройматериалы и мусор
                  </h2>
                  <p className="text-xs text-slate-500 truncate">
                    Шт. × этаж × цена за 1 этаж
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {state.materialsEnabled && (
                  <span className="font-mono text-sm font-bold text-slate-900 tabular-nums">
                    {formatMoney(calc.materialsTotal)} лей
                  </span>
                )}
                <ToggleSwitch
                  checked={state.materialsEnabled}
                  onChange={(val) => update({ materialsEnabled: val })}
                  ariaLabel="Включить стройматериалы и вынос мусора"
                />
              </div>
            </div>

            {state.materialsEnabled && (
              <div className="divide-y divide-slate-100 px-4">
                <div className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <div className="text-sm font-bold text-slate-900">
                      Этаж подъёма / спуска
                    </div>
                    <div className="text-xs text-slate-500">
                      Считаются все этажи (для лифта или 1-го этажа ставьте 1)
                    </div>
                  </div>
                  <StepperInput
                    value={state.materialsFloor}
                    onChange={(v) => update({ materialsFloor: v })}
                    min={1}
                    max={30}
                    suffix="эт."
                    compact
                  />
                </div>

                <MaterialRow
                  title="Мешки до 30 кг"
                  subtitle="Смеси, штукатурка, лёгкий строймусор, кирпичи и т.д."
                  floor={state.materialsFloor}
                  price={state.bags30.price}
                  qty={state.bags30.qty}
                  total={calc.bags30Total}
                  onPriceChange={(price) =>
                    update({ bags30: { ...state.bags30, price } })
                  }
                  onQtyChange={(qty) =>
                    update({ bags30: { ...state.bags30, qty } })
                  }
                />

                <MaterialRow
                  title="Мешки от 40 кг и выше"
                  subtitle="Цемент, тяжёлый мусор"
                  floor={state.materialsFloor}
                  price={state.bags40.price}
                  qty={state.bags40.qty}
                  total={calc.bags40Total}
                  onPriceChange={(price) =>
                    update({ bags40: { ...state.bags40, price } })
                  }
                  onQtyChange={(qty) =>
                    update({ bags40: { ...state.bags40, qty } })
                  }
                />

                <MaterialRow
                  title="Листы гипсокартона"
                  subtitle="Укажите итоговую цену за лист/этаж (с учётом сложности проноса)"
                  floor={state.materialsFloor}
                  price={state.drywall.price}
                  qty={state.drywall.qty}
                  total={calc.drywallTotal}
                  onPriceChange={(price) =>
                    update({ drywall: { ...state.drywall, price } })
                  }
                  onQtyChange={(qty) =>
                    update({ drywall: { ...state.drywall, qty } })
                  }
                />
              </div>
            )}
          </section>

          {/* Block В: Roofing (Ruberoid) */}
          <section
            className={`rounded-2xl border overflow-hidden transition-colors ${
              isRoofingActive
                ? 'border-amber-300 bg-orange-50/45'
                : 'border-slate-200 bg-white'
            }`}
          >
            <div
              className={`flex items-center justify-between gap-3 px-4 py-3 border-b ${
                isRoofingActive
                  ? 'border-amber-200/80 bg-orange-100/65'
                  : 'border-slate-100'
              }`}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <span
                  className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                    isRoofingActive
                      ? 'bg-amber-200/75 text-amber-950'
                      : 'bg-slate-100 text-slate-900'
                  }`}
                >
                  <RuberoidRollIcon className="h-5 w-5" />
                </span>
                <div className="min-w-0">
                  <h2 className="text-base font-bold text-slate-900 truncate">
                    Рубероид
                  </h2>
                  <p className="text-xs text-slate-500 truncate">
                    {tariffs.roofingPerRollFloorRate} лей за этаж за 1 рулон (с
                    1-го этажа)
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {state.roofingEnabled && (
                  <span className="font-mono text-sm font-bold text-slate-900 tabular-nums">
                    {formatMoney(calc.roofingTotal)} лей
                  </span>
                )}
                <ToggleSwitch
                  checked={state.roofingEnabled}
                  onChange={(val) => update({ roofingEnabled: val })}
                  ariaLabel="Включить расчёт рубероида"
                />
              </div>
            </div>

            {state.roofingEnabled && (
              <div className="p-4 space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <StepperInput
                    label="Количество рулонов"
                    value={state.rollsCount}
                    onChange={(v) => update({ rollsCount: v })}
                    min={0}
                    max={500}
                    suffix="рул."
                  />
                  <StepperInput
                    label="Этаж подъёма"
                    value={state.roofingFloor}
                    onChange={(v) => update({ roofingFloor: v })}
                    min={1}
                    max={30}
                    suffix="эт."
                  />
                </div>

                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-t border-slate-100 pt-3">
                  <label className="flex min-h-[44px] cursor-pointer items-center gap-3 select-none">
                    <input
                      type="checkbox"
                      checked={state.roofAccessEnabled}
                      onChange={(e) =>
                        update({ roofAccessEnabled: e.target.checked })
                      }
                      className="h-5 w-5 rounded border-slate-300 accent-slate-900"
                    />
                    <span className="text-sm font-semibold text-slate-800">
                      Выход и подъём на крышу
                    </span>
                  </label>

                  {state.roofAccessEnabled && (
                    <div className="relative w-36">
                      <NumericInput
                        value={state.roofAccessFee}
                        onChange={(fee) => update({ roofAccessFee: fee })}
                        min={0}
                        placeholder="0"
                        ariaLabel="Надбавка за выход на крышу"
                        className="h-11 w-full rounded-xl border border-slate-300 pl-3 pr-10 font-mono text-sm font-bold text-slate-900 tabular-nums placeholder:text-slate-400 focus:border-slate-900 focus:outline-none"
                      />
                      <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs font-semibold text-slate-400">
                        лей
                      </span>
                    </div>
                  )}
                </div>
              </div>
            )}
          </section>

          {/* Shared Loaders Count when Hourly is OFF */}
          {showSharedLoadersControl && (
            <section className="rounded-2xl border border-slate-200 bg-white p-4 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-900">
                  <Users className="h-5 w-5" />
                </span>
                <div>
                  <div className="text-sm font-bold text-slate-900">
                    Количество грузчиков
                  </div>
                  <div className="text-xs text-slate-500">
                    Для расчёта вашей доли
                  </div>
                </div>
              </div>
              <StepperInput
                value={state.loadersCount}
                onChange={(v) => update({ loadersCount: v })}
                min={1}
                max={20}
                suffix="чел."
                compact
              />
            </section>
          )}

          <div className="flex justify-end pt-1">
            <button
              type="button"
              onClick={onReset}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-3 text-xs font-semibold text-slate-500 hover:bg-slate-200/60 hover:text-slate-900"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Сбросить калькулятор</span>
            </button>
          </div>
        </div>

        {/* Right Column (Desktop Sticky Summary) */}
        <aside className="hidden lg:block lg:col-span-5 lg:sticky lg:top-6">
          <div className="rounded-2xl border border-slate-200 bg-white p-6 space-y-5">
            <div>
              <div className="text-xs font-semibold text-slate-500">
                Итого за заказ
              </div>
              <div className="mt-1 font-mono text-4xl font-extrabold text-slate-900 tabular-nums">
                {formatMoney(calc.grandTotal)} лей
              </div>
              <div className="mt-2 border-t border-slate-100 pt-2.5">
                <div className="flex items-center justify-between text-sm">
                  <span className="font-medium text-slate-600">
                    На 1 грузчика (моя доля)
                  </span>
                  <span className="font-mono text-lg font-bold text-emerald-700 tabular-nums">
                    {formatMoney(calc.myShareTotal)} лей
                  </span>
                </div>
                {shareAdjustmentHint && (
                  <div className="mt-0.5 text-right text-xs text-slate-500">
                    {shareAdjustmentHint}
                  </div>
                )}
              </div>
            </div>

            {/* Breakdown rows */}
            <div className="space-y-2 border-t border-slate-100 pt-4 text-sm">
              {calc.hourlyTotal > 0 && (
                <div className="flex justify-between gap-2 text-slate-700">
                  <span>Почасовая работа</span>
                  <span className="font-mono font-semibold tabular-nums">
                    {formatMoney(calc.hourlyTotal)} лей
                  </span>
                </div>
              )}
              {calc.pianoTotal > 0 && (
                <div className="flex justify-between gap-2 text-slate-700">
                  <span>Перенос пианино</span>
                  <span className="font-mono font-semibold tabular-nums">
                    {formatMoney(calc.pianoTotal)} лей
                  </span>
                </div>
              )}
              {calc.heavyItemsTotal > 0 && (
                <div className="flex justify-between gap-2 text-slate-700">
                  <span>Тяжести и сборка</span>
                  <span className="font-mono font-semibold tabular-nums">
                    {formatMoney(calc.heavyItemsTotal)} лей
                  </span>
                </div>
              )}
              {calc.roofingTotal > 0 && (
                <div className="flex justify-between gap-2 text-slate-700">
                  <span>Рубероид</span>
                  <span className="font-mono font-semibold tabular-nums">
                    {formatMoney(calc.roofingTotal)} лей
                  </span>
                </div>
              )}
              {calc.materialsTotal > 0 && (
                <div className="flex justify-between gap-2 text-slate-700">
                  <span>Стройматериалы и мусор</span>
                  <span className="font-mono font-semibold tabular-nums">
                    {formatMoney(calc.materialsTotal)} лей
                  </span>
                </div>
              )}
              {calc.multiplierActive && calc.subtotalOrder > 0 && (
                <div className="flex justify-between gap-2 font-semibold text-amber-700">
                  <span>Коэффициент (Ночь / Выходной)</span>
                  <span className="font-mono tabular-nums">
                    ×{calc.multiplierValue}
                  </span>
                </div>
              )}
            </div>

            {/* Date selector */}
            <label className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5">
              <span className="inline-flex items-center gap-2 text-xs font-semibold text-slate-600">
                <Calendar className="h-4 w-4 text-slate-500" />
                Дата заказа
              </span>
              <input
                type="date"
                value={state.selectedDate}
                onChange={(e) => update({ selectedDate: e.target.value })}
                className="bg-transparent font-mono text-sm font-semibold text-slate-900 focus:outline-none"
              />
            </label>

            {/* Action Buttons */}
            <div className="grid grid-cols-1 gap-2.5">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onOpenEstimate}
                  disabled={calc.grandTotal <= 0}
                  className="inline-flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 py-3 text-sm font-semibold text-white transition-transform duration-100 active:scale-[0.98] hover:bg-slate-800 disabled:opacity-40 whitespace-nowrap"
                >
                  <FileText className="h-4 w-4 shrink-0" />
                  <span className="truncate">Смета для клиента</span>
                </button>
                <MessengerShareButtons
                  estimateText={estimateText}
                  disabled={calc.grandTotal <= 0}
                  variant="compact"
                  buttonSizeClass="h-12 w-12"
                />
              </div>

              <button
                type="button"
                onClick={onSaveToIncome}
                disabled={calc.myShareTotal <= 0}
                className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-emerald-700 px-4 py-3 text-sm font-semibold text-white transition-transform duration-100 active:scale-[0.98] hover:bg-emerald-800 disabled:opacity-40 whitespace-nowrap"
              >
                <Check className="h-4 w-4" />
                <span>+ В мой доход</span>
              </button>
            </div>
          </div>
        </aside>
      </div>

      {/* Mobile Sticky Footer */}
      <div className="fixed bottom-[56px] left-0 right-0 z-30 border-t border-slate-200 bg-white/95 px-3 py-2 backdrop-blur-md lg:hidden">
        <div className="mx-auto max-w-xl space-y-2">
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="flex items-baseline gap-1.5">
                <span className="text-xs font-semibold text-slate-600">
                  Итого:
                </span>
                <span className="font-mono text-lg font-extrabold text-slate-900 tabular-nums truncate">
                  {formatMoney(calc.grandTotal)} лей
                </span>
              </div>
              <div className="text-xs text-slate-600">
                На 1 грузчика:{' '}
                <strong className="font-mono text-emerald-700 tabular-nums">
                  {formatMoney(calc.myShareTotal)} лей
                </strong>
              </div>
              {shareAdjustmentHint && (
                <div className="text-[11px] leading-tight text-slate-500">
                  {shareAdjustmentHint}
                </div>
              )}
            </div>

            <label className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 shrink-0">
              <Calendar className="h-3.5 w-3.5 text-slate-500" />
              <input
                type="date"
                value={state.selectedDate}
                onChange={(e) => update({ selectedDate: e.target.value })}
                aria-label="Дата заказа"
                className="w-[108px] bg-transparent font-mono text-xs font-semibold text-slate-900 focus:outline-none"
              />
            </label>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={onOpenEstimate}
                disabled={calc.grandTotal <= 0}
                className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-slate-900 px-3 py-2 text-xs font-semibold text-white active:scale-[0.98] disabled:opacity-40 whitespace-nowrap"
              >
                <FileText className="h-4 w-4 shrink-0" />
                <span className="truncate">Смета для клиента</span>
              </button>
              <MessengerShareButtons
                estimateText={estimateText}
                disabled={calc.grandTotal <= 0}
                variant="compact"
                buttonSizeClass="h-11 w-11"
              />
            </div>

            <button
              type="button"
              onClick={onSaveToIncome}
              disabled={calc.myShareTotal <= 0}
              className="inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl bg-emerald-700 px-3 py-2 text-xs font-semibold text-white active:scale-[0.98] disabled:opacity-40 whitespace-nowrap"
            >
              <Check className="h-4 w-4 shrink-0" />
              <span className="truncate">+ В мой доход</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

interface MaterialRowProps {
  title: string;
  subtitle?: string;
  floor: number;
  price: number;
  qty: number;
  total: number;
  onPriceChange: (val: number) => void;
  onQtyChange: (val: number) => void;
  extraControl?: React.ReactNode;
}

const MaterialRow: React.FC<MaterialRowProps> = ({
  title,
  subtitle,
  floor,
  price,
  qty,
  total,
  onPriceChange,
  onQtyChange,
  extraControl,
}) => {
  return (
    <div
      className={`py-3.5 space-y-2.5 transition-colors ${
        total > 0 ? 'bg-orange-50/90 -mx-4 px-4' : ''
      }`}
    >
      <div className="flex items-start justify-between gap-2">
        <div>
          <div className="text-sm font-bold text-slate-900">{title}</div>
          {subtitle && <div className="text-xs text-slate-500">{subtitle}</div>}
          {extraControl && <div className="mt-1">{extraControl}</div>}
        </div>
        <span className="font-mono text-sm font-bold text-slate-900 tabular-nums shrink-0">
          {formatMoney(total)} лей
        </span>
      </div>

      <div className="grid grid-cols-2 gap-2.5">
        <PricePerUnitInput value={price} onChange={onPriceChange} />
        <StepperInput
          value={qty}
          onChange={onQtyChange}
          min={0}
          max={9999}
          suffix="шт"
          compact
        />
      </div>

      {total > 0 && (
        <div className="text-xs text-slate-500">
          {qty} шт. × {floor} эт. × {formatMoney(price)} лей ={' '}
          <strong className="text-slate-900">{formatMoney(total)} лей</strong>
        </div>
      )}
    </div>
  );
};

interface PricePerUnitInputProps {
  value: number;
  onChange: (val: number) => void;
}

const PricePerUnitInput: React.FC<PricePerUnitInputProps> = ({
  value,
  onChange,
}) => {
  return (
    <div className="relative flex items-center">
      <NumericInput
        value={value}
        onChange={onChange}
        min={0}
        emptyWhenZero
        placeholder="Цена за 1 этаж"
        ariaLabel="Цена за 1 шт. за этаж в леях"
        className="h-[52px] w-full rounded-xl border border-slate-200 bg-slate-50 pl-3 pr-14 font-mono text-base font-bold text-slate-900 tabular-nums placeholder:font-sans placeholder:text-xs placeholder:font-medium placeholder:text-slate-400 focus:border-slate-900 focus:bg-white focus:outline-none"
      />
      <span className="pointer-events-none absolute right-3 text-[11px] font-semibold text-slate-500">
        лей/эт
      </span>
    </div>
  );
};

const RuberoidRollIcon: React.FC<{ className?: string }> = ({ className }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth={1.85}
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
    className={className}
  >
    <circle cx="9.2" cy="14.8" r="6.5" />
    <path d="M9.2 14.8a1.3 1.3 0 0 1 2.6 0 2.65 2.65 0 0 1-5.3 0 3.7 3.7 0 0 1 5.8-3" />
    <path d="M4.6 10.2 10.1 4.7a6.5 6.5 0 0 1 9.2 9.2l-5.5 5.5" />
  </svg>
);
