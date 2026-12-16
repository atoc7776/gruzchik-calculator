import React, { useEffect, useState } from 'react';
import { MapPin, RotateCcw, X } from 'lucide-react';
import { AppLanguage, MapProvider, TariffSettings } from '../types/calculator';
import { DEFAULT_TARIFFS } from '../utils/calculations';
import { tr } from '../utils/i18n';
import { NumericInput } from './NumericInput';

interface TariffSettingsModalProps {
  lang: AppLanguage;
  isOpen: boolean;
  tariffs: TariffSettings;
  mapProvider: MapProvider;
  onClose: () => void;
  onSave: (next: TariffSettings, nextMapProvider: MapProvider) => void;
}

export const TariffSettingsModal: React.FC<TariffSettingsModalProps> = ({
  lang,
  isOpen,
  tariffs,
  mapProvider,
  onClose,
  onSave,
}) => {
  const [draft, setDraft] = useState<TariffSettings>(tariffs);
  const [draftMap, setDraftMap] = useState<MapProvider>(mapProvider);

  useEffect(() => {
    if (isOpen) {
      setDraft(tariffs);
      setDraftMap(mapProvider);
    }
  }, [isOpen, tariffs, mapProvider]);

  if (!isOpen) return null;

  const updateField = (key: keyof TariffSettings, val: number) => {
    setDraft((prev) => ({
      ...prev,
      [key]: Math.max(0, val),
    }));
  };

  const handleReset = () => {
    setDraft(DEFAULT_TARIFFS);
    setDraftMap('google');
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSave(draft, draftMap);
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
              {tr(lang, 'Настройки', 'Setări')}
            </h2>
            <p className="text-xs text-slate-500">
              {tr(
                lang,
                'Карты по умолчанию и базовые расценки (MDL)',
                'Hărți implicite și tarife de bază (MDL)'
              )}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={tr(lang, 'Закрыть настройки', 'Închide setările')}
            className="flex h-11 w-11 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 hover:text-slate-900"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form
          onSubmit={handleSubmit}
          className="flex-1 overflow-y-auto px-5 py-4 space-y-4"
        >
          {/* Default Map Provider Selector */}
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-2">
            <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800">
              <MapPin className="h-3.5 w-3.5 text-amber-600 shrink-0" />
              <span>
                {tr(lang, 'Карты по умолчанию', 'Hărți implicite')}
              </span>
            </div>
            <div
              role="radiogroup"
              aria-label={tr(lang, 'Карты по умолчанию', 'Hărți implicite')}
              className="grid grid-cols-3 gap-1.5"
            >
              {(
                [
                  {
                    id: 'google' as const,
                    label: tr(lang, 'Google Карты', 'Google Maps'),
                  },
                  {
                    id: 'yandex' as const,
                    label: tr(lang, 'Яндекс Карты', 'Yandex Maps'),
                  },
                  {
                    id: 'waze' as const,
                    label: 'Waze',
                  },
                ]
              ).map((opt) => {
                const active = draftMap === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => setDraftMap(opt.id)}
                    className={`min-h-[40px] rounded-lg px-2 py-1.5 text-xs font-bold transition-colors ${
                      active
                        ? 'bg-[#0F172A] text-[#FACC15] shadow-xs'
                        : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="flex flex-col gap-1">
              <span className="text-xs font-semibold text-slate-700">
                {tr(
                  lang,
                  '1-й час (минималка), лей/чел',
                  'Prima oră (tarif minim), lei/pers.'
                )}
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
                {tr(
                  lang,
                  'Последующий час, лей/чел',
                  'Ora următoare, lei/pers.'
                )}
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
                {tr(
                  lang,
                  'Пешком выше 5-го, лей/эт·час',
                  'Pe jos peste et. 5, lei/et.·oră'
                )}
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
                {tr(
                  lang,
                  'Пианино: база с 1 на 1, лей/место',
                  'Pianină: bază et. 1–1, lei/loc'
                )}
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
                {tr(
                  lang,
                  'Пианино: этаж, лей/эт·место',
                  'Pianină: etaj, lei/et.·loc'
                )}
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
                {tr(
                  lang,
                  'Пианино: норматив мест',
                  'Pianină: normă de locuri'
                )}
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
                {tr(
                  lang,
                  'Рубероид: лей за рулон/этаж',
                  'Ruberoid: lei per rulou/etaj'
                )}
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
                {tr(
                  lang,
                  'Рубероид: подъём на крышу, лей/чел',
                  'Ruberoid: ridicare pe acoperiș, lei/pers.'
                )}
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
                {tr(
                  lang,
                  'Пригород Кишинёва, лей/чел',
                  'Suburbia Chișinău, lei/pers.'
                )}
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
                {tr(
                  lang,
                  'Тариф ×2: ночь, выходные и праздники',
                  'Tarif ×2: noapte, weekend și sărbători'
                )}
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
              <span>{tr(lang, 'Сбросить', 'Resetează')}</span>
            </button>
            <button
              type="submit"
              className="min-h-[44px] flex-1 rounded-xl bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white hover:bg-slate-800 whitespace-nowrap"
            >
              {tr(lang, 'Сохранить настройки', 'Salvează setările')}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
