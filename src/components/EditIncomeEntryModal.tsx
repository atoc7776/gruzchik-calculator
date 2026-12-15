import React, { useEffect, useMemo, useState } from 'react';
import { Plus, Trash2, X } from 'lucide-react';
import {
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
import { NumericInput } from './NumericInput';
import { StepperInput } from './StepperInput';
import { ToggleSwitch } from './ToggleSwitch';

interface EditIncomeEntryModalProps {
  entry: IncomeEntry | null;
  tariffs: TariffSettings;
  onClose: () => void;
  onSave: (updated: IncomeEntry) => void;
}

export const EditIncomeEntryModal: React.FC<EditIncomeEntryModalProps> = ({
  entry,
  tariffs,
  onClose,
  onSave,
}) => {
  const [editState, setEditState] = useState<CalculatorState | null>(null);

  // Fallback state for manual/legacy entries without structured details
  const [manualDate, setManualDate] = useState('');
  const [manualSummary, setManualSummary] = useState('');
  const [manualAmount, setManualAmount] = useState(0);
  const [manualOrderTotal, setManualOrderTotal] = useState(0);
  const [manualLoaders, setManualLoaders] = useState(2);
  const [manualTipsTotal, setManualTipsTotal] = useState(0);
  const [manualTipsComment, setManualTipsComment] = useState('');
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
        entry.tipsComment ?? '',
        entry.orderComment ?? '',
        tariffs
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
      setManualTipsComment(entry.tipsComment ?? '');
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
    const rebuilt = buildIncomeEntryFromCalculator(editState, recalc);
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

    const trimmedTipsComment = manualTipsComment.trim();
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
      summary: manualSummary.trim() || 'Запись вручную',
      ...(manualTipsTotal > 0 ? { tipsTotal: Math.round(manualTipsTotal) } : {}),
      ...(tipsPerLoader > 0 ? { tipsPerLoader } : {}),
      ...(trimmedTipsComment ? { tipsComment: trimmedTipsComment } : {}),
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
      if (workType === 'hourly') updateCalc({ hourlyLoadersCount: val });
      else if (workType === 'materials')
        updateCalc({ materialsLoadersCount: val });
      else if (workType === 'roofing') updateCalc({ roofingLoadersCount: val });
      else updateCalc({ heavyLoadersCount: val });
    };

    const tipsValue =
      workType === 'hourly'
        ? editState.hourlyTips
        : workType === 'materials'
          ? editState.materialsTips
          : workType === 'roofing'
            ? editState.roofingTips
            : editState.heavyTips;

    const tipsCommentValue =
      workType === 'hourly'
        ? editState.hourlyTipsComment
        : workType === 'materials'
          ? editState.materialsTipsComment
          : workType === 'roofing'
            ? editState.roofingTipsComment
            : editState.heavyTipsComment;

    const setTipsValue = (val: number) => {
      if (workType === 'hourly') updateCalc({ hourlyTips: val });
      else if (workType === 'materials') updateCalc({ materialsTips: val });
      else if (workType === 'roofing') updateCalc({ roofingTips: val });
      else updateCalc({ heavyTips: val });
    };

    const setTipsCommentValue = (val: string) => {
      if (workType === 'hourly') updateCalc({ hourlyTipsComment: val });
      else if (workType === 'materials')
        updateCalc({ materialsTipsComment: val });
      else if (workType === 'roofing') updateCalc({ roofingTipsComment: val });
      else updateCalc({ heavyTipsComment: val });
    };

    return (
      <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 p-0 sm:p-4 backdrop-blur-xs">
        <div className="flex max-h-[92vh] w-full max-w-lg flex-col rounded-t-3xl sm:rounded-2xl border border-slate-200 bg-white shadow-2xl">
          <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
            <div>
              <h2 className="text-lg font-bold text-slate-900">
                Редактировать заказ
              </h2>
              <p className="text-xs text-slate-500">
                Суммы пересчитываются автоматически
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Закрыть редактирование"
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
                  Дата заказа
                </span>
                <input
                  type="date"
                  value={editState.selectedDate}
                  onChange={(e) => updateCalc({ selectedDate: e.target.value })}
                  className={inputClass}
                />
              </label>

              <StepperInput
                label="Количество грузчиков"
                value={loadersValue}
                onChange={setLoaders}
                min={1}
                max={20}
                suffix="чел."
                compact
              />
            </div>

            {/* Work-type specific fields */}
            {workType === 'hourly' && (
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-3">
                <div className="text-xs font-bold uppercase tracking-wide text-slate-600">
                  Почасовая работа
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <StepperInput
                    label="Часы"
                    value={editState.hours}
                    onChange={(hours) => updateCalc({ hours })}
                    min={0}
                    max={24}
                    suffix="ч"
                    compact
                  />
                  <StepperInput
                    label="Минуты"
                    value={editState.minutes}
                    onChange={(minutes) => updateCalc({ minutes })}
                    min={0}
                    max={59}
                    suffix="мин"
                    compact
                  />
                </div>

                <div className="flex items-center justify-between gap-2 border-t border-slate-200/70 pt-2.5">
                  <span className="text-xs font-semibold text-slate-700">
                    Пешком выше 5-го этажа
                  </span>
                  <ToggleSwitch
                    checked={editState.walkUpEnabled}
                    onChange={(walkUpEnabled) =>
                      updateCalc({ walkUpEnabled, walkUpSynced: true })
                    }
                    ariaLabel="Пешком выше 5-го этажа"
                  />
                </div>

                {editState.walkUpEnabled && (
                  <StepperInput
                    label="Этаж без лифта"
                    value={editState.walkUpFloor}
                    onChange={(walkUpFloor) => updateCalc({ walkUpFloor })}
                    min={1}
                    max={30}
                    suffix="эт."
                    compact
                  />
                )}
              </div>
            )}

            {workType === 'materials' && (
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-3">
                <div className="text-xs font-bold uppercase tracking-wide text-slate-600">
                  Стройматериалы и мусор
                </div>
                <StepperInput
                  label="Этаж подъёма / спуска"
                  value={editState.materialsFloor}
                  onChange={(materialsFloor) => updateCalc({ materialsFloor })}
                  min={1}
                  max={30}
                  suffix="эт."
                  compact
                />
                <div className="grid grid-cols-2 gap-2">
                  <label className="block space-y-1">
                    <span className="text-[11px] font-semibold text-slate-600">
                      До 30 кг: цена/эт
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
                      До 30 кг: шт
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
                      От 40 кг: цена/эт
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
                      От 40 кг: шт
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
                      Гипсокартон: цена/эт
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
                      Гипсокартон: шт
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
                  Рубероид
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <StepperInput
                    label="Рулонов"
                    value={editState.rollsCount}
                    onChange={(rollsCount) => updateCalc({ rollsCount })}
                    min={0}
                    max={500}
                    suffix="рул."
                    compact
                  />
                  <StepperInput
                    label="Этаж"
                    value={editState.roofingFloor}
                    onChange={(roofingFloor) => updateCalc({ roofingFloor })}
                    min={1}
                    max={30}
                    suffix="эт."
                    compact
                  />
                </div>
                <div className="flex items-center justify-between gap-2 border-t border-slate-200/70 pt-2.5">
                  <span className="text-xs font-semibold text-slate-700">
                    Подъём на крышу (+{formatMoney(editState.roofAccessFeePerLoader)}{' '}
                    лей/чел)
                  </span>
                  <ToggleSwitch
                    checked={editState.roofAccessEnabled}
                    onChange={(roofAccessEnabled) =>
                      updateCalc({ roofAccessEnabled })
                    }
                    ariaLabel="Подъём на крышу"
                  />
                </div>
              </div>
            )}

            {workType === 'piano' && (
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-wide text-slate-600">
                    Пианино и тяжести
                  </span>
                  <ToggleSwitch
                    checked={editState.pianoEnabled}
                    onChange={(pianoEnabled) => updateCalc({ pianoEnabled })}
                    ariaLabel="Режим пианино"
                  />
                </div>

                {editState.pianoEnabled && (
                  <div className="grid grid-cols-2 gap-3">
                    <StepperInput
                      label="Норматив (мест)"
                      value={editState.pianoNorm}
                      onChange={(pianoNorm) => updateCalc({ pianoNorm })}
                      min={1}
                      max={10}
                      compact
                    />
                    <StepperInput
                      label="Сумма этажей"
                      value={editState.pianoTotalFloors}
                      onChange={(pianoTotalFloors) =>
                        updateCalc({ pianoTotalFloors })
                      }
                      min={0}
                      max={60}
                      suffix="эт."
                      compact
                    />
                  </div>
                )}

                <div className="space-y-2 border-t border-slate-200/70 pt-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-600">
                      Договорные позиции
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
                      <span>Позиция</span>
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
                        placeholder="Название"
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
                        placeholder="Лей"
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
                        aria-label="Удалить позицию"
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
                  Тариф ×{tariffs.nightWeekendMultiplier} (ночь / выходной)
                </span>
                <ToggleSwitch
                  checked={editState.doubleRateEnabled}
                  onChange={(doubleRateEnabled) =>
                    updateCalc({ doubleRateEnabled })
                  }
                  ariaLabel="Тариф ×2"
                />
              </div>
              <div className="flex items-center justify-between gap-2 border-t border-slate-100 pt-2.5">
                <span className="text-sm font-semibold text-slate-800">
                  Пригород Кишинёва (+{formatMoney(tariffs.suburbPerLoaderRate)}{' '}
                  лей/чел)
                </span>
                <ToggleSwitch
                  checked={editState.suburbEnabled}
                  onChange={(suburbEnabled) => updateCalc({ suburbEnabled })}
                  ariaLabel="Пригород Кишинёва"
                />
              </div>
            </div>

            {/* Tips & Comments */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="block space-y-1">
                <span className="text-xs font-semibold text-slate-600">
                  Чаевые сверху (лей)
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
                    лей
                  </span>
                </div>
              </label>

              <label className="block space-y-1">
                <span className="text-xs font-semibold text-slate-600">
                  Комментарий к чаевым
                </span>
                <input
                  type="text"
                  value={tipsCommentValue}
                  onChange={(e) => setTipsCommentValue(e.target.value)}
                  placeholder="Напр.: благодарность от хозяина"
                  className={inputClass}
                />
              </label>
            </div>

            <label className="block space-y-1">
              <span className="text-xs font-semibold text-slate-600">
                Комментарий к заказу (адрес, клиент, детали)
              </span>
              <input
                type="text"
                value={editState.orderComment}
                onChange={(e) => updateCalc({ orderComment: e.target.value })}
                placeholder="Напр.: Ботаника, ул. Дачия 15, Андрей"
                className={inputClass}
              />
            </label>

            {/* Recalculated Preview */}
            <div className="rounded-xl bg-slate-900 text-white p-3.5 flex items-center justify-between gap-3">
              <div>
                <div className="text-[11px] text-slate-400">
                  Заказ: {formatMoney(recalc.grandTotal)} лей
                </div>
                <div className="text-xs font-semibold text-slate-200">
                  Мой заработок (1 чел.):
                </div>
              </div>
              <div className="font-mono text-xl font-extrabold text-[#FACC15] tabular-nums">
                {formatMoney(recalc.myShareTotal)} лей
              </div>
            </div>

            <div className="flex items-center gap-3 pb-safe">
              <button
                type="button"
                onClick={onClose}
                className="min-h-[48px] rounded-xl border border-slate-300 bg-white px-5 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                Отмена
              </button>
              <button
                type="submit"
                disabled={recalc.myShareTotal <= 0}
                className="min-h-[48px] flex-1 rounded-xl bg-emerald-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-emerald-800 disabled:opacity-40"
              >
                Сохранить изменения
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
              Редактировать запись
            </h2>
            <p className="text-xs text-slate-500">
              Измените сумму, надбавки или заметки к заказу
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Закрыть редактирование"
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
              <span className="text-xs font-semibold text-slate-600">Дата</span>
              <input
                type="date"
                value={manualDate}
                onChange={(e) => setManualDate(e.target.value)}
                className={inputClass}
              />
            </label>

            <StepperInput
              label="Количество грузчиков"
              value={manualLoaders}
              onChange={setManualLoaders}
              min={1}
              max={20}
              suffix="чел."
              compact
            />
          </div>

          <label className="block space-y-1">
            <span className="text-xs font-semibold text-slate-600">
              Описание работ
            </span>
            <input
              type="text"
              value={manualSummary}
              onChange={(e) => setManualSummary(e.target.value)}
              placeholder="Напр. Переезд квартиры"
              className={inputClass}
            />
          </label>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="block space-y-1">
              <span className="text-xs font-semibold text-slate-600">
                Мой заработок (лей)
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
                  лей
                </span>
              </div>
            </label>

            <label className="block space-y-1">
              <span className="text-xs font-semibold text-slate-600">
                Заказ целиком (лей, необяз.)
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
                  лей
                </span>
              </div>
            </label>
          </div>

          <div className="rounded-xl border border-slate-200 p-3.5 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-semibold text-slate-800">
                Тариф ×2 (ночь / выходной)
              </span>
              <ToggleSwitch
                checked={manualDoubleRate}
                onChange={setManualDoubleRate}
                ariaLabel="Тариф ×2"
              />
            </div>
            <div className="flex items-center justify-between gap-2 border-t border-slate-100 pt-2.5">
              <span className="text-sm font-semibold text-slate-800">
                Пригород Кишинёва
              </span>
              <ToggleSwitch
                checked={manualSuburb}
                onChange={setManualSuburb}
                ariaLabel="Пригород Кишинёва"
              />
            </div>
            <div className="flex items-center justify-between gap-2 border-t border-slate-100 pt-2.5">
              <span className="text-sm font-semibold text-slate-800">
                Подъём на крышу
              </span>
              <ToggleSwitch
                checked={manualRoofAccess}
                onChange={setManualRoofAccess}
                ariaLabel="Подъём на крышу"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="block space-y-1">
              <span className="text-xs font-semibold text-slate-600">
                Чаевые сверху (лей)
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
                  лей
                </span>
              </div>
            </label>

            <label className="block space-y-1">
              <span className="text-xs font-semibold text-slate-600">
                Комментарий к чаевым
              </span>
              <input
                type="text"
                value={manualTipsComment}
                onChange={(e) => setManualTipsComment(e.target.value)}
                placeholder="Напр.: на кофе от клиента"
                className={inputClass}
              />
            </label>
          </div>

          <label className="block space-y-1">
            <span className="text-xs font-semibold text-slate-600">
              Комментарий к заказу (адрес, клиент, детали)
            </span>
            <input
              type="text"
              value={manualOrderComment}
              onChange={(e) => setManualOrderComment(e.target.value)}
              placeholder="Напр.: Рышкановка, ул. Киевская 4"
              className={inputClass}
            />
          </label>

          <div className="flex items-center gap-3 pb-safe">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[48px] rounded-xl border border-slate-300 bg-white px-5 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              Отмена
            </button>
            <button
              type="submit"
              disabled={manualAmount <= 0}
              className="min-h-[48px] flex-1 rounded-xl bg-emerald-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-emerald-800 disabled:opacity-40"
            >
              Сохранить изменения
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
