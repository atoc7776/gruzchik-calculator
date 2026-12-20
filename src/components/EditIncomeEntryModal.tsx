import React, { useEffect, useMemo, useState } from 'react';
import { Plus, Trash2, X } from 'lucide-react';
import {
  AppLanguage,
  CalculatorState,
  IncomeEntry,
  TariffSettings,
} from '../types/calculator';
import {
  buildCalculatorStateFromDetails,
  buildIncomeEntryFromCalculator,
  calculateOrder,
  formatMoney,
} from '../utils/calculations';
import { getCurrency, tr } from '../utils/i18n';
import { AddressAutocompleteInput } from './AddressAutocompleteInput';
import { NumericInput } from './NumericInput';
import { SourceInputWithTags } from './SourceInputWithTags';
import { StepperInput } from './StepperInput';
import { ToggleSwitch } from './ToggleSwitch';
import { YandexMapsButton } from './YandexMapsButton';

interface EditIncomeEntryModalProps {
  lang: AppLanguage;
  entry: IncomeEntry | null;
  tariffs: TariffSettings;
  addressSuggestions: string[];
  onDeleteAddressSuggestion: (address: string) => void;
  onCommitAddress?: (address: string) => void;
  sourceTags: string[];
  onClose: () => void;
  onSave: (updated: IncomeEntry) => void;
}

