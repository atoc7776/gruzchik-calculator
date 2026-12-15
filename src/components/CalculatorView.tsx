import React, { useMemo } from 'react';
import {
  Calendar,
  Check,
  FileText,
  MapPin,
  Moon,
  Package,
  Piano,
  Plus,
  RotateCcw,
  SlidersHorizontal,
  Timer,
  Trash2,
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
  const update = (patch: Partial<CalculatorState>) => {
    onChange((prev) => ({ ...prev, ...patch }));
  };

  const estimateText = useMemo(
    () => formatEstimateText(state, calc, tariffs),
    [state, calc, tariffs]
  );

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

  const isHourlyActive = state.hourlyEnabled && calc.hourlyTotal > 0;
  const isMaterialsActive = state.materialsEnabled && calc.materialsTotal > 0;
  const isRoofingActive = state.roofingEnabled && calc.roofingTotal > 0;
  const isHeavyActive =
    state.heavyEnabled && calc.pianoTotal + calc.heavyItemsTotal > 0;

  return (
    <div className="mx-auto max-w-6xl px-3 sm:px-6 pt-4 pb-60 lg:pb-10 space-y-4">
      {/* Top Prominent Order Timer (linked strictly to Hourly Work) */}
      <ShiftTimerWidget
        onStartOrder={() => update({ hourlyEnabled: true })}
        onApplyElapsed={(hours, minutes) =>
          update({ hourlyEnabled: true, hours, minutes })
        }
      />

      <div className="lg:grid lg:grid-cols-12 lg:items-start lg:gap-6">
        {/* Left Column: 4 Autonomous Work Blocks + Surcharges Panel */}
        <div className="space-y-4 lg:col-span-7">
          {/* 1. Primary Block: Hourly & Walk-up */}
          <section
            className={`rounded-2xl overflow-hidden transition-colors shadow-xs ${
              isHourlyActive
                ? 'border-2 border-amber-400 bg-orange-50/45'
                : 'border-2 border-slate-900 bg-white'
            }`}
          >
            <div
              className={`flex items-center justify-between gap-3 px-4 py-3 border-b ${
                isHourlyActive
                  ? 'border-amber-200 bg-orange-100/75'
                  : 'border-slate-200 bg-slate-50/70'
              }`}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <span
                  className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                    isHourlyActive
                      ? 'bg-[#FACC15] text-slate-950'
                      : 'bg-slate-900 text-[#FACC15]'
                  }`}
                >
                  <Timer className="h-5 w-5" />
                </span>
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h2 className="text-base font-extrabold text-slate-900 truncate">
                      Почасовая работа
                    </h2>
                    <span className="inline-flex items-center rounded-md bg-[#FACC15] px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wide text-slate-950 shrink-0">
                      Основной
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 truncate">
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
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <StepperInput
                    label="Количество грузчиков"
                    value={state.hourlyLoadersCount}
                    onChange={(v) => update({ hourlyLoadersCount: v })}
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

                {/* Live rounding summary */}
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

                {/* Walk-up sub-block */}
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
                        <StepperInput
                          label="Этаж"
                          value={state.walkUpFloor}
                          onChange={(v) => update({ walkUpFloor: v })}
                          min={1}
                          max={30}
                          suffix="эт."
                          compact
                        />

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

                {/* Embedded Tips */}
                <EmbeddedTipsSection
                  tips={state.hourlyTips}
                  comment={state.hourlyTipsComment}
                  loadersCount={state.hourlyLoadersCount}
                  onTipsChange={(hourlyTips) => update({ hourlyTips })}
                  onCommentChange={(hourlyTipsComment) =>
                    update({ hourlyTipsComment })
                  }
                />
              </div>
            )}
          </section>

          {/* 2. Autonomous Block: Building Materials & Debris */}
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
                <div className="py-3.5 grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <StepperInput
                    label="Количество грузчиков"
                    value={state.materialsLoadersCount}
                    onChange={(v) => update({ materialsLoadersCount: v })}
                    min={1}
                    max={20}
                    suffix="чел."
                    compact
                  />
                  <StepperInput
                    label="Этаж подъёма / спуска"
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

                <div className="py-3.5">
                  <EmbeddedTipsSection
                    tips={state.materialsTips}
                    comment={state.materialsTipsComment}
                    loadersCount={state.materialsLoadersCount}
                    onTipsChange={(materialsTips) => update({ materialsTips })}
                    onCommentChange={(materialsTipsComment) =>
                      update({ materialsTipsComment })
                    }
                    noTopBorder
                  />
                </div>
              </div>
            )}
          </section>

          {/* 3. Autonomous Block: Roofing (Ruberoid) */}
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
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <StepperInput
                    label="Количество грузчиков"
                    value={state.roofingLoadersCount}
                    onChange={(v) => update({ roofingLoadersCount: v })}
                    min={1}
                    max={20}
                    suffix="чел."
                    compact
                  />
                  <StepperInput
                    label="Количество рулонов"
                    value={state.rollsCount}
                    onChange={(v) => update({ rollsCount: v })}
                    min={0}
                    max={500}
                    suffix="рул."
                    compact
                  />
                  <StepperInput
                    label="Этаж подъёма"
                    value={state.roofingFloor}
                    onChange={(v) => update({ roofingFloor: v })}
                    min={1}
                    max={30}
                    suffix="эт."
                    compact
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
                    <div>
                      <span className="text-sm font-semibold text-slate-800 block">
                        Подъём на крышу (+{formatMoney(state.roofAccessFeePerLoader)} лей/чел)
                      </span>
                      {state.roofAccessEnabled && (
                        <span className="text-xs text-slate-500">
                          Итого за крышу: {state.roofingLoadersCount} чел. ×{' '}
                          {formatMoney(state.roofAccessFeePerLoader)} ={' '}
                          <strong className="text-slate-900">
                            {formatMoney(calc.roofingAccessTotal)} лей
                          </strong>{' '}
                          (не удваивается при ×2)
                        </span>
                      )}
                    </div>
                  </label>

                  {state.roofAccessEnabled && (
                    <div className="relative w-36 shrink-0">
                      <NumericInput
                        value={state.roofAccessFeePerLoader}
                        onChange={(roofAccessFeePerLoader) =>
                          update({ roofAccessFeePerLoader })
                        }
                        min={0}
                        placeholder="100"
                        ariaLabel="Надбавка за подъём на крышу за человека"
                        className="h-11 w-full rounded-xl border border-slate-300 pl-3 pr-16 font-mono text-sm font-bold text-slate-900 tabular-nums placeholder:text-slate-400 focus:border-slate-900 focus:outline-none"
                      />
                      <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-[11px] font-semibold text-slate-400">
                        лей/чел
                      </span>
                    </div>
                  )}
                </div>

                <EmbeddedTipsSection
                  tips={state.roofingTips}
                  comment={state.roofingTipsComment}
                  loadersCount={state.roofingLoadersCount}
                  onTipsChange={(roofingTips) => update({ roofingTips })}
                  onCommentChange={(roofingTipsComment) =>
                    update({ roofingTipsComment })
                  }
                />
              </div>
            )}
          </section>

          {/* 4. Autonomous Block: Piano & Heavy > 80kg */}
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
                {/* Independent loaders count inside Block 4 */}
                <StepperInput
                  label="Количество грузчиков"
                  value={state.heavyLoadersCount}
                  onChange={(v) => update({ heavyLoadersCount: v })}
                  min={1}
                  max={20}
                  suffix="чел."
                  compact
                />

                {/* Piano sub-mode */}
                <div
                  className={
                    state.pianoEnabled
                      ? 'rounded-xl border border-amber-300 bg-orange-50/85 p-3 space-y-3'
                      : 'border-t border-slate-100 pt-3 space-y-3'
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
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <StepperInput
                          label="Норматив (мест)"
                          value={state.pianoNorm}
                          onChange={(v) => update({ pianoNorm: v })}
                          min={1}
                          max={10}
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

                <EmbeddedTipsSection
                  tips={state.heavyTips}
                  comment={state.heavyTipsComment}
                  loadersCount={state.heavyLoadersCount}
                  onTipsChange={(heavyTips) => update({ heavyTips })}
                  onCommentChange={(heavyTipsComment) =>
                    update({ heavyTipsComment })
                  }
                />
              </div>
            )}
          </section>

          {/* Separate Surcharges & Conditions Panel (directly above bottom totals) */}
          <section className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
            <div className="flex items-center gap-2.5 border-b border-slate-100 bg-slate-50/80 px-4 py-3">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-900 text-[#FACC15]">
                <SlidersHorizontal className="h-4 w-4" />
              </span>
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  Дополнительные условия / Надбавки
                </h3>
                <p className="text-[11px] text-slate-500">
                  При ×2 удваивается только базовая стоимость работ
                </p>
              </div>
            </div>

            <div className="divide-y divide-slate-100 px-4">
              {/* Toggle 1: Tariff x2 */}
              <div
                className={`flex items-center justify-between gap-3 py-3 transition-colors ${
                  state.doubleRateEnabled ? 'bg-orange-50/75 -mx-4 px-4' : ''
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span
                    className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                      state.doubleRateEnabled
                        ? 'bg-amber-200/80 text-amber-950'
                        : 'bg-slate-100 text-slate-800'
                    }`}
                  >
                    <Moon className="h-4 w-4" />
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
                <ToggleSwitch
                  checked={state.doubleRateEnabled}
                  onChange={(val) => update({ doubleRateEnabled: val })}
                  ariaLabel="Включить тариф ×2 за ночь, выходные и праздники"
                />
              </div>

              {/* Toggle 2: Suburb */}
              <div
                className={`flex items-center justify-between gap-3 py-3 transition-colors ${
                  state.suburbEnabled ? 'bg-orange-50/75 -mx-4 px-4' : ''
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span
                    className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                      state.suburbEnabled
                        ? 'bg-amber-200/80 text-amber-950'
                        : 'bg-slate-100 text-slate-800'
                    }`}
                  >
                    <MapPin className="h-4 w-4" />
                  </span>
                  <div className="min-w-0">
                    <div className="text-sm font-bold text-slate-900">
                      Пригород Кишинёва (+{formatMoney(tariffs.suburbPerLoaderRate)}{' '}
                      лей/чел)
                    </div>
                    <div className="text-xs text-slate-500">
                      {state.suburbEnabled
                        ? `${calc.suburbLoadersCount} чел. × ${formatMoney(tariffs.suburbPerLoaderRate)} = +${formatMoney(calc.suburbTotal)} лей`
                        : 'Добавляет по 100 лей за каждого грузчика'}
                    </div>
                  </div>
                </div>
                <ToggleSwitch
                  checked={state.suburbEnabled}
                  onChange={(val) => update({ suburbEnabled: val })}
                  ariaLabel="Включить доплату за пригород Кишинёва"
                />
              </div>

              {/* Optional Order Note (for Income Diary only) */}
              <div className="py-3">
                <label className="block space-y-1">
                  <span className="text-xs font-semibold text-slate-600">
                    Комментарий к заказу (для «Мой доход», клиенту не виден)
                  </span>
                  <input
                    type="text"
                    value={state.orderComment}
                    onChange={(e) => update({ orderComment: e.target.value })}
                    placeholder="Адрес, имя клиента, этаж, детали..."
                    className="h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:bg-white focus:outline-none"
                  />
                </label>
              </div>
            </div>
          </section>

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
                Итого за заказ (без чаевых)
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
                {calc.tipsPerLoader > 0 && (
                  <div className="mt-0.5 text-right text-xs text-slate-500">
                    включая чаевые +{formatMoney(calc.tipsPerLoader)} лей/чел.
                  </div>
                )}
              </div>
            </div>

            {/* Breakdown rows */}
            <div className="space-y-2 border-t border-slate-100 pt-4 text-sm">
              {calc.hourlyTotal > 0 && (
                <div className="flex justify-between gap-2 text-slate-700">
                  <span>Почасовая ({state.hourlyLoadersCount} чел.)</span>
                  <span className="font-mono font-semibold tabular-nums">
                    {formatMoney(calc.hourlyTotal)} лей
                  </span>
                </div>
              )}
              {calc.materialsTotal > 0 && (
                <div className="flex justify-between gap-2 text-slate-700">
                  <span>Стройматериалы ({state.materialsLoadersCount} чел.)</span>
                  <span className="font-mono font-semibold tabular-nums">
                    {formatMoney(calc.materialsTotal)} лей
                  </span>
                </div>
              )}
              {calc.roofingRollsTotal > 0 && (
                <div className="flex justify-between gap-2 text-slate-700">
                  <span>Рубероид ({state.roofingLoadersCount} чел.)</span>
                  <span className="font-mono font-semibold tabular-nums">
                    {formatMoney(calc.roofingRollsTotal)} лей
                  </span>
                </div>
              )}
              {calc.pianoTotal > 0 && (
                <div className="flex justify-between gap-2 text-slate-700">
                  <span>Пианино ({state.heavyLoadersCount} чел.)</span>
                  <span className="font-mono font-semibold tabular-nums">
                    {formatMoney(calc.pianoTotal)} лей
                  </span>
                </div>
              )}
              {calc.heavyItemsTotal > 0 && (
                <div className="flex justify-between gap-2 text-slate-700">
                  <span>Тяжести и сборка ({state.heavyLoadersCount} чел.)</span>
                  <span className="font-mono font-semibold tabular-nums">
                    {formatMoney(calc.heavyItemsTotal)} лей
                  </span>
                </div>
              )}
              {calc.multiplierActive && calc.baseWorksTotal > 0 && (
                <div className="flex justify-between gap-2 font-semibold text-amber-700">
                  <span>Тариф (Ночь / Выходной) на базу</span>
                  <span className="font-mono tabular-nums">
                    ×{calc.multiplierValue} (
                    {formatMoney(calc.multipliedBaseWorksTotal)} лей)
                  </span>
                </div>
              )}
              {calc.roofingAccessTotal > 0 && (
                <div className="flex justify-between gap-2 text-slate-700">
                  <span>Подъём на крышу ({state.roofingLoadersCount} чел.)</span>
                  <span className="font-mono font-semibold tabular-nums">
                    +{formatMoney(calc.roofingAccessTotal)} лей
                  </span>
                </div>
              )}
              {calc.suburbTotal > 0 && (
                <div className="flex justify-between gap-2 text-slate-700">
                  <span>Пригород Кишинёва ({calc.suburbLoadersCount} чел.)</span>
                  <span className="font-mono font-semibold tabular-nums">
                    +{formatMoney(calc.suburbTotal)} лей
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
                  className="inline-flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-xl bg-slate-900 px-3.5 py-3 text-sm font-semibold text-white transition-transform duration-100 active:scale-[0.98] hover:bg-slate-800 disabled:opacity-40 whitespace-nowrap"
                >
                  <FileText className="h-4 w-4 shrink-0" />
                  <span className="truncate">Смета для клиента</span>
                </button>
                <MessengerShareButtons
                  estimateText={estimateText}
                  disabled={calc.grandTotal <= 0}
                  variant="compact"
                  buttonSizeClass="h-12 w-11"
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
              {calc.tipsPerLoader > 0 && (
                <div className="text-[11px] leading-tight text-slate-500">
                  с чаевыми +{formatMoney(calc.tipsPerLoader)} лей/чел.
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
            <div className="flex items-center gap-1 min-[390px]:gap-1.5">
              <button
                type="button"
                onClick={onOpenEstimate}
                disabled={calc.grandTotal <= 0}
                className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1 rounded-xl bg-slate-900 px-2.5 py-2 text-xs font-semibold text-white active:scale-[0.98] disabled:opacity-40 whitespace-nowrap"
              >
                <FileText className="h-4 w-4 shrink-0" />
                <span className="min-[410px]:hidden">Смета</span>
                <span className="hidden min-[410px]:inline truncate">
                  Смета для клиента
                </span>
              </button>
              <MessengerShareButtons
                estimateText={estimateText}
                disabled={calc.grandTotal <= 0}
                variant="compact"
                buttonSizeClass="h-11 w-10 min-[390px]:w-11"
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

interface EmbeddedTipsSectionProps {
  tips: number;
  comment: string;
  loadersCount: number;
  onTipsChange: (val: number) => void;
  onCommentChange: (val: string) => void;
  noTopBorder?: boolean;
}

const EmbeddedTipsSection: React.FC<EmbeddedTipsSectionProps> = ({
  tips,
  comment,
  loadersCount,
  onTipsChange,
  onCommentChange,
  noTopBorder = false,
}) => {
  const safeLoaders = Math.max(1, loadersCount);
  const perLoader = Math.round(Math.max(0, tips) / safeLoaders);

  return (
    <div
      className={`${
        noTopBorder ? '' : 'border-t border-slate-100 pt-3'
      } space-y-2.5`}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-bold text-slate-700">
          Чаевые сверху (не попадают в смету клиента)
        </span>
        {tips > 0 && (
          <span className="font-mono text-xs font-bold text-emerald-700 tabular-nums shrink-0">
            +{formatMoney(perLoader)} лей/чел
          </span>
        )}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        <div className="relative flex items-center">
          <NumericInput
            value={tips}
            onChange={onTipsChange}
            min={0}
            emptyWhenZero
            placeholder="Чаевые, лей"
            ariaLabel="Сумма чаевых в леях"
            className="h-11 w-full rounded-xl border border-slate-200 bg-slate-50 pl-3 pr-10 font-mono text-sm font-bold text-slate-900 tabular-nums placeholder:font-sans placeholder:text-xs placeholder:font-medium placeholder:text-slate-400 focus:border-slate-900 focus:bg-white focus:outline-none"
          />
          <span className="pointer-events-none absolute right-3 text-xs font-semibold text-slate-400">
            лей
          </span>
        </div>

        <input
          type="text"
          value={comment}
          onChange={(e) => onCommentChange(e.target.value)}
          placeholder="Комментарий к чаевым (необязат.)"
          aria-label="Комментарий к чаевым"
          className="h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 placeholder:text-xs placeholder:text-slate-400 focus:border-slate-900 focus:bg-white focus:outline-none"
        />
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
