import React from 'react';
import {
  AlertTriangle,
  CloudDownload,
  GitMerge,
  Loader2,
  UploadCloud,
} from 'lucide-react';
import type { AppLanguage } from '../types/calculator';
import type {
  CloudStateSnapshot,
  LocalSyncState,
  SyncAnalysisResult,
  SyncResolutionChoice,
} from '../utils/cloudSync';
import { tr } from '../utils/i18n';

interface SyncConflictModalProps {
  lang: AppLanguage;
  isOpen: boolean;
  isApplying: boolean;
  localState: LocalSyncState;
  cloudState: CloudStateSnapshot;
  analysis: SyncAnalysisResult;
  userEmail?: string | null;
  onResolve: (choice: SyncResolutionChoice) => void;
  onCancelSignOut: () => void;
}

export const SyncConflictModal: React.FC<SyncConflictModalProps> = ({
  lang,
  isOpen,
  isApplying,
  localState,
  cloudState,
  analysis,
  userEmail,
  onResolve,
  onCancelSignOut,
}) => {
  if (!isOpen) return null;

  const localTagsCount = localState.sourceTags.length;
  const cloudTagsCount = cloudState.sourceTags?.length ?? 0;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="sync-conflict-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-[2px]"
    >
      <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white shadow-2xl overflow-hidden">
        <div className="flex items-start gap-3 border-b border-slate-100 bg-slate-900 px-5 py-4 text-white">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#FACC15] text-slate-950">
            <AlertTriangle className="h-5 w-5" />
          </span>
          <div className="min-w-0">
            <h2 id="sync-conflict-title" className="text-base font-extrabold leading-tight">
              {tr(
                lang,
                'Найдены разные данные на устройстве и в облаке',
                'Date diferite pe dispozitiv și în cloud'
              )}
            </h2>
            {userEmail && (
              <p className="mt-0.5 text-xs text-slate-300 truncate">{userEmail}</p>
            )}
          </div>
        </div>

        <div className="p-5 space-y-4">
          <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
            {tr(
              lang,
              'Выберите, как синхронизировать записи, предзаказы и настройки. При объединении сохраняются более свежие изменения.',
              'Alegeți cum să sincronizați înregistrările, precomenzile și setările. La îmbinare se păstrează modificările mai recente.'
            )}
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-1.5">
              <div className="text-xs font-extrabold uppercase tracking-wide text-slate-500">
                {tr(lang, 'На этом устройстве', 'Pe acest dispozitiv')}
              </div>
              <div className="text-sm font-bold text-slate-900">
                {tr(lang, 'Заказов:', 'Comenzi:')}{' '}
                <span className="font-mono">{localState.entries.length}</span>
              </div>
              <div className="text-xs text-slate-600">
                {tr(lang, 'Предзаказов:', 'Precomenzi:')}{' '}
                <span className="font-mono font-semibold">
                  {localState.preorders.length}
                </span>{' '}
                · {tr(lang, 'Тегов:', 'Etichete:')}{' '}
                <span className="font-mono font-semibold">{localTagsCount}</span>
              </div>
            </div>

            <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-3 space-y-1.5">
              <div className="text-xs font-extrabold uppercase tracking-wide text-emerald-700">
                {tr(lang, 'В облаке Google', 'În cloud Google')}
              </div>
              <div className="text-sm font-bold text-slate-900">
                {tr(lang, 'Заказов:', 'Comenzi:')}{' '}
                <span className="font-mono">{cloudState.entries.length}</span>
              </div>
              <div className="text-xs text-slate-600">
                {tr(lang, 'Предзаказов:', 'Precomenzi:')}{' '}
                <span className="font-mono font-semibold">
                  {cloudState.preorders.length}
                </span>{' '}
                · {tr(lang, 'Тегов:', 'Etichete:')}{' '}
                <span className="font-mono font-semibold">{cloudTagsCount}</span>
              </div>
            </div>
          </div>

          {analysis.tariffsConflict && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
              {tr(
                lang,
                'Тарифы на этом устройстве отличаются от облачных.',
                'Tarifele de pe acest dispozitiv diferă de cele din cloud.'
              )}
            </div>
          )}

          <div className="space-y-2 pt-1">
            <button
              type="button"
              disabled={isApplying}
              onClick={() => onResolve('merge')}
              className="w-full min-h-[44px] flex items-center justify-between gap-3 rounded-xl bg-slate-900 px-4 py-2.5 text-left text-white hover:bg-slate-800 disabled:opacity-60 transition-colors"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                {isApplying ? (
                  <Loader2 className="h-4 w-4 text-[#FACC15] animate-spin shrink-0" />
                ) : (
                  <GitMerge className="h-4 w-4 text-[#FACC15] shrink-0" />
                )}
                <div>
                  <div className="text-sm font-bold text-[#FACC15]">
                    {tr(
                      lang,
                      'Объединить (сохранить всё)',
                      'Îmbină (păstrează tot)'
                    )}
                  </div>
                  <div className="text-[11px] text-slate-300">
                    {tr(
                      lang,
                      'Добавить недостающие заказы с обоих устройств и оставить более свежие версии',
                      'Adaugă înregistrările lipsă de pe ambele dispozitive și păstrează versiunile mai noi'
                    )}
                  </div>
                </div>
              </div>
            </button>

            <button
              type="button"
              disabled={isApplying}
              onClick={() => onResolve('use-cloud')}
              className="w-full min-h-[44px] flex items-center gap-2.5 rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-2.5 text-left text-emerald-950 hover:bg-emerald-100 disabled:opacity-60 transition-colors"
            >
              <CloudDownload className="h-4 w-4 text-emerald-700 shrink-0" />
              <div>
                <div className="text-sm font-bold">
                  {tr(lang, 'Загрузить из облака', 'Descarcă din cloud')}
                </div>
                <div className="text-[11px] text-emerald-800">
                  {tr(
                    lang,
                    'Заменить данные на этом устройстве облачной копией',
                    'Înlocuiește datele locale cu cele din cloud'
                  )}
                </div>
              </div>
            </button>

            <button
              type="button"
              disabled={isApplying}
              onClick={() => onResolve('use-local')}
              className="w-full min-h-[44px] flex items-center gap-2.5 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-left text-slate-800 hover:bg-slate-50 disabled:opacity-60 transition-colors"
            >
              <UploadCloud className="h-4 w-4 text-slate-600 shrink-0" />
              <div>
                <div className="text-sm font-bold">
                  {tr(lang, 'Отправить локальные в облако', 'Trimite datele locale în cloud')}
                </div>
                <div className="text-[11px] text-slate-500">
                  {tr(
                    lang,
                    'Перезаписать облако данными с этого устройства',
                    'Suprascrie cloudul cu datele de pe acest dispozitiv'
                  )}
                </div>
              </div>
            </button>
          </div>

          <div className="flex justify-end pt-1">
            <button
              type="button"
              disabled={isApplying}
              onClick={onCancelSignOut}
              className="text-xs font-semibold text-slate-500 hover:text-slate-800 px-2 py-1 disabled:opacity-50"
            >
              {tr(
                lang,
                'Отмена (выйти из Google без перезаписи)',
                'Anulează (deconectare fără modificări)'
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