export const EditIncomeEntryModal: React.FC<EditIncomeEntryModalProps> = ({
  lang,
  entry,
  tariffs,
  addressSuggestions,
  onDeleteAddressSuggestion,
  onCommitAddress,
  sourceTags,
  onClose,
  onSave,
}) => {
  const cur = getCurrency(lang);
  const personUnit = tr(lang, 'чел.', 'pers.');
  const hourUnit = tr(lang, 'ч', 'h');
  const minUnit = tr(lang, 'мин', 'min');
  const floorUnit = tr(lang, 'эт.', 'et.');
  const rollUnit = tr(lang, 'рул.', 'rol.');
  const pcsUnit = tr(lang, 'шт', 'buc');
  const [editState, setEditState] = useState<CalculatorState | null>(null);

  // Fallback state for manual/legacy entries without structured details
  const [manualDate, setManualDate] = useState('');
  const [manualSummary, setManualSummary] = useState('');
  const [manualAmount, setManualAmount] = useState(0);
  const [manualOrderTotal, setManualOrderTotal] = useState(0);
  const [manualLoaders, setManualLoaders] = useState(2);
  const [manualTipsTotal, setManualTipsTotal] = useState(0);
  const [manualAddress, setManualAddress] = useState('');
  const [manualSource, setManualSource] = useState('');
  const [manualOrderComment, setManualOrderComment] = useState('');
  const [manualDoubleRate, setManualDoubleRate] = useState(false);
  const [manualSuburb, setManualSuburb] = useState(false);
  const [manualRoofAccess, setManualRoofAccess] = useState(false);

  useEffect(() => {
    if (!entry) {
      setEditState(null);
      return;
    }

    if (entry.details) {
      const rebuilt = buildCalculatorStateFromDetails(
        entry.details,
        entry.tipsTotal ?? 0,
        '',
        entry.orderComment ?? '',
        tariffs,
        entry.address ?? '',
        entry.source ?? ''
      );
      rebuilt.selectedDate = entry.date;
      setEditState(rebuilt);
    } else {
      setEditState(null);
      setManualDate(entry.date);
      setManualSummary(entry.summary);
      setManualAmount(entry.amount);
      setManualOrderTotal(entry.orderTotal ?? 0);
      setManualLoaders(Math.max(1, entry.loadersCount ?? 2));
      setManualTipsTotal(entry.tipsTotal ?? 0);
      setManualAddress(entry.address ?? '');
      setManualSource(entry.source ?? '');
      setManualOrderComment(entry.orderComment ?? '');
      setManualDoubleRate(Boolean(entry.doubleRateEnabled));
      setManualSuburb(Boolean(entry.suburbEnabled));
      setManualRoofAccess(Boolean(entry.roofAccessEnabled));
    }
  }, [entry, tariffs]);

  const recalc = useMemo(() => {
    if (!editState) return null;
    return calculateOrder(editState, tariffs);
  }, [editState, tariffs]);

  if (!entry) return null;

  const updateCalc = (patch: Partial<CalculatorState>) => {
    setEditState((prev) => (prev ? { ...prev, ...patch } : prev));
  };

  const handleSaveStructured = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editState || !recalc) return;
    const rebuilt = buildIncomeEntryFromCalculator(editState, recalc, lang);
    onSave({
      ...rebuilt,
      id: entry.id,
      createdAt: entry.createdAt,
    });
    onClose();
  };

  const handleSaveManual = (e: React.FormEvent) => {
    e.preventDefault();
    if (manualAmount <= 0) return;

    const trimmedAddress = manualAddress.trim();
    const trimmedSource = manualSource.trim();
    const trimmedOrderComment = manualOrderComment.trim();
    const safeLoaders = Math.max(1, manualLoaders);
    const tipsPerLoader = Math.round(Math.max(0, manualTipsTotal) / safeLoaders);

    onSave({
      id: entry.id,
      createdAt: entry.createdAt,
      date: manualDate,
      amount: Math.round(manualAmount),
      ...(manualOrderTotal > 0
        ? { orderTotal: Math.round(manualOrderTotal) }
        : {}),
      summary:
        manualSummary.trim() || tr(lang, 'Запись вручную', 'Adăugat manual'),
      ...(manualTipsTotal > 0 ? { tipsTotal: Math.round(manualTipsTotal) } : {}),
      ...(tipsPerLoader > 0 ? { tipsPerLoader } : {}),
      ...(trimmedAddress ? { address: trimmedAddress } : {}),
      ...(trimmedSource ? { source: trimmedSource } : {}),
      ...(trimmedOrderComment ? { orderComment: trimmedOrderComment } : {}),
      loadersCount: safeLoaders,
      doubleRateEnabled: manualDoubleRate,
      suburbEnabled: manualSuburb,
      roofAccessEnabled: manualRoofAccess,
    });
    onClose();
  };

  const inputClass =
    'h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none';
  const numInputClass =
    'h-11 w-full rounded-xl border border-slate-300 bg-white pl-3 pr-10 font-mono text-sm font-bold text-slate-900 tabular-nums placeholder:text-slate-400 focus:border-slate-900 focus:outline-none';

  // Render Structured Calculator-Based Edit Form
  if (editState && recalc && entry.details) {
    const workType = entry.details.workType;
    const loadersValue =
      workType === 'hourly'
        ? editState.hourlyLoadersCount
        : workType === 'materials'
          ? editState.materialsLoadersCount
          : workType === 'roofing'
            ? editState.roofingLoadersCount
            : editState.heavyLoadersCount;

    const setLoaders = (val: number) => {
      if (workType === 'hourly') {
        setEditState((prev) => {
          if (!prev) return prev;
          const nextDurations = Array.from({ length: Math.max(1, val) }, (_, i) => {
            const slot = prev.hourlyMemberDurations?.[i];
            return slot
              ? { hours: slot.hours, minutes: slot.minutes }
              : { hours: prev.hours, minutes: prev.minutes };
          });
          return {
            ...prev,
            hourlyLoadersCount: val,
            hourlyMemberDurations: nextDurations,
            hourlyMyMemberIndex: Math.min(
              Math.max(0, val - 1),
              Math.max(0, prev.hourlyMyMemberIndex)
            ),
          };
        });
      } else if (workType === 'materials') {
        updateCalc({ materialsLoadersCount: val });
      } else if (workType === 'roofing') {
        updateCalc({ roofingLoadersCount: val });
      } else {
        updateCalc({ heavyLoadersCount: val });
      }
    };

    const tipsValue =
      workType === 'hourly'
        ? editState.hourlyTips
        : workType === 'materials'
          ? editState.materialsTips
          : workType === 'roofing'
            ? editState.roofingTips
            : editState.heavyTips;

    const setTipsValue = (val: number) => {
      if (workType === 'hourly') updateCalc({ hourlyTips: val });
      else if (workType === 'materials') updateCalc({ materialsTips: val });
      else if (workType === 'roofing') updateCalc({ roofingTips: val });
      else updateCalc({ heavyTips: val });
    };

    return (
      <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 p-0 sm:p-4 backdrop-blur-xs">
        <div className="flex max-h-[92vh] w-full max-w-lg flex-col rounded-t-3xl sm:rounded-2xl border border-slate-200 bg-white shadow-2xl">
          <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
            <div>
              <h2 className="text-lg font-bold text-slate-900">
                {tr(lang, 'Редактировать заказ', 'Editează comanda')}
              </h2>
              <p className="text-xs text-slate-500">
                {tr(
                  lang,
                  'Суммы пересчитываются автоматически',
                  'Sumele se recalculează automat'
                )}
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label={tr(
                lang,
                'Закрыть редактирование',
                'Închide editarea'
              )}
              className="flex h-11 w-11 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 hover:text-slate-900"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <form
            onSubmit={handleSaveStructured}
            className="flex-1 overflow-y-auto px-5 py-4 space-y-4"
          >
            {/* Date & Loaders */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="flex flex-col gap-1">
                <span className="text-xs font-semibold text-slate-600">
                  {tr(lang, 'Дата заказа', 'Data comenzii')}
                </span>
                <input
                  type="date"
                  value={editState.selectedDate}
                  onChange={(e) => updateCalc({ selectedDate: e.target.value })}
                  className={inputClass}
                />
              </label>

              <StepperInput
                label={tr(lang, 'Количество грузчиков', 'Hamali')}
                value={loadersValue}
                onChange={setLoaders}
                min={1}
                max={20}
                suffix={personUnit}
                compact
              />
            </div>

            {/* Work-type specific fields */}
            {workType === 'hourly' && (
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-3">
                <div className="text-xs font-bold uppercase tracking-wide text-slate-600">
                  {tr(lang, 'Почасовая работа', 'Lucru pe oră')}
                </div>

                {!editState.hourlyIndividualEnabled && (
                  <div className="grid grid-cols-2 gap-3">
                    <StepperInput
                      label={tr(lang, 'Часы', 'Ore')}
                      value={editState.hours}
                      onChange={(hours) => updateCalc({ hours })}
                      min={0}
                      max={24}
                      suffix={hourUnit}
                      compact
                    />
                    <StepperInput
                      label={tr(lang, 'Минуты', 'Minute')}
                      value={editState.minutes}
                      onChange={(minutes) => updateCalc({ minutes })}
                      min={0}
                      max={59}
                      suffix={minUnit}
                      compact
                    />
                  </div>
                )}

                {editState.hourlyLoadersCount >= 2 && (
                  <div className="space-y-2 border-t border-slate-200/70 pt-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-slate-700">
                        {tr(
                          lang,
                          'Разное время в бригаде',
                          'Timp diferit în echipă'
                        )}
                      </span>
                      <ToggleSwitch
                        checked={editState.hourlyIndividualEnabled}
                        onChange={(hourlyIndividualEnabled) =>
                          setEditState((prev) =>
                            prev
                              ? {
                                  ...prev,
                                  hourlyIndividualEnabled,
                                  hourlyMemberDurations: Array.from(
                                    { length: prev.hourlyLoadersCount },
                                    (_, i) =>
                                      prev.hourlyMemberDurations?.[i] ?? {
                                        hours: prev.hours,
                                        minutes: prev.minutes,
                                      }
                                  ),
                                }
                              : prev
                          )
                        }
                        ariaLabel={tr(
                          lang,
                          'Разное время в бригаде',
                          'Timp diferit în echipă'
                        )}
                      />
                    </div>

                    {editState.hourlyIndividualEnabled && (
                      <div className="space-y-2">
                        {Array.from(
                          { length: editState.hourlyLoadersCount },
                          (_, idx) => {
                            const slot = editState.hourlyMemberDurations?.[idx] ?? {
                              hours: editState.hours,
                              minutes: editState.minutes,
                            };
                            const isMe = editState.hourlyMyMemberIndex === idx;
                            return (
                              <div
                                key={idx}
                                className="rounded-lg border border-slate-200 bg-white p-2 space-y-2 min-w-0 overflow-hidden"
                              >
                                <div className="flex flex-wrap items-center justify-between gap-2 min-w-0">
                                  <div className="flex flex-wrap items-center gap-2 min-w-0">
                                    <span className="text-xs font-bold text-slate-800">
                                      {tr(lang, 'Грузчик', 'Hamal')} №{idx + 1}
                                    </span>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        updateCalc({ hourlyMyMemberIndex: idx })
                                      }
                                      className={`rounded px-2 py-0.5 text-[11px] font-bold ${
                                        isMe
                                          ? 'bg-slate-900 text-[#FACC15]'
                                          : 'border border-slate-200 text-slate-600'
                                      }`}
                                    >
                                      {isMe
                                        ? tr(lang, '✓ Это я', '✓ Eu')
                                        : tr(lang, 'Это я', 'Eu')}
                                    </button>
                                  </div>
                                  <span className="font-mono text-xs font-bold text-slate-900 shrink-0">
                                    {formatMoney(
                                      recalc.hourlyMemberTotals[idx] ?? 0
                                    )}{' '}
                                    {cur}
                                  </span>
                                </div>
                                <div className="grid grid-cols-1 min-[380px]:grid-cols-2 gap-2 min-w-0">
                                  <StepperInput
                                    label={tr(lang, 'Часы', 'Ore')}
                                    value={slot.hours}
                                    onChange={(h) => {
                                      const next = Array.from(
                                        { length: editState.hourlyLoadersCount },
                                        (__, i) =>
                                          i === idx
                                            ? { hours: h, minutes: slot.minutes }
                                            : editState.hourlyMemberDurations?.[i] ?? {
                                                hours: editState.hours,
                                                minutes: editState.minutes,
                                              }
                                      );
                                      updateCalc({ hourlyMemberDurations: next });
                                    }}
                                    min={0}
                                    max={24}
                                    suffix={hourUnit}
                                    compact
                                  />
                                  <StepperInput
                                    label={tr(lang, 'Минуты', 'Minute')}
                                    value={slot.minutes}
                                    onChange={(m) => {
                                      const next = Array.from(
                                        { length: editState.hourlyLoadersCount },
                                        (__, i) =>
                                          i === idx
                                            ? { hours: slot.hours, minutes: m }
                                            : editState.hourlyMemberDurations?.[i] ?? {
                                                hours: editState.hours,
                                                minutes: editState.minutes,
                                              }
                                      );
                                      updateCalc({ hourlyMemberDurations: next });
                                    }}
                                    min={0}
                                    max={59}
                                    suffix={minUnit}
                                    compact
                                  />
                                </div>
                              </div>
                            );
                          }
                        )}
                      </div>
                    )}
                  </div>
                )}

                <div className="flex items-center justify-between gap-2 border-t border-slate-200/70 pt-2.5">
                  <span className="text-xs font-semibold text-slate-700">
                    {tr(
                      lang,
                      'Пешком выше 5-го этажа',
                      'Pe jos peste etajul 5'
                    )}
                  </span>
                  <ToggleSwitch
                    checked={editState.walkUpEnabled}
                    onChange={(walkUpEnabled) =>
                      updateCalc({ walkUpEnabled, walkUpSynced: true })
                    }
                    ariaLabel={tr(
                      lang,
                      'Пешком выше 5-го этажа',
                      'Pe jos peste etajul 5'
                    )}
                  />
                </div>

                {editState.walkUpEnabled && (
                  <StepperInput
                    label={tr(lang, 'Этаж без лифта', 'Etaj fără lift')}
                    value={editState.walkUpFloor}
                    onChange={(walkUpFloor) => updateCalc({ walkUpFloor })}
                    min={1}
                    max={30}
                    suffix={floorUnit}
                    compact
                  />
                )}

                <div className="flex items-center justify-between gap-2 border-t border-slate-200/70 pt-2.5">
                  <span className="text-xs font-semibold text-slate-700">
                    {tr(
                      lang,
                      'Тяжёлый / габаритный предмет (разово)',
                      'Obiect greu / voluminos (adaos unic)'
                    )}
                  </span>
                  <ToggleSwitch
                    checked={editState.hourlyHeavyEnabled}
                    onChange={(hourlyHeavyEnabled) =>
                      updateCalc({ hourlyHeavyEnabled })
                    }
                    ariaLabel={tr(
                      lang,
                      'Тяжёлый / габаритный предмет',
                      'Obiect greu / voluminos'
                    )}
                  />
                </div>

                {editState.hourlyHeavyEnabled && (
                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                    <div className="sm:col-span-5 relative flex items-center">
                      <NumericInput
                        value={editState.hourlyHeavySurcharge}
                        onChange={(hourlyHeavySurcharge) =>
                          updateCalc({ hourlyHeavySurcharge })
                        }
                        min={0}
                        emptyWhenZero
                        placeholder={tr(lang, 'Сумма', 'Sumă')}
                        className={numInputClass}
                      />
                      <span className="pointer-events-none absolute right-3 text-xs font-semibold text-slate-400">
                        {cur}
                      </span>
                    </div>
                    <input
                      type="text"
                      maxLength={200}
                      value={editState.hourlyHeavyComment}
                      onChange={(e) =>
                        updateCalc({ hourlyHeavyComment: e.target.value })
                      }
                      placeholder={tr(
                        lang,
                        'Предмет (беговая дорожка...)',
                        'Obiect (bandă de alergat...)'
                      )}
                      className={`sm:col-span-7 ${inputClass}`}
                    />
                  </div>
                )}
              </div>
            )}

            {workType === 'materials' && (
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-3">
                <div className="text-xs font-bold uppercase tracking-wide text-slate-600">
                  {tr(
                    lang,
                    'Стройматериалы и мусор',
                    'Materiale de construcție și moloz'
                  )}
                </div>
                <StepperInput
                  label={tr(
                    lang,
                    'Этаж подъёма / спуска',
                    'Etaj urcare / coborâre'
                  )}
                  value={editState.materialsFloor}
                  onChange={(materialsFloor) => updateCalc({ materialsFloor })}
                  min={1}
                  max={30}
                  suffix={floorUnit}
                  compact
                />
                <div className="grid grid-cols-2 gap-2">
                  <label className="block space-y-1">
                    <span className="text-[11px] font-semibold text-slate-600">
                      {tr(
                        lang,
                        'До 30 кг: цена/эт',
                        `Până la 30 kg: ${cur}/et`
                      )}
                    </span>
                    <NumericInput
                      value={editState.bags30.price}
                      onChange={(price) =>
                        updateCalc({
                          bags30: { ...editState.bags30, price },
                        })
                      }
                      min={0}
                      emptyWhenZero
                      placeholder="0"
                      className={inputClass}
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-[11px] font-semibold text-slate-600">
                      {tr(lang, 'До 30 кг: шт', `Până la 30 kg: ${pcsUnit}`)}
                    </span>
                    <NumericInput
                      value={editState.bags30.qty}
                      onChange={(qty) =>
                        updateCalc({ bags30: { ...editState.bags30, qty } })
                      }
                      min={0}
                      emptyWhenZero
                      placeholder="0"
                      className={inputClass}
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-[11px] font-semibold text-slate-600">
                      {tr(
                        lang,
                        'От 40 кг: цена/эт',
                        `De la 40 kg: ${cur}/et`
                      )}
                    </span>
                    <NumericInput
                      value={editState.bags40.price}
                      onChange={(price) =>
                        updateCalc({
                          bags40: { ...editState.bags40, price },
                        })
                      }
                      min={0}
                      emptyWhenZero
                      placeholder="0"
                      className={inputClass}
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-[11px] font-semibold text-slate-600">
                      {tr(lang, 'От 40 кг: шт', `De la 40 kg: ${pcsUnit}`)}
                    </span>
                    <NumericInput
                      value={editState.bags40.qty}
                      onChange={(qty) =>
                        updateCalc({ bags40: { ...editState.bags40, qty } })
                      }
                      min={0}
                      emptyWhenZero
                      placeholder="0"
                      className={inputClass}
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-[11px] font-semibold text-slate-600">
                      {tr(
                        lang,
                        'Гипсокартон: цена/эт',
                        `Gips-carton: ${cur}/et`
                      )}
                    </span>
                    <NumericInput
                      value={editState.drywall.price}
                      onChange={(price) =>
                        updateCalc({
                          drywall: { ...editState.drywall, price },
                        })
                      }
                      min={0}
                      emptyWhenZero
                      placeholder="0"
                      className={inputClass}
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-[11px] font-semibold text-slate-600">
                      {tr(lang, 'Гипсокартон: шт', `Gips-carton: ${pcsUnit}`)}
                    </span>
                    <NumericInput
                      value={editState.drywall.qty}
                      onChange={(qty) =>
                        updateCalc({
                          drywall: { ...editState.drywall, qty },
                        })
                      }
                      min={0}
                      emptyWhenZero
                      placeholder="0"
                      className={inputClass}
                    />
                  </label>
                </div>
              </div>
            )}

            {workType === 'roofing' && (
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-3">
                <div className="text-xs font-bold uppercase tracking-wide text-slate-600">
                  {tr(lang, 'Рубероид', 'Ruberoid')}
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <StepperInput
                    label={tr(lang, 'Рулонов', 'Rulouri')}
                    value={editState.rollsCount}
                    onChange={(rollsCount) => updateCalc({ rollsCount })}
                    min={0}
                    max={500}
                    suffix={rollUnit}
                    compact
                  />
                  <StepperInput
                    label={tr(lang, 'Этаж', 'Etaj')}
                    value={editState.roofingFloor}
                    onChange={(roofingFloor) => updateCalc({ roofingFloor })}
                    min={1}
                    max={30}
                    suffix={floorUnit}
                    compact
                  />
                </div>
                <div className="flex items-center justify-between gap-2 border-t border-slate-200/70 pt-2.5">
                  <span className="text-xs font-semibold text-slate-700">
                    {tr(
                      lang,
                      `Подъём на крышу (+${formatMoney(editState.roofAccessFeePerLoader)} ${cur}/${tr(lang, 'чел', 'pers')})`,
                      `Ridicare pe acoperiș (+${formatMoney(editState.roofAccessFeePerLoader)} ${cur}/${personUnit})`
                    )}
                  </span>
                  <ToggleSwitch
                    checked={editState.roofAccessEnabled}
                    onChange={(roofAccessEnabled) =>
                      updateCalc({ roofAccessEnabled })
                    }
                    ariaLabel={tr(
                      lang,
                      'Подъём на крышу',
                      'Ridicare pe acoperiș'
                    )}
                  />
                </div>
              </div>
            )}

            {workType === 'piano' && (
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-wide text-slate-600">
                    {tr(lang, 'Пианино и тяжести', 'Pianină și greutăți')}
                  </span>
                  <ToggleSwitch
                    checked={editState.pianoEnabled}
                    onChange={(pianoEnabled) => updateCalc({ pianoEnabled })}
                    ariaLabel={tr(lang, 'Режим пианино', 'Regim pianină')}
                  />
                </div>

                {editState.pianoEnabled && (
                  <div className="grid grid-cols-2 gap-3">
                    <StepperInput
                      label={tr(lang, 'Норматив (мест)', 'Normă (locuri)')}
                      value={editState.pianoNorm}
                      onChange={(pianoNorm) => updateCalc({ pianoNorm })}
                      min={1}
                      max={10}
                      compact
                    />
                    <StepperInput
                      label={tr(lang, 'Сумма этажей', 'Total etaje')}
                      value={editState.pianoTotalFloors}
                      onChange={(pianoTotalFloors) =>
                        updateCalc({ pianoTotalFloors })
                      }
                      min={0}
                      max={60}
                      suffix={floorUnit}
                      compact
                    />
                  </div>
                )}

                <div className="space-y-2 border-t border-slate-200/70 pt-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-600">
                      {tr(lang, 'Договорные позиции', 'Poziții negociate')}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        updateCalc({
                          heavyItems: [
                            ...editState.heavyItems,
                            {
                              id: `${Date.now()}`,
                              title: '',
                              price: 0,
                            },
                          ],
                        })
                      }
                      className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-2.5 py-1 text-[11px] font-semibold text-white"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      <span>{tr(lang, 'Позиция', 'Poziție')}</span>
                    </button>
                  </div>
                  {editState.heavyItems.map((hi) => (
                    <div key={hi.id} className="flex items-center gap-2">
                      <input
                        type="text"
                        value={hi.title}
                        onChange={(e) =>
                          updateCalc({
                            heavyItems: editState.heavyItems.map((x) =>
                              x.id === hi.id
                                ? { ...x, title: e.target.value }
                                : x
                            ),
                          })
                        }
                        placeholder={tr(lang, 'Название', 'Denumire')}
                        className="h-10 flex-1 rounded-xl border border-slate-300 bg-white px-2.5 text-xs"
                      />
                      <NumericInput
                        value={hi.price}
                        onChange={(price) =>
                          updateCalc({
                            heavyItems: editState.heavyItems.map((x) =>
                              x.id === hi.id ? { ...x, price } : x
                            ),
                          })
                        }
                        min={0}
                        emptyWhenZero
                        placeholder={tr(lang, 'Лей', 'Lei')}
                        className="h-10 w-24 rounded-xl border border-slate-300 bg-white px-2.5 font-mono text-xs font-bold"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          updateCalc({
                            heavyItems: editState.heavyItems.filter(
                              (x) => x.id !== hi.id
                            ),
                          })
                        }
                        aria-label={tr(
                          lang,
                          'Удалить позицию',
                          'Șterge poziția'
                        )}
                        className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 text-slate-500 hover:text-red-700"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Surcharges */}
            <div className="rounded-xl border border-slate-200 p-3.5 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-semibold text-slate-800">
                  {tr(
                    lang,
                    `Тариф ×${tariffs.nightWeekendMultiplier} (ночь / выходной)`,
                    `Tarif ×${tariffs.nightWeekendMultiplier} (noapte / weekend)`
                  )}
                </span>
                <ToggleSwitch
                  checked={editState.doubleRateEnabled}
                  onChange={(doubleRateEnabled) =>
                    updateCalc({ doubleRateEnabled })
                  }
                  ariaLabel={tr(lang, 'Тариф ×2', 'Tarif ×2')}
                />
              </div>
              <div className="flex items-center justify-between gap-2 border-t border-slate-100 pt-2.5">
                <span className="text-sm font-semibold text-slate-800">
                  {tr(
                    lang,
                    `Пригород Кишинёва (+${formatMoney(tariffs.suburbPerLoaderRate)} ${cur}/чел)`,
                    `Suburbia Chișinău (+${formatMoney(tariffs.suburbPerLoaderRate)} ${cur}/${personUnit})`
                  )}
                </span>
                <ToggleSwitch
                  checked={editState.suburbEnabled}
                  onChange={(suburbEnabled) => updateCalc({ suburbEnabled })}
                  ariaLabel={tr(
                    lang,
                    'Пригород Кишинёва',
                    'Suburbia Chișinău'
                  )}
                />
              </div>
            </div>

            {/* Tips & Address / Source */}
            <label className="block space-y-1">
              <span className="text-xs font-semibold text-slate-600">
                {tr(lang, `Чаевые сверху (${cur})`, `Bacșiș (${cur})`)}
              </span>
              <div className="relative flex items-center">
                <NumericInput
                  value={tipsValue}
                  onChange={setTipsValue}
                  min={0}
                  emptyWhenZero
                  placeholder="0"
                  className={numInputClass}
                />
                <span className="pointer-events-none absolute right-3 text-xs font-semibold text-slate-400">
                  {cur}
                </span>
              </div>
            </label>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="block space-y-1">
                <div className="flex flex-wrap items-center justify-between gap-1.5 min-h-[26px]">
                  <span className="text-xs font-semibold text-slate-600">
                    {tr(lang, 'Адрес', 'Adresă')}
                  </span>
                  <YandexMapsButton address={editState.address} lang={lang} />
                </div>
                <AddressAutocompleteInput
                  lang={lang}
                  value={editState.address}
                  onChange={(address) => updateCalc({ address })}
                  suggestions={addressSuggestions}
                  onDeleteSuggestion={onDeleteAddressSuggestion}
                  onCommitAddress={onCommitAddress}
                  placeholder={tr(lang, 'Напр.: Дачия 50', 'Ex.: Dacia 50')}
                  inputClassName={inputClass}
                />
              </div>

              <div className="block space-y-1">
                <span className="text-xs font-semibold text-slate-600">
                  {tr(lang, 'От кого / источник', 'De la cine / sursă')}
                </span>
                <SourceInputWithTags
                  lang={lang}
                  value={editState.source}
                  onChange={(source) => updateCalc({ source })}
                  sourceTags={sourceTags}
                  placeholder={tr(
                    lang,
                    'Напр.: имя, диспетчер',
                    'Ex.: nume, dispecer'
                  )}
                  inputClassName={inputClass}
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
                value={editState.orderComment}
                onChange={(e) => updateCalc({ orderComment: e.target.value })}
                placeholder={tr(
                  lang,
                  'Этаж, код двери, детали заказа...',
                  'Etaj, cod ușă, detalii comandă...'
                )}
                className={inputClass}
              />
            </label>

            {/* Recalculated Preview */}
            <div className="rounded-xl bg-slate-900 text-white p-3.5 flex items-center justify-between gap-3">
              <div>
                <div className="text-[11px] text-slate-400">
                  {tr(lang, 'Заказ:', 'Comandă:')} {formatMoney(recalc.grandTotal)}{' '}
                  {cur}
                </div>
                <div className="text-xs font-semibold text-slate-200">
                  {tr(
                    lang,
                    'Мой заработок (1 чел.):',
                    'Venitul meu (1 pers.):'
                  )}
                </div>
              </div>
              <div className="font-mono text-xl font-extrabold text-[#FACC15] tabular-nums">
                {formatMoney(recalc.myShareTotal)} {cur}
              </div>
            </div>

            <div className="flex items-center gap-3 pb-safe">
              <button
                type="button"
                onClick={onClose}
                className="min-h-[48px] rounded-xl border border-slate-300 bg-white px-5 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                {tr(lang, 'Отмена', 'Anulează')}
              </button>
              <button
                type="submit"
                disabled={recalc.myShareTotal <= 0}
                className="min-h-[48px] flex-1 rounded-xl bg-emerald-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-emerald-800 disabled:opacity-40"
              >
                {tr(lang, 'Сохранить изменения', 'Salvează modificările')}
              </button>
            </div>
          </form>
        </div>
      </div>
    );
  }

  // Fallback Form for manual / legacy entries
  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 p-0 sm:p-4 backdrop-blur-xs">
      <div className="flex max-h-[90vh] w-full max-w-lg flex-col rounded-t-3xl sm:rounded-2xl border border-slate-200 bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <div>
            <h2 className="text-lg font-bold text-slate-900">
              {tr(lang, 'Редактировать запись', 'Editează înregistrarea')}
            </h2>
            <p className="text-xs text-slate-500">
              {tr(
                lang,
                'Измените сумму, надбавки или заметки к заказу',
                'Modificați suma, adaousurile sau notițele comenzii'
              )}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={tr(lang, 'Закрыть редактирование', 'Închide editarea')}
            className="flex h-11 w-11 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 hover:text-slate-900"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form
          onSubmit={handleSaveManual}
          className="flex-1 overflow-y-auto px-5 py-4 space-y-4"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="block space-y-1">
              <span className="text-xs font-semibold text-slate-600">
                {tr(lang, 'Дата', 'Data')}
              </span>
              <input
                type="date"
                value={manualDate}
                onChange={(e) => setManualDate(e.target.value)}
                className={inputClass}
              />
            </label>

            <StepperInput
              label={tr(lang, 'Количество грузчиков', 'Hamali')}
              value={manualLoaders}
              onChange={setManualLoaders}
              min={1}
              max={20}
              suffix={personUnit}
              compact
            />
          </div>

          <label className="block space-y-1">
            <span className="text-xs font-semibold text-slate-600">
              {tr(lang, 'Описание работ', 'Descrierea lucrărilor')}
            </span>
            <input
              type="text"
              value={manualSummary}
              onChange={(e) => setManualSummary(e.target.value)}
              placeholder={tr(
                lang,
                'Напр. Переезд квартиры',
                'Ex. Mutare apartament'
              )}
              className={inputClass}
            />
          </label>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="block space-y-1">
              <span className="text-xs font-semibold text-slate-600">
                {tr(lang, `Мой заработок (${cur})`, `Venitul meu (${cur})`)}
              </span>
              <div className="relative flex items-center">
                <NumericInput
                  value={manualAmount}
                  onChange={setManualAmount}
                  min={0}
                  placeholder="0"
                  className={numInputClass}
                />
                <span className="pointer-events-none absolute right-3 text-xs font-semibold text-slate-400">
                  {cur}
                </span>
              </div>
            </label>

            <label className="block space-y-1">
              <span className="text-xs font-semibold text-slate-600">
                {tr(
                  lang,
                  `Заказ целиком (${cur}, необяз.)`,
                  `Total comandă (${cur}, opțional)`
                )}
              </span>
              <div className="relative flex items-center">
                <NumericInput
                  value={manualOrderTotal}
                  onChange={setManualOrderTotal}
                  min={0}
                  emptyWhenZero
                  placeholder="0"
                  className={numInputClass}
                />
                <span className="pointer-events-none absolute right-3 text-xs font-semibold text-slate-400">
                  {cur}
                </span>
              </div>
            </label>
          </div>

          <div className="rounded-xl border border-slate-200 p-3.5 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-semibold text-slate-800">
                {tr(
                  lang,
                  'Тариф ×2 (ночь / выходной)',
                  'Tarif ×2 (noapte / weekend)'
                )}
              </span>
              <ToggleSwitch
                checked={manualDoubleRate}
                onChange={setManualDoubleRate}
                ariaLabel={tr(lang, 'Тариф ×2', 'Tarif ×2')}
              />
            </div>
            <div className="flex items-center justify-between gap-2 border-t border-slate-100 pt-2.5">
              <span className="text-sm font-semibold text-slate-800">
                {tr(lang, 'Пригород Кишинёва', 'Suburbia Chișinău')}
              </span>
              <ToggleSwitch
                checked={manualSuburb}
                onChange={setManualSuburb}
                ariaLabel={tr(lang, 'Пригород Кишинёва', 'Suburbia Chișinău')}
              />
            </div>
            <div className="flex items-center justify-between gap-2 border-t border-slate-100 pt-2.5">
              <span className="text-sm font-semibold text-slate-800">
                {tr(lang, 'Подъём на крышу', 'Ridicare pe acoperiș')}
              </span>
              <ToggleSwitch
                checked={manualRoofAccess}
                onChange={setManualRoofAccess}
                ariaLabel={tr(lang, 'Подъём на крышу', 'Ridicare pe acoperiș')}
              />
            </div>
          </div>

          <label className="block space-y-1">
            <span className="text-xs font-semibold text-slate-600">
              {tr(lang, `Чаевые сверху (${cur})`, `Bacșiș (${cur})`)}
            </span>
            <div className="relative flex items-center">
              <NumericInput
                value={manualTipsTotal}
                onChange={setManualTipsTotal}
                min={0}
                emptyWhenZero
                placeholder="0"
                className={numInputClass}
              />
              <span className="pointer-events-none absolute right-3 text-xs font-semibold text-slate-400">
                {cur}
              </span>
            </div>
          </label>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="block space-y-1">
              <div className="flex flex-wrap items-center justify-between gap-1.5 min-h-[26px]">
                <span className="text-xs font-semibold text-slate-600">
                  {tr(lang, 'Адрес', 'Adresă')}
                </span>
                <YandexMapsButton address={manualAddress} lang={lang} />
              </div>
              <AddressAutocompleteInput
                lang={lang}
                value={manualAddress}
                onChange={setManualAddress}
                suggestions={addressSuggestions}
                onDeleteSuggestion={onDeleteAddressSuggestion}
                onCommitAddress={onCommitAddress}
                placeholder={tr(lang, 'Напр.: Дачия 50', 'Ex.: Dacia 50')}
                inputClassName={inputClass}
              />
            </div>

            <div className="block space-y-1">
              <span className="text-xs font-semibold text-slate-600">
                {tr(lang, 'От кого / источник', 'De la cine / sursă')}
              </span>
              <SourceInputWithTags
                lang={lang}
                value={manualSource}
                onChange={setManualSource}
                sourceTags={sourceTags}
                placeholder={tr(
                  lang,
                  'Напр.: имя, диспетчер',
                  'Ex.: nume, dispecer'
                )}
                inputClassName={inputClass}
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
              value={manualOrderComment}
              onChange={(e) => setManualOrderComment(e.target.value)}
              placeholder={tr(
                lang,
                'Этаж, код двери, детали заказа...',
                'Etaj, cod ușă, detalii comandă...'
              )}
              className={inputClass}
            />
          </label>

          <div className="flex items-center gap-3 pb-safe">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[48px] rounded-xl border border-slate-300 bg-white px-5 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              {tr(lang, 'Отмена', 'Anulează')}
            </button>
            <button
              type="submit"
              disabled={manualAmount <= 0}
              className="min-h-[48px] flex-1 rounded-xl bg-emerald-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-emerald-800 disabled:opacity-40"
            >
              {tr(lang, 'Сохранить изменения', 'Salvează modificările')}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
