import React, { useMemo, useState } from 'react';
import {
  Calendar,
  Check,
  ChevronDown,
  Clock,
  FileText,
  Layers,
  MapPin,
  Moon,
  Package,
  Piano,
  Plus,
  RotateCcw,
  SlidersHorizontal,
  Timer,
  Trash2,
  X,
} from 'lucide-react';
import {
  AppLanguage,
  CalculationResult,
  CalculatorState,
  Preorder,
  ShiftTimerState,
  TariffSettings,
} from '../types/calculator';
import {
  formatDuration,
  formatEstimateText,
  formatMoney,
} from '../utils/calculations';
import { getCurrency, tr } from '../utils/i18n';
import { AddressAutocompleteInput } from './AddressAutocompleteInput';
import { MessengerShareButtons } from './MessengerShareButtons';
import { NumericInput } from './NumericInput';
import { ShiftTimerWidget } from './ShiftTimerWidget';
import { SourceInputWithTags } from './SourceInputWithTags';
import { StepperInput } from './StepperInput';
import { ToggleSwitch } from './ToggleSwitch';
import { YandexMapsButton } from './YandexMapsButton';

interface CalculatorViewProps {
  lang: AppLanguage;
  state: CalculatorState;
  calc: CalculationResult;
  tariffs: TariffSettings;
  timerState: ShiftTimerState;
  linkedPreorder?: Preorder | null;
  addressSuggestions: string[];
  onDeleteAddressSuggestion: (address: string) => void;
  onCommitAddress?: (address: string) => void;
  sourceTags: string[];
  onChange: React.Dispatch<React.SetStateAction<CalculatorState>>;
  onStartTimer: (customStartedAt?: number) => void;
  onAdjustTimerStart: (newStartedAt: number) => void;
  onPauseTimer: () => void;
  onResumeTimer: () => void;
  onResetTimer: () => void;
  onApplyTimerElapsed: (hours: number, minutes: number) => void;
  onUnlinkPreorder: () => void;
  onReset: () => void;
  onOpenEstimate: () => void;
  onSaveToIncome: () => void;
  isSavingIncome?: boolean;
  justSavedIncome?: boolean;
  onNotify?: (message: string) => void;
}

