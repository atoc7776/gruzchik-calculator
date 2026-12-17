import React, { useEffect, useState } from 'react';
import { Check, Pencil, Plus, RotateCcw, Tag, Trash2, X } from 'lucide-react';
import { AppLanguage, TariffSettings } from '../types/calculator';
import { DEFAULT_TARIFFS } from '../utils/calculations';
import { tr } from '../utils/i18n';
import { getSourceTagColor } from '../utils/sourceTagColors';
import { NumericInput } from './NumericInput';

interface TariffSettingsModalProps {
  lang: AppLanguage;
  isOpen: boolean;
  tariffs: TariffSettings;
  sourceTags: string[];
  onClose: () => void;
  onSave: (nextTariffs: TariffSettings, nextSourceTags: string[]) => void;
}

export const TariffSettingsModal: React.FC<TariffSettingsModalProps> = ({
  lang,
  isOpen,
  tariffs,
  sourceTags,
  onClose,
  onSave,
}) => {
  const [draft, setDraft] = useState<TariffSettings>(tariffs);
  const [tagsDraft, setTagsDraft] = useState<string[]>(sourceTags);
  const [newTagInput, setNewTagInput] = useState('');
  const [editingTagIdx, setEditingTagIdx] = useState<number | null>(null);
  const [editingTagValue, setEditingTagValue] = useState('');

  useEffect(() => {
    if (isOpen) {
      setDraft(tariffs);
      setTagsDraft(sourceTags);
      setNewTagInput('');
      setEditingTagIdx(null);
      setEditingTagValue('');
    }
  }, [isOpen, tariffs, sourceTags]);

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

  const handleAddTag = () => {
    const clean = newTagInput.trim().slice(0, 50);
    if (!clean) return;
    const exists = tagsDraft.some(
      (t) => t.toLowerCase() === clean.toLowerCase()
    );
    if (!exists && tagsDraft.length < 50) {
      setTagsDraft((prev) => [...prev, clean]);
    }
    setNewTagInput('');
  };

  const handleSaveEditedTag = (idx: number) => {
    const clean = editingTagValue.trim().slice(0, 50);
    if (!clean) {
      setEditingTagIdx(null);
      return;
    }
    const duplicateIdx = tagsDraft.findIndex(
      (t, i) => i !== idx && t.toLowerCase() === clean.toLowerCase()
    );
    if (duplicateIdx >= 0) {
      setEditingTagIdx(null);
      return;
    }
    setTagsDraft((prev) => prev.map((t, i) => (i === idx ? clean : t)));
    setEditingTagIdx(null);
    setEditingTagValue('');
  };

  const handleDeleteTag = (idx: number) => {
    setTagsDraft((prev) => prev.filter((_, i) => i !== idx));
    if (editingTagIdx === idx) {
      setEditingTagIdx(null);
      setEditingTagValue('');
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const pending = newTagInput.trim().slice(0, 50);
    let finalTags = tagsDraft;
    if (
      pending &&
      !tagsDraft.some((t) => t.toLowerCase() === pending.toLowerCase()) &&
      tagsDraft.length < 50
    ) {
      finalTags = [...tagsDraft, pending];
    }
    onSave(draft, finalTags);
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
                'Тарифы (MDL) и личные теги источников заказов',
                'Tarife (MDL) și etichete personale pentru surse de comenzi'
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
          className="flex-1 overflow-y-auto px-5 py-4 space-y-5"
        >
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

          {/* Custom Source Tags ("От кого / источник") */}
          <div className="border-t border-slate-200 pt-4 space-y-2.5">
            <div className="flex items-start gap-2">
              <Tag className="h-4 w-4 text-slate-500 mt-0.5 shrink-0" />
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  {tr(
                    lang,
                    'Теги источника («От кого»)',
                    'Etichete sursă («De la cine»)'
                  )}
                </h3>
                <p className="text-xs text-slate-500">
                  {tr(
                    lang,
                    'Ваши быстрые кнопки под полем «От кого / источник». Пока тегов нет — кнопки не показываются.',
                    'Butoane rapide sub câmpul «De la cine / sursă». Dacă lista e goală, nu se afișează butoane.'
                  )}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <input
                type="text"
                maxLength={50}
                value={newTagInput}
                onChange={(e) => setNewTagInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAddTag();
                  }
                }}
                placeholder={tr(
                  lang,
                  'Добавить источник (напр., имя диспетчера)',
                  'Adaugă sursă (ex., nume dispecer)'
                )}
                className="h-10 flex-1 rounded-xl border border-slate-300 px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none"
              />
              <button
                type="button"
                onClick={handleAddTag}
                disabled={!newTagInput.trim()}
                className="inline-flex h-10 items-center gap-1 rounded-xl bg-slate-900 px-3 text-xs font-bold text-[#FACC15] hover:bg-slate-800 disabled:opacity-40 shrink-0"
              >
                <Plus className="h-4 w-4" />
                <span>{tr(lang, 'Добавить', 'Adaugă')}</span>
              </button>
            </div>

            {tagsDraft.length > 0 && (
              <div className="space-y-1.5">
                {tagsDraft.map((tag, idx) => (
                  <div
                    key={`${tag}-${idx}`}
                    className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5"
                  >
                    {editingTagIdx === idx ? (
                      <>
                        <input
                          type="text"
                          maxLength={50}
                          value={editingTagValue}
                          onChange={(e) => setEditingTagValue(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              handleSaveEditedTag(idx);
                            } else if (e.key === 'Escape') {
                              setEditingTagIdx(null);
                            }
                          }}
                          autoFocus
                          className="h-8 flex-1 rounded-lg border border-slate-300 bg-white px-2 text-xs font-semibold text-slate-900 focus:border-slate-900 focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => handleSaveEditedTag(idx)}
                          aria-label={tr(lang, 'Сохранить тег', 'Salvează eticheta')}
                          className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-700 text-white hover:bg-emerald-800"
                        >
                          <Check className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingTagIdx(null)}
                          aria-label={tr(lang, 'Отмена', 'Anulează')}
                          className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-200"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </>
                    ) : (
                      <>
                        {(() => {
                          const color = getSourceTagColor(tag);
                          return (
                            <span
                              className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-xs font-bold truncate ${color.badgeClass}`}
                            >
                              <span
                                className={`h-2 w-2 rounded-full shrink-0 ${color.dotClass}`}
                                aria-hidden="true"
                              />
                              <span className="truncate">{tag}</span>
                            </span>
                          );
                        })()}
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingTagIdx(idx);
                              setEditingTagValue(tag);
                            }}
                            aria-label={tr(
                              lang,
                              `Изменить ${tag}`,
                              `Editează ${tag}`
                            )}
                            className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-200 hover:text-slate-900"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteTag(idx)}
                            aria-label={tr(
                              lang,
                              `Удалить ${tag}`,
                              `Șterge ${tag}`
                            )}
                            className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-red-50 hover:text-red-700"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="flex items-center justify-between gap-3 border-t border-slate-100 pt-4 pb-safe">
            <button
              type="button"
              onClick={handleReset}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap"
            >
              <RotateCcw className="h-4 w-4" />
              <span>{tr(lang, 'Сбросить тарифы', 'Resetează tarifele')}</span>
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
