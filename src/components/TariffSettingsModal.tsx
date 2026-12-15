import React, { useEffect, useState } from 'react';
import { RotateCcw, X } from 'lucide-react';
import { TariffSettings } from '../types/calculator';
import { DEFAULT_TARIFFS } from '../utils/calculations';
import { NumericInput } from './NumericInput';

interface TariffSettingsModalProps {
  isOpen: boolean;
  tariffs: TariffSettings;
  onClose: () => void;
  onSave: (next: TariffSettings) => void;
}

export const TariffSettingsModal: React.FC<TariffSettingsModalProps> = ({
  isOpen,
  tariffs,
  onClose,
  onSave,
}) => {
  const [draft, setDraft] = useState<TariffSettings>(tariffs);

  useEffect(() => {
    if (isOpen) {
      setDraft(tariffs);
    }
  }, [isOpen, tariffs]);

  if (!isOpen) return null;

  const updateField = (key: keyof TariffSettings, val: number) => {
    setDraft((prev) => ({
      ...prev,
      [key]: Math.max(0, val),
    }));
  };

  const handleReset = () => {
    setDraft(DEFAULT_TARIFFS);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSave(draft);
    onClose();
  };

  const inputClass =
    'h-11 rounded-xl border border-slate-300 px-3 font-mono text-base font-semibold text-slate-900 tabular-nums placeholder:text-slate-400 focus:border-slate-900 focus:outline-none';

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 p-0 sm:p-4 backdrop-blur-xs">
      <div className="flex max-h-[90vh] w-full max-w-lg flex-col rounded-t-3xl sm:rounded-2xl border border-slate-200 bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <div>
            <h2 className="text-lg font-bold text-slate-900">
              Настройки тарифов
            </h2>
            <p className="text-xs text-slate-500">
              Базовые расценки в молдавских леях (MDL)
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Закрыть настройки"
            className="flex h-11 w-11 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 hover:text-slate-900"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form
          onSubmit={handleSubmit}
          className="flex-1 overflow-y-auto px-5 py-4 space-y-4"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="flex flex-col gap-1">
              <span className="text-xs font-semibold text-slate-700">
                1-й час (минималка), лей/чел
              </span>
              <NumericInput
                value={draft.firstHourRate}
                onChange={(v) => updateField('firstHourRate', v)}
                min={0}
                placeholder="250"
                className={inputClass}
              />
            </label>

            <label className="flex flex-col gap-1">
              <span className="text-xs font-semibold text-slate-700">
                Последующий час, лей/чел
              </span>
              <NumericInput
                value={draft.subsequentHourRate}
                onChange={(v) => updateField('subsequentHourRate', v)}
                min={0}
                placeholder="200"
                className={inputClass}
              />
            </label>

            <label className="flex flex-col gap-1">
              <span className="text-xs font-semibold text-slate-700">
                Пешком выше 5-го, лей/эт·час
              </span>
              <NumericInput
                value={draft.extraFloorRate}
                onChange={(v) => updateField('extraFloorRate', v)}
                min={0}
                placeholder="20"
                className={inputClass}
              />
            </label>

            <label className="flex flex-col gap-1">
              <span className="text-xs font-semibold text-slate-700">
                Пианино: база с 1 на 1, лей/место
              </span>
              <NumericInput
                value={draft.pianoBaseRate}
                onChange={(v) => updateField('pianoBaseRate', v)}
                min={0}
                placeholder="250"
                className={inputClass}
              />
            </label>

            <label className="flex flex-col gap-1">
              <span className="text-xs font-semibold text-slate-700">
                Пианино: этаж, лей/эт·место
              </span>
              <NumericInput
                value={draft.pianoFloorRate}
                onChange={(v) => updateField('pianoFloorRate', v)}
                min={0}
                placeholder="50"
                className={inputClass}
              />
            </label>

            <label className="flex flex-col gap-1">
              <span className="text-xs font-semibold text-slate-700">
                Пианино: норматив мест
              </span>
              <NumericInput
                value={draft.pianoDefaultNorm}
                onChange={(v) => updateField('pianoDefaultNorm', v)}
                min={1}
                placeholder="4"
                className={inputClass}
              />
            </label>

            <label className="flex flex-col gap-1">
              <span className="text-xs font-semibold text-slate-700">
                Рубероид: лей за рулон/этаж
              </span>
              <NumericInput
                value={draft.roofingPerRollFloorRate}
                onChange={(v) => updateField('roofingPerRollFloorRate', v)}
                min={0}
                placeholder="20"
                className={inputClass}
              />
            </label>

            <label className="flex flex-col gap-1">
              <span className="text-xs font-semibold text-slate-700">
                Рубероид: подъём на крышу, лей/чел
              </span>
              <NumericInput
                value={draft.roofingDefaultRoofSurcharge}
                onChange={(v) => updateField('roofingDefaultRoofSurcharge', v)}
                min={0}
                placeholder="100"
                className={inputClass}
              />
            </label>

            <label className="flex flex-col gap-1">
              <span className="text-xs font-semibold text-slate-700">
                Пригород Кишинёва, лей/чел
              </span>
              <NumericInput
                value={draft.suburbPerLoaderRate}
                onChange={(v) => updateField('suburbPerLoaderRate', v)}
                min={0}
                placeholder="100"
                className={inputClass}
              />
            </label>

            <label className="flex flex-col gap-1">
              <span className="text-xs font-semibold text-slate-700">
                Тариф ×2: ночь, выходные и праздники
              </span>
              <NumericInput
                value={draft.nightWeekendMultiplier}
                onChange={(v) => updateField('nightWeekendMultiplier', v)}
                min={1}
                allowDecimal
                placeholder="2"
                className={inputClass}
              />
            </label>
          </div>

          <div className="flex items-center justify-between gap-3 border-t border-slate-100 pt-4 pb-safe">
            <button
              type="button"
              onClick={handleReset}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap"
            >
              <RotateCcw className="h-4 w-4" />
              <span>Сбросить</span>
            </button>
            <button
              type="submit"
              className="min-h-[44px] flex-1 rounded-xl bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white hover:bg-slate-800 whitespace-nowrap"
            >
              Сохранить тарифы
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