export const CalculatorView: React.FC<CalculatorViewProps> = ({
  lang,
  state,
  calc,
  tariffs,
  timerState,
  linkedPreorder,
  addressSuggestions,
  onDeleteAddressSuggestion,
  onCommitAddress,
  sourceTags,
  onChange,
  onStartTimer,
  onAdjustTimerStart,
  onPauseTimer,
  onResumeTimer,
  onResetTimer,
  onApplyTimerElapsed,
  onUnlinkPreorder,
  onReset,
  onOpenEstimate,
  onSaveToIncome,
  isSavingIncome = false,
  justSavedIncome = false,
  onNotify,
}) => {
  const cur = getCurrency(lang);
  const personUnit = tr(lang, 'чел.', 'pers.');
  const hourUnit = tr(lang, 'ч', 'h');
  const minUnit = tr(lang, 'мин', 'min');
  const floorUnit = tr(lang, 'эт.', 'et.');
  const pcsUnit = tr(lang, 'шт', 'buc');
  const rollUnit = tr(lang, 'рул.', 'rol.');

  const [showConditions, setShowConditions] = useState(false);
  const [showSpecialModes, setShowSpecialModes] = useState(false);

  const update = (patch: Partial<CalculatorState>) => {
    onChange((prev) => ({ ...prev, ...patch }));
  };

  const estimateText = useMemo(
    () => formatEstimateText(state, calc, tariffs, lang),
    [state, calc, tariffs, lang]
  );

  const ensureDurationsList = (
    count: number,
    existing: CalculatorState['hourlyMemberDurations'],
    fallbackHours: number,
    fallbackMinutes: number
  ) =>
    Array.from({ length: Math.max(1, count) }, (_, i) => {
      const slot = existing?.[i];
      return slot
        ? { hours: slot.hours, minutes: slot.minutes }
        : { hours: fallbackHours, minutes: fallbackMinutes };
    });

  const handleHourlyLoadersChange = (nextCount: number) => {
    onChange((prev) => ({
      ...prev,
      hourlyLoadersCount: nextCount,
      hourlyMemberDurations: ensureDurationsList(
        nextCount,
        prev.hourlyMemberDurations,
        prev.hours,
        prev.minutes
      ),
      hourlyMyMemberIndex: Math.min(
        Math.max(0, nextCount - 1),
        Math.max(0, prev.hourlyMyMemberIndex)
      ),
    }));
  };

  const handleToggleIndividualHourly = (enabled: boolean) => {
    onChange((prev) => ({
      ...prev,
      hourlyIndividualEnabled: enabled,
      hourlyMemberDurations: ensureDurationsList(
        prev.hourlyLoadersCount,
        prev.hourlyMemberDurations,
        prev.hours,
        prev.minutes
      ),
      hourlyMyMemberIndex: Math.min(
        Math.max(0, prev.hourlyLoadersCount - 1),
        Math.max(0, prev.hourlyMyMemberIndex)
      ),
    }));
  };

  const handleMemberDurationChange = (
    index: number,
    hours: number,
    minutes: number
  ) => {
    onChange((prev) => {
      const nextList = ensureDurationsList(
        prev.hourlyLoadersCount,
        prev.hourlyMemberDurations,
        prev.hours,
        prev.minutes
      );
      nextList[index] = {
        hours: Math.max(0, Math.min(24, hours)),
        minutes: Math.max(0, Math.min(59, minutes)),
      };
      return {
        ...prev,
        hourlyMemberDurations: nextList,
      };
    });
  };

  const handleMemberMinutesStep = (index: number, nextMinutes: number) => {
    const list = ensureDurationsList(
      state.hourlyLoadersCount,
      state.hourlyMemberDurations,
      state.hours,
      state.minutes
    );
    const curSlot = list[index] ?? { hours: 1, minutes: 0 };
    if (nextMinutes >= 60) {
      handleMemberDurationChange(
        index,
        Math.min(24, curSlot.hours + 1),
        0
      );
    } else if (nextMinutes < 0) {
      if (curSlot.hours > 0) {
        handleMemberDurationChange(index, curSlot.hours - 1, 55);
      } else {
        handleMemberDurationChange(index, 0, 0);
      }
    } else {
      handleMemberDurationChange(index, curSlot.hours, nextMinutes);
    }
  };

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

  const specialModesEnabled =
    state.materialsEnabled || state.roofingEnabled || state.heavyEnabled;
  const specialActiveSum =
    calc.materialsTotal +
    calc.roofingTotal +
    calc.pianoTotal +
    calc.heavyItemsTotal;
  const specialTipsTotal =
    (state.materialsEnabled ? Math.max(0, state.materialsTips || 0) : 0) +
    (state.roofingEnabled ? Math.max(0, state.roofingTips || 0) : 0) +
    (state.heavyEnabled ? Math.max(0, state.heavyTips || 0) : 0);
  const isSpecialSumPositive = specialActiveSum > 0 || specialTipsTotal > 0;
  const activeSpecialNames: string[] = [];
  if (state.materialsEnabled) {
    activeSpecialNames.push(tr(lang, 'Стройматериалы', 'Materiale'));
  }
  if (state.roofingEnabled) {
    activeSpecialNames.push(tr(lang, 'Рубероид', 'Ruberoid'));
  }
  if (state.heavyEnabled) {
    activeSpecialNames.push(tr(lang, 'Пианино / >80 кг', 'Pianină / >80 kg'));
  }

  const hasConditionsActive = state.doubleRateEnabled || state.suburbEnabled;

  return (
    <div className="mx-auto max-w-6xl px-3 sm:px-6 pt-4 pb-60 lg:pb-10 space-y-4">
      {/* Top Prominent Order Timer (linked strictly to Hourly Work) */}
      <ShiftTimerWidget
        lang={lang}
        timerState={timerState}
        calcState={state}
        tariffs={tariffs}
        onStartOrder={onStartTimer}
        onAdjustStart={onAdjustTimerStart}
        onPauseOrder={onPauseTimer}
        onResumeOrder={onResumeTimer}
        onResetTimer={onResetTimer}
        onApplyElapsed={onApplyTimerElapsed}
        onNotify={onNotify}
      />

      {state.sourcePreOrderId && (
        <div className="flex items-center justify-between gap-2 rounded-xl border border-amber-300 bg-amber-50/90 px-3.5 py-2 text-xs text-slate-900">
          <div className="flex items-center gap-2 min-w-0">
            <Clock className="h-3.5 w-3.5 shrink-0 text-amber-700" />
            <span className="truncate font-semibold">
              {linkedPreorder
                ? tr(
                    lang,
                    `Предзаказ: ${linkedPreorder.orderTime}${linkedPreorder.address.trim() ? ` · ${linkedPreorder.address.trim()}` : ''}`,
                    `Precomandă: ${linkedPreorder.orderTime}${linkedPreorder.address.trim() ? ` · ${linkedPreorder.address.trim()}` : ''}`
                  )
                : tr(
                    lang,
                    'Заказ связан с предзаказом',
                    'Comandă legată de precomandă'
                  )}
            </span>
          </div>
          <button
            type="button"
            onClick={onUnlinkPreorder}
            aria-label={tr(
              lang,
              'Отвязать предзаказ',
              'Deconectează precomanda'
            )}
            className="inline-flex items-center gap-1 shrink-0 rounded-lg px-2 py-1 text-[11px] font-bold text-amber-900 hover:bg-amber-200/70"
          >
            <X className="h-3 w-3" />
            <span>{tr(lang, 'Отвязать', 'Deconectează')}</span>
          </button>
        </div>
      )}

      <div className="lg:grid lg:grid-cols-12 lg:items-start lg:gap-6">
        {/* Left Column: Primary Hourly Flow + Conditions + Collapsed Rare Special Modes */}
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
                      {tr(lang, 'Почасовая работа', 'Lucru pe oră')}
                    </h2>
                    <span className="inline-flex items-center rounded-md bg-[#FACC15] px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wide text-slate-950 shrink-0">
                      {tr(lang, 'Основной', 'Principal')}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 truncate">
                    {tr(
                      lang,
                      `${tariffs.firstHourRate} ${cur} 1-й час · ${tariffs.subsequentHourRate} ${cur}/ч далее`,
                      `${tariffs.firstHourRate} ${cur} prima oră · ${tariffs.subsequentHourRate} ${cur}/h ulterior`
                    )}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {state.hourlyEnabled && (
                  <span className="font-mono text-sm font-bold text-slate-900 tabular-nums">
                    {formatMoney(calc.hourlyTotal)} {cur}
                  </span>
                )}
                <ToggleSwitch
                  checked={state.hourlyEnabled}
                  onChange={(val) => update({ hourlyEnabled: val })}
                  ariaLabel={tr(
                    lang,
                    'Включить почасовую работу',
                    'Activează lucrul pe oră'
                  )}
                />
              </div>
            </div>

            {state.hourlyEnabled && (
              <div className="p-4 space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <StepperInput
                    label={tr(lang, 'Количество грузчиков', 'Hamali')}
                    value={state.hourlyLoadersCount}
                    onChange={handleHourlyLoadersChange}
                    min={1}
                    max={20}
                    suffix={personUnit}
                  />

                  {!state.hourlyIndividualEnabled && (
                    <>
                      <StepperInput
                        label={tr(lang, 'Часы', 'Ore')}
                        value={state.hours}
                        onChange={(v) => update({ hours: v })}
                        min={0}
                        max={24}
                        suffix={hourUnit}
                      />
                      <div className="flex flex-col gap-1.5">
                        <span className="text-xs font-semibold text-slate-600">
                          {tr(lang, 'Минуты (шаг 5)', 'Minute (pas 5)')}
                        </span>
                        <div className="inline-flex items-center rounded-xl border border-slate-200 bg-slate-50 p-1">
                          <button
                            type="button"
                            onClick={() => handleMinutesStep(state.minutes - 5)}
                            disabled={state.hours === 0 && state.minutes === 0}
                            aria-label={tr(
                              lang,
                              'Уменьшить минуты',
                              'Scade minutele'
                            )}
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
                              ariaLabel={tr(lang, 'Минуты', 'Minute')}
                              className="w-12 bg-transparent text-center font-mono text-lg font-bold text-slate-900 tabular-nums placeholder:text-slate-400 focus:outline-none"
                            />
                            <span className="text-xs font-semibold text-slate-500">
                              {minUnit}
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleMinutesStep(state.minutes + 5)}
                            aria-label={tr(
                              lang,
                              'Увеличить минуты',
                              'Adaugă minute'
                            )}
                            className="h-12 w-12 flex shrink-0 items-center justify-center rounded-lg bg-slate-900 text-white shadow-xs text-xl font-bold transition-transform duration-100 active:scale-95 hover:bg-slate-800"
                          >
                            +
                          </button>
                        </div>
                      </div>
                    </>
                  )}
                </div>

                {/* Toggle: individual crew durations */}
                {state.hourlyLoadersCount >= 2 && (
                  <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-2.5 sm:p-3 space-y-3 overflow-hidden">
                    <div className="flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="text-xs sm:text-sm font-bold text-slate-900">
                          {tr(
                            lang,
                            'Разное время работы в бригаде',
                            'Timp diferit în echipă'
                          )}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {tr(
                            lang,
                            'Если кто-то подключился позже или ушёл раньше',
                            'Dacă cineva a venit mai târziu sau a plecat mai devreme'
                          )}
                        </div>
                      </div>
                      <ToggleSwitch
                        checked={state.hourlyIndividualEnabled}
                        onChange={handleToggleIndividualHourly}
                        ariaLabel={tr(
                          lang,
                          'Разное время работы в бригаде',
                          'Timp diferit în echipă'
                        )}
                      />
                    </div>

                    {state.hourlyIndividualEnabled && (
                      <div className="space-y-2.5 pt-1 border-t border-slate-200/70 min-w-0">
                        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
                          <span>
                            {tr(
                              lang,
                              'Отметьте «Это я» для записи в «Мой доход»',
                              'Bifați «Eu» pentru «Venitul meu»'
                            )}
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              const first = state.hourlyMemberDurations?.[0] ?? {
                                hours: state.hours,
                                minutes: state.minutes,
                              };
                              update({
                                hourlyMemberDurations: Array.from(
                                  { length: state.hourlyLoadersCount },
                                  () => ({ ...first })
                                ),
                              });
                            }}
                            className="font-semibold text-amber-700 hover:underline"
                          >
                            {tr(
                              lang,
                              'Уравнять всех по №1',
                              'Egalizează toți după №1'
                            )}
                          </button>
                        </div>

                        <div className="space-y-2 min-w-0">
                          {Array.from(
                            { length: state.hourlyLoadersCount },
                            (_, idx) => {
                              const slot = state.hourlyMemberDurations?.[idx] ?? {
                                hours: state.hours,
                                minutes: state.minutes,
                              };
                              const isMe = state.hourlyMyMemberIndex === idx;
                              const memberSum =
                                calc.hourlyMemberTotals[idx] ?? 0;

                              return (
                                <div
                                  key={idx}
                                  className={`rounded-xl border p-2.5 space-y-2 transition-colors min-w-0 overflow-hidden ${
                                    isMe
                                      ? 'border-amber-400 bg-white shadow-xs'
                                      : 'border-slate-200 bg-white/80'
                                  }`}
                                >
                                  <div className="flex flex-wrap items-center justify-between gap-2 min-w-0">
                                    <div className="flex flex-wrap items-center gap-2 min-w-0">
                                      <span className="text-xs font-extrabold text-slate-900">
                                        {tr(lang, 'Грузчик', 'Hamal')} №
                                        {idx + 1}
                                      </span>
                                      <button
                                        type="button"
                                        onClick={() =>
                                          update({ hourlyMyMemberIndex: idx })
                                        }
                                        className={`rounded-lg px-2 py-0.5 text-[11px] font-bold transition-colors ${
                                          isMe
                                            ? 'bg-[#0F172A] text-[#FACC15]'
                                            : 'border border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100'
                                        }`}
                                      >
                                        {isMe
                                          ? tr(lang, '✓ Это я', '✓ Eu')
                                          : tr(lang, 'Это я', 'Eu')}
                                      </button>
                                    </div>
                                    <span className="font-mono text-xs sm:text-sm font-extrabold text-slate-900 tabular-nums shrink-0">
                                      {formatMoney(memberSum)} {cur}
                                    </span>
                                  </div>

                                  <div className="grid grid-cols-1 min-[380px]:grid-cols-2 gap-2 min-w-0">
                                    <StepperInput
                                      label={tr(lang, 'Часы', 'Ore')}
                                      value={slot.hours}
                                      onChange={(h) =>
                                        handleMemberDurationChange(
                                          idx,
                                          h,
                                          slot.minutes
                                        )
                                      }
                                      min={0}
                                      max={24}
                                      suffix={hourUnit}
                                      compact
                                    />
                                    <div className="flex flex-col gap-1.5 min-w-0 w-full">
                                      <span className="text-xs font-semibold text-slate-600 truncate">
                                        {tr(lang, 'Минуты', 'Minute')}
                                      </span>
                                      <div className="flex w-full min-w-0 items-center justify-between gap-0.5 rounded-xl border border-slate-200 bg-slate-50 p-1 overflow-hidden">
                                        <button
                                          type="button"
                                          onClick={() =>
                                            handleMemberMinutesStep(
                                              idx,
                                              slot.minutes - 5
                                            )
                                          }
                                          disabled={
                                            slot.hours === 0 &&
                                            slot.minutes === 0
                                          }
                                          aria-label={tr(
                                            lang,
                                            'Уменьшить минуты',
                                            'Scade minutele'
                                          )}
                                          className="h-9 w-8 sm:h-10 sm:w-10 flex shrink-0 items-center justify-center rounded-lg bg-white text-slate-900 border border-slate-200 font-bold disabled:opacity-35 hover:bg-slate-100"
                                        >
                                          −
                                        </button>
                                        <div className="flex flex-1 items-center justify-center gap-0.5 px-1 min-w-0">
                                          <NumericInput
                                            value={slot.minutes}
                                            onChange={(m) =>
                                              handleMemberDurationChange(
                                                idx,
                                                slot.hours,
                                                m
                                              )
                                            }
                                            min={0}
                                            max={59}
                                            placeholder="0"
                                            ariaLabel={tr(lang, 'Минуты', 'Minute')}
                                            className="w-8 sm:w-10 min-w-0 bg-transparent text-center font-mono text-base sm:text-lg font-bold text-slate-900 tabular-nums focus:outline-none"
                                          />
                                          <span className="text-[11px] sm:text-xs font-semibold text-slate-500 whitespace-nowrap shrink-0">
                                            {minUnit}
                                          </span>
                                        </div>
                                        <button
                                          type="button"
                                          onClick={() =>
                                            handleMemberMinutesStep(
                                              idx,
                                              slot.minutes + 5
                                            )
                                          }
                                          aria-label={tr(
                                            lang,
                                            'Увеличить минуты',
                                            'Adaugă minute'
                                          )}
                                          className="h-9 w-8 sm:h-10 sm:w-10 flex shrink-0 items-center justify-center rounded-lg bg-slate-900 text-white font-bold hover:bg-slate-800"
                                        >
                                          +
                                        </button>
                                      </div>
                                    </div>
                                  </div>
                                </div>
                              );
                            }
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* Live rounding summary */}
                <div className="rounded-xl bg-slate-50 px-3.5 py-2.5 text-xs text-slate-600 flex flex-wrap items-center justify-between gap-2">
                  {state.hourlyIndividualEnabled ? (
                    <>
                      <span>
                        {tr(
                          lang,
                          `Индивидуальное время · Моя доля (№${state.hourlyMyMemberIndex + 1})`,
                          `Timp individual · Partea mea (№${state.hourlyMyMemberIndex + 1})`
                        )}
                      </span>
                      <span className="font-mono font-bold text-slate-900 tabular-nums">
                        {formatMoney(calc.hourlyPerLoader)} {cur}
                      </span>
                    </>
                  ) : calc.rawTotalMinutes === 0 ? (
                    <span>
                      {tr(
                        lang,
                        'Укажите время работы (минимум 1 час)',
                        'Indicați timpul de lucru (minim 1 oră)'
                      )}
                    </span>
                  ) : calc.rawTotalMinutes <= 60 ? (
                    <>
                      <span>
                        {tr(lang, 'Минималка 1 час', 'Tarif minim 1 oră')} ·{' '}
                        <strong className="text-slate-900">
                          {formatMoney(tariffs.firstHourRate)} {cur}/{personUnit}
                        </strong>
                      </span>
                      <span className="font-mono font-bold text-slate-900 tabular-nums">
                        {formatMoney(calc.hourlyPerLoader)} {cur}/{personUnit}
                      </span>
                    </>
                  ) : (
                    <>
                      <span>
                        {tr(lang, 'К оплате:', 'De achitat:')}{' '}
                        <strong className="text-slate-900">
                          {formatDuration(calc.billedMinutes, lang)}
                        </strong>{' '}
                        {tr(
                          lang,
                          `(1-й час + ${formatDuration(calc.subsequentMinutes, lang)} по ${formatMoney(tariffs.subsequentHourRate)} ${cur}/ч)`,
                          `(prima oră + ${formatDuration(calc.subsequentMinutes, lang)} la ${formatMoney(tariffs.subsequentHourRate)} ${cur}/h)`
                        )}
                      </span>
                      <span className="font-mono font-bold text-slate-900 tabular-nums">
                        {formatMoney(calc.hourlyPerLoader)} {cur}/{personUnit}
                      </span>
                    </>
                  )}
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
                        {tr(
                          lang,
                          'Работа пешком без лифта выше 5-го этажа',
                          'Pe jos fără lift peste etajul 5'
                        )}
                      </div>
                      <div className="text-xs text-slate-500">
                        {tr(
                          lang,
                          `С 6-го этажа +${tariffs.extraFloorRate} ${cur} за этаж/час на грузчика`,
                          `De la etajul 6 +${tariffs.extraFloorRate} ${cur} per etaj/oră per hamal`
                        )}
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
                      ariaLabel={tr(
                        lang,
                        'Включить доплату за этажность без лифта',
                        'Activează adaousul pentru etaje fără lift'
                      )}
                    />
                  </div>

                  {state.walkUpEnabled && (
                    <div className="space-y-3 pt-1">
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <StepperInput
                          label={tr(lang, 'Этаж', 'Etaj')}
                          value={state.walkUpFloor}
                          onChange={(v) => update({ walkUpFloor: v })}
                          min={1}
                          max={30}
                          suffix={floorUnit}
                          compact
                        />

                        <StepperInput
                          label={tr(lang, 'Пешком (часы)', 'Pe jos (ore)')}
                          value={effectiveWalkUpHours}
                          onChange={(h) =>
                            setWalkUpTotalMinutes(
                              h * 60 + effectiveWalkUpMinutes
                            )
                          }
                          min={0}
                          max={24}
                          suffix={hourUnit}
                          compact
                        />

                        <div className="flex flex-col gap-1.5">
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-semibold text-slate-600">
                              {tr(lang, 'Пешком (минуты)', 'Pe jos (minute)')}
                            </span>
                            {!state.walkUpSynced && (
                              <button
                                type="button"
                                onClick={() => update({ walkUpSynced: true })}
                                className="text-xs font-semibold text-amber-700 hover:underline"
                              >
                                {tr(lang, 'Весь заказ', 'Toată comanda')}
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
                              aria-label={tr(
                                lang,
                                'Уменьшить минуты пешком',
                                'Scade minutele pe jos'
                              )}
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
                                ariaLabel={tr(
                                  lang,
                                  'Минуты пешком',
                                  'Minute pe jos'
                                )}
                                className="w-12 bg-transparent text-center font-mono text-base font-bold text-slate-900 tabular-nums placeholder:text-slate-400 focus:outline-none"
                              />
                              <span className="text-xs font-semibold text-slate-500">
                                {minUnit}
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
                              aria-label={tr(
                                lang,
                                'Увеличить минуты пешком',
                                'Adaugă minute pe jos'
                              )}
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
                            tr(
                              lang,
                              '1–5 этаж: доплата 0 лей',
                              'Etajul 1–5: adaous 0 lei'
                            )
                          ) : (
                            <>
                              {calc.elevatorMinutes > 0
                                ? `${formatDuration(calc.elevatorMinutes, lang)} ${tr(lang, 'на лифте', 'cu liftul')} + `
                                : ''}
                              <strong className="text-slate-900">
                                {formatDuration(calc.walkUpBilledMinutes, lang)}{' '}
                                {tr(lang, 'пешком', 'pe jos')}
                              </strong>{' '}
                              {tr(
                                lang,
                                `на ${state.walkUpFloor}-й этаж`,
                                `până la etajul ${state.walkUpFloor}`
                              )}
                              {calc.walkUpRawMinutes !==
                              calc.walkUpBilledMinutes
                                ? tr(
                                    lang,
                                    ` (округл. с ${formatDuration(calc.walkUpRawMinutes, lang)})`,
                                    ` (rotunjit de la ${formatDuration(calc.walkUpRawMinutes, lang)})`
                                  )
                                : ''}
                            </>
                          )}
                        </span>
                        <span className="font-mono font-bold text-slate-900 tabular-nums">
                          +{formatMoney(calc.walkUpTotal)} {cur}
                        </span>
                      </div>
                    </div>
                  )}
                </div>

                {/* One-time Heavy / Bulky Item Surcharge sub-block */}
                <div
                  className={
                    state.hourlyHeavyEnabled
                      ? 'rounded-xl border border-amber-300 bg-orange-50/85 p-3 space-y-3'
                      : 'border-t border-slate-100 pt-3 space-y-3'
                  }
                >
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <div className="text-sm font-semibold text-slate-900">
                        {tr(
                          lang,
                          'Тяжёлый / габаритный предмет (разово)',
                          'Obiect greu / voluminos (adaos unic)'
                        )}
                      </div>
                      <div className="text-xs text-slate-500">
                        {tr(
                          lang,
                          'Беговая дорожка, массивный шкаф и т.п.',
                          'Bandă de alergat, dulap masiv etc.'
                        )}
                      </div>
                    </div>
                    <ToggleSwitch
                      checked={state.hourlyHeavyEnabled}
                      onChange={(hourlyHeavyEnabled) =>
                        update({ hourlyHeavyEnabled })
                      }
                      ariaLabel={tr(
                        lang,
                        'Включить разовую надбавку за тяжёлый или габаритный предмет',
                        'Activează adaosul unic pentru obiect greu sau voluminos'
                      )}
                    />
                  </div>

                  {state.hourlyHeavyEnabled && (
                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 pt-1">
                      <div className="sm:col-span-5 relative flex items-center">
                        <NumericInput
                          value={state.hourlyHeavySurcharge}
                          onChange={(hourlyHeavySurcharge) =>
                            update({ hourlyHeavySurcharge })
                          }
                          min={0}
                          emptyWhenZero
                          placeholder={tr(lang, 'Сумма, лей', 'Sumă, lei')}
                          ariaLabel={tr(
                            lang,
                            'Сумма надбавки за тяжёлый предмет',
                            'Suma adaosului pentru obiect greu'
                          )}
                          className="h-11 w-full rounded-xl border border-slate-300 bg-white pl-3 pr-11 font-mono text-sm font-bold text-slate-900 tabular-nums placeholder:font-sans placeholder:text-xs placeholder:font-medium placeholder:text-slate-400 focus:border-slate-900 focus:outline-none"
                        />
                        <span className="pointer-events-none absolute right-3 text-xs font-semibold text-slate-400">
                          {cur}
                        </span>
                      </div>
                      <div className="sm:col-span-7">
                        <input
                          type="text"
                          maxLength={200}
                          value={state.hourlyHeavyComment}
                          onChange={(e) =>
                            update({ hourlyHeavyComment: e.target.value })
                          }
                          placeholder={tr(
                            lang,
                            'Предмет (напр.: беговая дорожка)',
                            'Obiect (ex.: bandă de alergat)'
                          )}
                          aria-label={tr(
                            lang,
                            'Комментарий к тяжёлому предмету',
                            'Descriere obiect greu'
                          )}
                          className="h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900 placeholder:text-xs placeholder:text-slate-400 focus:border-slate-900 focus:outline-none"
                        />
                      </div>
                    </div>
                  )}
                </div>

                {/* Embedded Tips */}
                <EmbeddedTipsSection
                  lang={lang}
                  tips={state.hourlyTips}
                  loadersCount={state.hourlyLoadersCount}
                  onTipsChange={(hourlyTips) => update({ hourlyTips })}
                />
              </div>
            )}
          </section>

          {/* Compact Collapsible Surcharges / Additional Conditions Accordion */}
          <section
            className={`rounded-2xl border overflow-hidden transition-colors ${
              hasConditionsActive
                ? 'border-amber-300 bg-orange-50/45'
                : 'border-slate-200 bg-white'
            }`}
          >
            <button
              type="button"
              onClick={() => setShowConditions((v) => !v)}
              aria-expanded={showConditions}
              className={`flex w-full min-h-[52px] items-center justify-between gap-3 px-4 py-2.5 text-left transition-colors ${
                hasConditionsActive
                  ? 'bg-orange-100/60 hover:bg-orange-100/80'
                  : 'bg-slate-50/70 hover:bg-slate-100/80'
              }`}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <span
                  className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
                    hasConditionsActive
                      ? 'bg-amber-200/80 text-amber-950'
                      : 'bg-slate-900 text-[#FACC15]'
                  }`}
                >
                  <SlidersHorizontal className="h-4 w-4" />
                </span>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="text-sm font-bold text-slate-900">
                      {tr(
                        lang,
                        'Дополнительные условия / Надбавки',
                        'Condiții suplimentare / Adaosuri'
                      )}
                    </span>
                    {state.doubleRateEnabled && (
                      <span className="inline-flex items-center rounded-md bg-amber-300/90 px-1.5 py-0.5 font-mono text-[10px] font-extrabold text-amber-950 shrink-0">
                        ×{tariffs.nightWeekendMultiplier}
                      </span>
                    )}
                    {state.suburbEnabled && (
                      <span className="inline-flex items-center rounded-md bg-amber-300/90 px-1.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wide text-amber-950 shrink-0">
                        {tr(lang, 'Пригород', 'Suburbie')}
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-slate-500 truncate">
                    {hasConditionsActive
                      ? tr(
                          lang,
                          'При ×2 удваивается только базовая стоимость работ',
                          'La ×2 se dublează doar costul de bază al lucrărilor'
                        )
                      : tr(
                          lang,
                          `Тариф ×${tariffs.nightWeekendMultiplier}, пригород (+${formatMoney(tariffs.suburbPerLoaderRate)} ${cur}/${personUnit})`,
                          `Tarif ×${tariffs.nightWeekendMultiplier}, suburbie (+${formatMoney(tariffs.suburbPerLoaderRate)} ${cur}/${personUnit})`
                        )}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {state.suburbEnabled && calc.suburbTotal > 0 && (
                  <span className="font-mono text-sm font-bold text-slate-900 tabular-nums">
                    +{formatMoney(calc.suburbTotal)} {cur}
                  </span>
                )}
                <ChevronDown
                  className={`h-4 w-4 text-slate-500 transition-transform duration-200 ${
                    showConditions ? 'rotate-180' : ''
                  }`}
                />
              </div>
            </button>

            {showConditions && (
              <div className="divide-y divide-slate-100 border-t border-slate-200/80 bg-white px-4">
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
                        {tr(
                          lang,
                          `Тариф ×${tariffs.nightWeekendMultiplier} (ночь / выходной)`,
                          `Tarif ×${tariffs.nightWeekendMultiplier} (noapte / weekend)`
                        )}
                      </div>
                      <div className="text-xs text-slate-500">
                        {tr(
                          lang,
                          'Ночь (21:00–07:00), выходные и праздники',
                          'Noapte (21:00–07:00), weekend și sărbători'
                        )}
                      </div>
                    </div>
                  </div>
                  <ToggleSwitch
                    checked={state.doubleRateEnabled}
                    onChange={(val) => update({ doubleRateEnabled: val })}
                    ariaLabel={tr(
                      lang,
                      'Включить тариф ×2 за ночь, выходные и праздники',
                      'Activează tarif ×2 pentru noapte, weekend și sărbători'
                    )}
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
                        {tr(
                          lang,
                          `Пригород Кишинёва (+${formatMoney(tariffs.suburbPerLoaderRate)} ${cur}/${tr(lang, 'чел', 'pers')})`,
                          `Suburbia Chișinău (+${formatMoney(tariffs.suburbPerLoaderRate)} ${cur}/${personUnit})`
                        )}
                      </div>
                      <div className="text-xs text-slate-500">
                        {state.suburbEnabled
                          ? `${calc.suburbLoadersCount} ${personUnit} × ${formatMoney(tariffs.suburbPerLoaderRate)} = +${formatMoney(calc.suburbTotal)} ${cur}`
                          : tr(
                              lang,
                              `Добавляет по ${formatMoney(tariffs.suburbPerLoaderRate)} ${cur} за каждого грузчика`,
                              `Adaugă câte ${formatMoney(tariffs.suburbPerLoaderRate)} ${cur} pentru fiecare hamal`
                            )}
                      </div>
                    </div>
                  </div>
                  <ToggleSwitch
                    checked={state.suburbEnabled}
                    onChange={(val) => update({ suburbEnabled: val })}
                    ariaLabel={tr(
                      lang,
                      'Включить доплату за пригород Кишинёва',
                      'Activează adaousul pentru suburbia Chișinău'
                    )}
                  />
                </div>
              </div>
            )}
          </section>

          {/* Address, Source / Tag & Note (directly accessible for active order draft) */}
          <section className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="block space-y-1">
                <div className="flex flex-wrap items-center justify-between gap-1.5 min-h-[26px]">
                  <span className="text-xs font-semibold text-slate-600">
                    {tr(lang, 'Адрес', 'Adresă')}
                  </span>
                  <YandexMapsButton address={state.address} lang={lang} />
                </div>
                <AddressAutocompleteInput
                  lang={lang}
                  value={state.address}
                  onChange={(address) => update({ address })}
                  suggestions={addressSuggestions}
                  onDeleteSuggestion={onDeleteAddressSuggestion}
                  onCommitAddress={onCommitAddress}
                  placeholder={tr(lang, 'Напр.: Дачия 50', 'Ex.: Dacia 50')}
                  ariaLabel={tr(lang, 'Адрес', 'Adresă')}
                />
              </div>

              <div className="block space-y-1">
                <span className="text-xs font-semibold text-slate-600">
                  {tr(lang, 'От кого / источник', 'De la cine / sursă')}
                </span>
                <SourceInputWithTags
                  lang={lang}
                  value={state.source}
                  onChange={(source) => update({ source })}
                  sourceTags={sourceTags}
                  placeholder={tr(
                    lang,
                    'Напр.: имя, диспетчер',
                    'Ex.: nume, dispecer'
                  )}
                  ariaLabel={tr(
                    lang,
                    'От кого / источник',
                    'De la cine / sursă'
                  )}
                />
              </div>
            </div>

            <label className="block space-y-1">
              <span className="text-xs font-semibold text-slate-600">
                {tr(
                  lang,
                  'Заметка / нюансы (необязательно)',
                  'Notă / detalii (opțional)'
                )}
              </span>
              <input
                type="text"
                maxLength={500}
                value={state.orderComment}
                onChange={(e) => update({ orderComment: e.target.value })}
                placeholder={tr(
                  lang,
                  'Этаж, код двери, детали заказа...',
                  'Etaj, cod ușă, detalii comandă...'
                )}
                aria-label={tr(lang, 'Заметка', 'Notă')}
                className="h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:bg-white focus:outline-none"
              />
            </label>
          </section>

          {/* Compact Collapsible Rare Special Calculations (Materials, Roofing, Piano & Heavy >80kg) */}
          <section
            className={`rounded-2xl border overflow-hidden transition-colors ${
              isSpecialSumPositive
                ? 'border-amber-300 bg-orange-50/45'
                : specialModesEnabled
                  ? 'border-amber-300/80 bg-orange-50/25'
                  : 'border-slate-200 bg-white'
            }`}
          >
            <button
              type="button"
              onClick={() => setShowSpecialModes((v) => !v)}
              aria-expanded={showSpecialModes}
              className={`flex w-full min-h-[52px] items-center justify-between gap-3 px-4 py-2.5 text-left transition-colors ${
                isSpecialSumPositive || specialModesEnabled
                  ? 'bg-orange-100/60 hover:bg-orange-100/80'
                  : 'bg-slate-50/70 hover:bg-slate-100/80'
              }`}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <span
                  className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
                    isSpecialSumPositive || specialModesEnabled
                      ? 'bg-amber-200/80 text-amber-950'
                      : 'bg-slate-200/80 text-slate-700'
                  }`}
                >
                  <Layers className="h-4 w-4" />
                </span>
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-sm font-bold text-slate-900">
                      {tr(
                        lang,
                        'Спецрасчёты / редкие',
                        'Calcule speciale / rare'
                      )}
                    </span>
                    {(specialModesEnabled || isSpecialSumPositive) && (
                      <span className="inline-flex items-center gap-1 rounded-md bg-amber-300/80 px-1.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wide text-amber-950 shrink-0">
                        <span className="h-1.5 w-1.5 rounded-xs bg-amber-900" />
                        {tr(lang, 'Активно', 'Activ')}
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-slate-500 truncate">
                    {specialModesEnabled
                      ? activeSpecialNames.join(' · ')
                      : tr(
                          lang,
                          'Стройматериалы, мусор, рубероид, пианино / >80 кг',
                          'Materiale, moloz, ruberoid, pianină / >80 kg'
                        )}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {specialActiveSum > 0 ? (
                  <span className="font-mono text-sm font-bold text-slate-900 tabular-nums">
                    +{formatMoney(specialActiveSum)} {cur}
                  </span>
                ) : specialTipsTotal > 0 ? (
                  <span className="font-mono text-xs font-bold text-emerald-700 tabular-nums">
                    +{formatMoney(specialTipsTotal)} {cur}{' '}
                    {tr(lang, 'чаев.', 'bacș.')}
                  </span>
                ) : specialModesEnabled ? (
                  <span className="font-mono text-xs font-semibold text-amber-900 tabular-nums">
                    0 {cur}
                  </span>
                ) : null}
                <ChevronDown
                  className={`h-4 w-4 text-slate-500 transition-transform duration-200 ${
                    showSpecialModes ? 'rotate-180' : ''
                  }`}
                />
              </div>
            </button>

            {showSpecialModes && (
              <div className="border-t border-slate-200/80 bg-slate-50/50 p-3 space-y-3">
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
                          {tr(
                            lang,
                            'Стройматериалы и мусор',
                            'Materiale de construcție și moloz'
                          )}
                        </h2>
                        <p className="text-xs text-slate-500 truncate">
                          {tr(
                            lang,
                            'Шт. × этаж × цена за 1 этаж',
                            'Buc. × etaj × preț per 1 etaj'
                          )}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      {state.materialsEnabled && (
                        <span className="font-mono text-sm font-bold text-slate-900 tabular-nums">
                          {formatMoney(calc.materialsTotal)} {cur}
                        </span>
                      )}
                      <ToggleSwitch
                        checked={state.materialsEnabled}
                        onChange={(val) => update({ materialsEnabled: val })}
                        ariaLabel={tr(
                          lang,
                          'Включить стройматериалы и вынос мусора',
                          'Activează materiale de construcție și moloz'
                        )}
                      />
                    </div>
                  </div>

                  {state.materialsEnabled && (
                    <div className="divide-y divide-slate-100 px-4">
                      <div className="py-3.5 grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <StepperInput
                          label={tr(lang, 'Количество грузчиков', 'Hamali')}
                          value={state.materialsLoadersCount}
                          onChange={(v) => update({ materialsLoadersCount: v })}
                          min={1}
                          max={20}
                          suffix={personUnit}
                          compact
                        />
                        <StepperInput
                          label={tr(
                            lang,
                            'Этаж подъёма / спуска',
                            'Etaj urcare / coborâre'
                          )}
                          value={state.materialsFloor}
                          onChange={(v) => update({ materialsFloor: v })}
                          min={1}
                          max={30}
                          suffix={floorUnit}
                          compact
                        />
                      </div>

                      <MaterialRow
                        lang={lang}
                        title={tr(lang, 'Мешки до 30 кг', 'Saci până la 30 kg')}
                        subtitle={tr(
                          lang,
                          'Смеси, штукатурка, лёгкий строймусор, кирпичи и т.д.',
                          'Amestecuri, tencuială, moloz ușor, cărămidă etc.'
                        )}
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
                        lang={lang}
                        title={tr(
                          lang,
                          'Мешки от 40 кг и выше',
                          'Saci de la 40 kg și mai mult'
                        )}
                        subtitle={tr(
                          lang,
                          'Цемент, тяжёлый мусор',
                          'Ciment, moloz greu'
                        )}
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
                        lang={lang}
                        title={tr(
                          lang,
                          'Листы гипсокартона',
                          'Foi de gips-carton'
                        )}
                        subtitle={tr(
                          lang,
                          'Укажите итоговую цену за лист/этаж (с учётом сложности проноса)',
                          'Indicați prețul final per foaie/etaj (cu dificultatea transportului)'
                        )}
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
                          lang={lang}
                          tips={state.materialsTips}
                          loadersCount={state.materialsLoadersCount}
                          onTipsChange={(materialsTips) =>
                            update({ materialsTips })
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
                          {tr(lang, 'Рубероид', 'Ruberoid')}
                        </h2>
                        <p className="text-xs text-slate-500 truncate">
                          {tr(
                            lang,
                            `${tariffs.roofingPerRollFloorRate} ${cur} за этаж за 1 рулон (с 1-го этажа)`,
                            `${tariffs.roofingPerRollFloorRate} ${cur} per etaj per 1 rulou (de la et. 1)`
                          )}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      {state.roofingEnabled && (
                        <span className="font-mono text-sm font-bold text-slate-900 tabular-nums">
                          {formatMoney(calc.roofingTotal)} {cur}
                        </span>
                      )}
                      <ToggleSwitch
                        checked={state.roofingEnabled}
                        onChange={(val) => update({ roofingEnabled: val })}
                        ariaLabel={tr(
                          lang,
                          'Включить расчёт рубероида',
                          'Activează calculul pentru ruberoid'
                        )}
                      />
                    </div>
                  </div>

                  {state.roofingEnabled && (
                    <div className="p-4 space-y-4">
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <StepperInput
                          label={tr(lang, 'Количество грузчиков', 'Hamali')}
                          value={state.roofingLoadersCount}
                          onChange={(v) => update({ roofingLoadersCount: v })}
                          min={1}
                          max={20}
                          suffix={personUnit}
                          compact
                        />
                        <StepperInput
                          label={tr(
                            lang,
                            'Количество рулонов',
                            'Număr de rulouri'
                          )}
                          value={state.rollsCount}
                          onChange={(v) => update({ rollsCount: v })}
                          min={0}
                          max={500}
                          suffix={rollUnit}
                          compact
                        />
                        <StepperInput
                          label={tr(lang, 'Этаж подъёма', 'Etaj ridicare')}
                          value={state.roofingFloor}
                          onChange={(v) => update({ roofingFloor: v })}
                          min={1}
                          max={30}
                          suffix={floorUnit}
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
                              {tr(
                                lang,
                                `Подъём на крышу (+${formatMoney(state.roofAccessFeePerLoader)} ${cur}/${personUnit})`,
                                `Ridicare pe acoperiș (+${formatMoney(state.roofAccessFeePerLoader)} ${cur}/${personUnit})`
                              )}
                            </span>
                            {state.roofAccessEnabled && (
                              <span className="text-xs text-slate-500">
                                {tr(
                                  lang,
                                  'Итого за крышу:',
                                  'Total acoperiș:'
                                )}{' '}
                                {state.roofingLoadersCount} {personUnit} ×{' '}
                                {formatMoney(state.roofAccessFeePerLoader)} ={' '}
                                <strong className="text-slate-900">
                                  {formatMoney(calc.roofingAccessTotal)} {cur}
                                </strong>{' '}
                                {tr(
                                  lang,
                                  '(не удваивается при ×2)',
                                  '(nu se dublează la ×2)'
                                )}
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
                              ariaLabel={tr(
                                lang,
                                'Надбавка за подъём на крышу за человека',
                                'Adaos ridicare pe acoperiș per persoană'
                              )}
                              className="h-11 w-full rounded-xl border border-slate-300 pl-3 pr-16 font-mono text-sm font-bold text-slate-900 tabular-nums placeholder:text-slate-400 focus:border-slate-900 focus:outline-none"
                            />
                            <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-[11px] font-semibold text-slate-400">
                              {cur}/{tr(lang, 'чел', 'pers')}
                            </span>
                          </div>
                        )}
                      </div>

                      <EmbeddedTipsSection
                        lang={lang}
                        tips={state.roofingTips}
                        loadersCount={state.roofingLoadersCount}
                        onTipsChange={(roofingTips) => update({ roofingTips })}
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
                          {tr(
                            lang,
                            'Пианино и тяжёлые грузы (>80 кг)',
                            'Pianină și greutăți (>80 kg)'
                          )}
                        </h2>
                        <p className="text-xs text-slate-500 truncate">
                          {tr(
                            lang,
                            'Пианино, сейфы, холодильники, сборка',
                            'Pianină, seifuri, frigidere, asamblare'
                          )}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      {state.heavyEnabled && (
                        <span className="font-mono text-sm font-bold text-slate-900 tabular-nums">
                          {formatMoney(calc.pianoTotal + calc.heavyItemsTotal)}{' '}
                          {cur}
                        </span>
                      )}
                      <ToggleSwitch
                        checked={state.heavyEnabled}
                        onChange={(val) => update({ heavyEnabled: val })}
                        ariaLabel={tr(
                          lang,
                          'Включить пианино и тяжёлые грузы',
                          'Activează pianină și greutăți'
                        )}
                      />
                    </div>
                  </div>

                  {state.heavyEnabled && (
                    <div className="p-4 space-y-4">
                      {/* Independent loaders count inside Block 4 */}
                      <StepperInput
                        label={tr(lang, 'Количество грузчиков', 'Hamali')}
                        value={state.heavyLoadersCount}
                        onChange={(v) => update({ heavyLoadersCount: v })}
                        min={1}
                        max={20}
                        suffix={personUnit}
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
                              {tr(lang, 'Режим «Пианино»', 'Regim «Pianină»')}
                            </div>
                            <div className="text-xs text-slate-500">
                              {tr(
                                lang,
                                `База ${tariffs.pianoBaseRate} ${cur}/место · ${tariffs.pianoFloorRate} ${cur} за этаж`,
                                `Bază ${tariffs.pianoBaseRate} ${cur}/loc · ${tariffs.pianoFloorRate} ${cur} per etaj`
                              )}
                            </div>
                          </div>
                          <ToggleSwitch
                            checked={state.pianoEnabled}
                            onChange={(val) => update({ pianoEnabled: val })}
                            ariaLabel={tr(
                              lang,
                              'Включить режим пианино',
                              'Activează regimul pianină'
                            )}
                          />
                        </div>

                        {state.pianoEnabled && (
                          <div className="space-y-3 pt-1">
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                              <StepperInput
                                label={tr(
                                  lang,
                                  'Норматив (мест)',
                                  'Normă (locuri)'
                                )}
                                value={state.pianoNorm}
                                onChange={(v) => update({ pianoNorm: v })}
                                min={1}
                                max={10}
                                compact
                              />
                              <StepperInput
                                label={tr(
                                  lang,
                                  'Сумма этажей (всего)',
                                  'Total etaje'
                                )}
                                value={state.pianoTotalFloors}
                                onChange={(v) =>
                                  update({ pianoTotalFloors: v })
                                }
                                min={0}
                                max={60}
                                suffix={floorUnit}
                                compact
                              />
                            </div>

                            <div className="rounded-xl bg-white/90 border border-amber-200/70 px-3.5 py-2.5 text-xs text-slate-600 flex flex-wrap items-center justify-between gap-2">
                              <span>
                                {tr(lang, 'База', 'Bază')}{' '}
                                {formatMoney(calc.pianoBaseTotal)} +{' '}
                                {tr(lang, 'этажность', 'etaje')}{' '}
                                {formatMoney(calc.pianoFloorsTotal)} ={' '}
                                <strong className="text-slate-900">
                                  {formatMoney(calc.pianoTotal)} {cur}
                                </strong>
                              </span>
                              <span className="font-mono font-bold text-amber-800 tabular-nums">
                                {tr(lang, 'Доля 1 чел.:', 'Partea 1 pers.:')}{' '}
                                {formatMoney(calc.pianoPerLoader)} {cur}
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
                              {tr(
                                lang,
                                'Договорные позиции',
                                'Poziții negociate'
                              )}
                            </div>
                            <div className="text-xs text-slate-500">
                              {tr(
                                lang,
                                'Сейфы, холодильники >80 кг, сборка/разборка',
                                'Seifuri, frigidere >80 kg, asamblare/dezasamblare'
                              )}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={handleAddHeavyItem}
                            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 whitespace-nowrap shrink-0"
                          >
                            <Plus className="h-4 w-4" />
                            <span>
                              {tr(lang, 'Добавить позицию', 'Adaugă poziție')}
                            </span>
                          </button>
                        </div>

                        {state.heavyItems.length > 0 && (
                          <div className="divide-y divide-slate-100 border-t border-slate-100">
                            {state.heavyItems.map((item, index) => (
                              <div
                                key={item.id}
                                className={`flex flex-col sm:flex-row sm:items-center gap-2 py-2.5 transition-colors ${
                                  item.price > 0
                                    ? 'bg-orange-50/90 -mx-4 px-4'
                                    : ''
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
                                  placeholder={tr(
                                    lang,
                                    `Позиция ${index + 1} (напр., Сейф 120 кг)`,
                                    `Poziția ${index + 1} (ex., Seif 120 kg)`
                                  )}
                                  className="h-11 flex-1 rounded-xl border border-slate-300 px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none"
                                />
                                <div className="flex items-center gap-2">
                                  <div className="relative flex-1 sm:w-36 sm:flex-none">
                                    <NumericInput
                                      value={item.price}
                                      onChange={(price) =>
                                        handleUpdateHeavyItem(item.id, {
                                          price,
                                        })
                                      }
                                      min={0}
                                      emptyWhenZero
                                      placeholder={tr(lang, 'Сумма', 'Sumă')}
                                      ariaLabel={tr(
                                        lang,
                                        'Сумма за позицию',
                                        'Sumă per poziție'
                                      )}
                                      className="h-11 w-full rounded-xl border border-slate-300 pl-3 pr-10 font-mono text-sm font-bold text-slate-900 tabular-nums placeholder:font-sans placeholder:font-medium placeholder:text-slate-400 focus:border-slate-900 focus:outline-none"
                                    />
                                    <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs font-semibold text-slate-400">
                                      {cur}
                                    </span>
                                  </div>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleRemoveHeavyItem(item.id)
                                    }
                                    aria-label={tr(
                                      lang,
                                      'Удалить позицию',
                                      'Șterge poziția'
                                    )}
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
                        lang={lang}
                        tips={state.heavyTips}
                        loadersCount={state.heavyLoadersCount}
                        onTipsChange={(heavyTips) => update({ heavyTips })}
                      />
                    </div>
                  )}
                </section>
              </div>
            )}
          </section>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            {timerState.startedAt !== null ||
            timerState.isPaused ||
            timerState.accumulatedSeconds > 0 ? (
              <div className="inline-flex items-center gap-1.5 rounded-xl border border-amber-200 bg-amber-50/90 px-3 py-2 text-[11px] font-semibold text-amber-950">
                <Timer className="h-3.5 w-3.5 shrink-0 text-amber-700" />
                <span>
                  {timerState.isPaused
                    ? tr(
                        lang,
                        'Таймер на паузе и не сбросится при очистке полей',
                        'Cronometrul este în pauză și nu va fi resetat la golirea câmpurilor'
                      )
                    : tr(
                        lang,
                        'Таймер продолжает идти — очистятся только поля формы',
                        'Cronometrul continuă — se vor goli doar câmpurile formularului'
                      )}
                </span>
              </div>
            ) : (
              <span />
            )}

            <button
              type="button"
              onClick={onReset}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-3 text-xs font-semibold text-slate-500 hover:bg-slate-200/60 hover:text-slate-900 ml-auto"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>
                {tr(lang, 'Сбросить калькулятор', 'Resetează calculatorul')}
              </span>
            </button>
          </div>
        </div>

        {/* Right Column (Desktop Sticky Summary) */}
        <aside className="hidden lg:block lg:col-span-5 lg:sticky lg:top-6">
          <div className="rounded-2xl border border-slate-200 bg-white p-6 space-y-5">
            <div>
              <div className="text-xs font-semibold text-slate-500">
                {tr(
                  lang,
                  'Итого за заказ (без чаевых)',
                  'Total comandă (fără bacșiș)'
                )}
              </div>
              <div className="mt-1 font-mono text-4xl font-extrabold text-slate-900 tabular-nums">
                {formatMoney(calc.grandTotal)} {cur}
              </div>
              <div className="mt-2 border-t border-slate-100 pt-2.5">
                <div className="flex items-center justify-between text-sm">
                  <span className="font-medium text-slate-600">
                    {state.hourlyEnabled && state.hourlyIndividualEnabled
                      ? tr(
                          lang,
                          `Моя доля (Грузчик №${state.hourlyMyMemberIndex + 1})`,
                          `Partea mea (Hamal №${state.hourlyMyMemberIndex + 1})`
                        )
                      : tr(
                          lang,
                          'На 1 грузчика (моя доля)',
                          'Per hamal (partea mea)'
                        )}
                  </span>
                  <span className="font-mono text-lg font-bold text-emerald-700 tabular-nums">
                    {formatMoney(calc.myShareTotal)} {cur}
                  </span>
                </div>
                {calc.tipsPerLoader > 0 && (
                  <div className="mt-0.5 text-right text-xs text-slate-500">
                    {tr(lang, 'включая чаевые', 'inclusiv bacșiș')} +
                    {formatMoney(calc.tipsPerLoader)} {cur}/{personUnit}
                  </div>
                )}
              </div>
            </div>

            {/* Breakdown rows */}
            <div className="space-y-2 border-t border-slate-100 pt-4 text-sm">
              {calc.hourlyTotal > 0 && (
                <div className="flex justify-between gap-2 text-slate-700">
                  <span>
                    {tr(lang, 'Почасовая', 'Lucru pe oră')} (
                    {state.hourlyLoadersCount} {personUnit})
                  </span>
                  <span className="font-mono font-semibold tabular-nums">
                    {formatMoney(calc.hourlyTotal)} {cur}
                  </span>
                </div>
              )}
              {calc.materialsTotal > 0 && (
                <div className="flex justify-between gap-2 text-slate-700">
                  <span>
                    {tr(lang, 'Стройматериалы', 'Materiale de construcție')} (
                    {state.materialsLoadersCount} {personUnit})
                  </span>
                  <span className="font-mono font-semibold tabular-nums">
                    {formatMoney(calc.materialsTotal)} {cur}
                  </span>
                </div>
              )}
              {calc.roofingRollsTotal > 0 && (
                <div className="flex justify-between gap-2 text-slate-700">
                  <span>
                    {tr(lang, 'Рубероид', 'Ruberoid')} (
                    {state.roofingLoadersCount} {personUnit})
                  </span>
                  <span className="font-mono font-semibold tabular-nums">
                    {formatMoney(calc.roofingRollsTotal)} {cur}
                  </span>
                </div>
              )}
              {calc.pianoTotal > 0 && (
                <div className="flex justify-between gap-2 text-slate-700">
                  <span>
                    {tr(lang, 'Пианино', 'Pianină')} ({state.heavyLoadersCount}{' '}
                    {personUnit})
                  </span>
                  <span className="font-mono font-semibold tabular-nums">
                    {formatMoney(calc.pianoTotal)} {cur}
                  </span>
                </div>
              )}
              {calc.heavyItemsTotal > 0 && (
                <div className="flex justify-between gap-2 text-slate-700">
                  <span>
                    {tr(lang, 'Тяжести и сборка', 'Greutăți și asamblare')} (
                    {state.heavyLoadersCount} {personUnit})
                  </span>
                  <span className="font-mono font-semibold tabular-nums">
                    {formatMoney(calc.heavyItemsTotal)} {cur}
                  </span>
                </div>
              )}
              {calc.multiplierActive && calc.baseWorksTotal > 0 && (
                <div className="flex justify-between gap-2 font-semibold text-amber-700">
                  <span>
                    {tr(
                      lang,
                      'Тариф (Ночь / Выходной) на базу',
                      'Tarif (Noapte / Weekend) la bază'
                    )}
                  </span>
                  <span className="font-mono tabular-nums">
                    ×{calc.multiplierValue} (
                    {formatMoney(calc.multipliedBaseWorksTotal)} {cur})
                  </span>
                </div>
              )}
              {calc.roofingAccessTotal > 0 && (
                <div className="flex justify-between gap-2 text-slate-700">
                  <span>
                    {tr(lang, 'Подъём на крышу', 'Ridicare pe acoperiș')} (
                    {state.roofingLoadersCount} {personUnit})
                  </span>
                  <span className="font-mono font-semibold tabular-nums">
                    +{formatMoney(calc.roofingAccessTotal)} {cur}
                  </span>
                </div>
              )}
              {calc.suburbTotal > 0 && (
                <div className="flex justify-between gap-2 text-slate-700">
                  <span>
                    {tr(lang, 'Пригород Кишинёва', 'Suburbia Chișinău')} (
                    {calc.suburbLoadersCount} {personUnit})
                  </span>
                  <span className="font-mono font-semibold tabular-nums">
                    +{formatMoney(calc.suburbTotal)} {cur}
                  </span>
                </div>
              )}
            </div>

            {/* Date selector */}
            <label className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5">
              <span className="inline-flex items-center gap-2 text-xs font-semibold text-slate-600">
                <Calendar className="h-4 w-4 text-slate-500" />
                {tr(lang, 'Дата заказа', 'Data comenzii')}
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
                  <span className="truncate">
                    {tr(lang, 'Смета для клиента', 'Deviz pentru client')}
                  </span>
                </button>
                <MessengerShareButtons
                  lang={lang}
                  estimateText={estimateText}
                  disabled={calc.grandTotal <= 0}
                  variant="compact"
                  buttonSizeClass="h-12 w-11"
                  onNotify={onNotify}
                />
              </div>

              <button
                type="button"
                onClick={onSaveToIncome}
                disabled={calc.myShareTotal <= 0 || isSavingIncome}
                className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-emerald-700 px-4 py-3 text-sm font-semibold text-white transition-transform duration-100 active:scale-[0.98] hover:bg-emerald-800 disabled:opacity-55 whitespace-nowrap"
              >
                <Check className="h-4 w-4" />
                <span>
                  {justSavedIncome
                    ? tr(lang, 'Сохранено в доход ✓', 'Salvat în venit ✓')
                    : tr(lang, '+ В мой доход', '+ În venitul meu')}
                </span>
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
                  {tr(lang, 'Итого:', 'Total:')}
                </span>
                <span className="font-mono text-lg font-extrabold text-slate-900 tabular-nums truncate">
                  {formatMoney(calc.grandTotal)} {cur}
                </span>
              </div>
              <div className="text-xs text-slate-600">
                {state.hourlyEnabled && state.hourlyIndividualEnabled
                  ? tr(
                      lang,
                      `Моя доля (№${state.hourlyMyMemberIndex + 1}):`,
                      `Partea mea (№${state.hourlyMyMemberIndex + 1}):`
                    )
                  : tr(lang, 'На 1 грузчика:', 'Per hamal:')}{' '}
                <strong className="font-mono text-emerald-700 tabular-nums">
                  {formatMoney(calc.myShareTotal)} {cur}
                </strong>
              </div>
              {calc.tipsPerLoader > 0 && (
                <div className="text-[11px] leading-tight text-slate-500">
                  {tr(lang, 'с чаевыми', 'cu bacșiș')} +
                  {formatMoney(calc.tipsPerLoader)} {cur}/{personUnit}
                </div>
              )}
            </div>

            <label className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 shrink-0">
              <Calendar className="h-3.5 w-3.5 text-slate-500" />
              <input
                type="date"
                value={state.selectedDate}
                onChange={(e) => update({ selectedDate: e.target.value })}
                aria-label={tr(lang, 'Дата заказа', 'Data comenzii')}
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
                <span className="min-[410px]:hidden">
                  {tr(lang, 'Смета', 'Deviz')}
                </span>
                <span className="hidden min-[410px]:inline truncate">
                  {tr(lang, 'Смета для клиента', 'Deviz pentru client')}
                </span>
              </button>
              <MessengerShareButtons
                lang={lang}
                estimateText={estimateText}
                disabled={calc.grandTotal <= 0}
                variant="compact"
                buttonSizeClass="h-11 w-10 min-[390px]:w-11"
                onNotify={onNotify}
              />
            </div>

            <button
              type="button"
              onClick={onSaveToIncome}
              disabled={calc.myShareTotal <= 0 || isSavingIncome}
              className="inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl bg-emerald-700 px-3 py-2 text-xs font-semibold text-white active:scale-[0.98] disabled:opacity-55 whitespace-nowrap"
            >
              <Check className="h-4 w-4 shrink-0" />
              <span className="truncate">
                {justSavedIncome
                  ? tr(lang, 'Сохранено в доход ✓', 'Salvat în venit ✓')
                  : tr(lang, '+ В мой доход', '+ În venitul meu')}
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

interface EmbeddedTipsSectionProps {
  lang: AppLanguage;
  tips: number;
  loadersCount: number;
  onTipsChange: (val: number) => void;
  noTopBorder?: boolean;
}

const EmbeddedTipsSection: React.FC<EmbeddedTipsSectionProps> = ({
  lang,
  tips,
  loadersCount,
  onTipsChange,
  noTopBorder = false,
}) => {
  const cur = getCurrency(lang);
  const safeLoaders = Math.max(1, loadersCount);
  const perLoader = Math.round(Math.max(0, tips) / safeLoaders);

  return (
    <div
      className={`${
        noTopBorder ? '' : 'border-t border-slate-100 pt-3'
      } space-y-2`}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-bold text-slate-700">
          {tr(
            lang,
            'Чаевые сверху (не попадают в смету клиента)',
            'Bacșiș separat (nu intră în devizul clientului)'
          )}
        </span>
        {tips > 0 && (
          <span className="font-mono text-xs font-bold text-emerald-700 tabular-nums shrink-0">
            +{formatMoney(perLoader)} {cur}/{tr(lang, 'чел', 'pers')}
          </span>
        )}
      </div>

      <div className="relative flex items-center sm:max-w-xs">
        <NumericInput
          value={tips}
          onChange={onTipsChange}
          min={0}
          emptyWhenZero
          placeholder={tr(lang, 'Чаевые, лей', 'Bacșiș, lei')}
          ariaLabel={tr(
            lang,
            'Сумма чаевых в леях',
            'Suma bacșișului în lei'
          )}
          className="h-11 w-full rounded-xl border border-slate-200 bg-slate-50 pl-3 pr-10 font-mono text-sm font-bold text-slate-900 tabular-nums placeholder:font-sans placeholder:text-xs placeholder:font-medium placeholder:text-slate-400 focus:border-slate-900 focus:bg-white focus:outline-none"
        />
        <span className="pointer-events-none absolute right-3 text-xs font-semibold text-slate-400">
          {cur}
        </span>
      </div>
    </div>
  );
};

interface MaterialRowProps {
  lang: AppLanguage;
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
  lang,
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
  const cur = getCurrency(lang);
  const pcsUnit = tr(lang, 'шт', 'buc');
  const floorUnit = tr(lang, 'эт.', 'et.');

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
          {formatMoney(total)} {cur}
        </span>
      </div>

      <div className="grid grid-cols-2 gap-2.5">
        <PricePerUnitInput lang={lang} value={price} onChange={onPriceChange} />
        <StepperInput
          value={qty}
          onChange={onQtyChange}
          min={0}
          max={9999}
          suffix={pcsUnit}
          compact
        />
      </div>

      {total > 0 && (
        <div className="text-xs text-slate-500">
          {qty} {pcsUnit}. × {floor} {floorUnit} × {formatMoney(price)} {cur} ={' '}
          <strong className="text-slate-900">
            {formatMoney(total)} {cur}
          </strong>
        </div>
      )}
    </div>
  );
};

interface PricePerUnitInputProps {
  lang: AppLanguage;
  value: number;
  onChange: (val: number) => void;
}

const PricePerUnitInput: React.FC<PricePerUnitInputProps> = ({
  lang,
  value,
  onChange,
}) => {
  const cur = getCurrency(lang);
  return (
    <div className="relative flex items-center">
      <NumericInput
        value={value}
        onChange={onChange}
        min={0}
        emptyWhenZero
        placeholder={tr(lang, 'Цена за 1 этаж', 'Preț per 1 etaj')}
        ariaLabel={tr(
          lang,
          'Цена за 1 шт. за этаж в леях',
          'Preț per 1 buc. per etaj în lei'
        )}
        className="h-[52px] w-full rounded-xl border border-slate-200 bg-slate-50 pl-3 pr-14 font-mono text-base font-bold text-slate-900 tabular-nums placeholder:font-sans placeholder:text-xs placeholder:font-medium placeholder:text-slate-400 focus:border-slate-900 focus:bg-white focus:outline-none"
      />
      <span className="pointer-events-none absolute right-3 text-[11px] font-semibold text-slate-500">
        {cur}/{tr(lang, 'эт', 'et')}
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
