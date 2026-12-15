import React, { useState } from 'react';
import { Download, Share, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { AppLanguage } from '../types/calculator';
import { tr } from '../utils/i18n';

interface PWAInstallButtonProps {
  lang: AppLanguage;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ lang }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#FACC15] px-2.5 sm:px-3 py-1.5 text-xs font-extrabold text-slate-950 transition-colors hover:bg-yellow-300 whitespace-nowrap shrink-0"
      >
        <Download className="h-4 w-4" />
        <span className="hidden sm:inline">
          {tr(lang, 'Установить', 'Instalează')}
        </span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-white/15 bg-white/10 px-2.5 sm:px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-white/20 whitespace-nowrap shrink-0"
        >
          <Download className="h-4 w-4" />
          <span className="hidden sm:inline">
            {tr(lang, 'На экран', 'Pe ecran')}
          </span>
        </button>

        {showIOSGuide && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm">
            <div className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
              <div className="flex items-start justify-between gap-3">
                <h3 className="text-lg font-bold text-slate-900">
                  {tr(
                    lang,
                    'Установка на iPhone / iPad',
                    'Instalare pe iPhone / iPad'
                  )}
                </h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  aria-label={tr(lang, 'Закрыть', 'Închide')}
                  className="flex h-10 w-10 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
              <ol className="mt-3 space-y-2.5 text-sm leading-relaxed text-slate-600">
                <li className="flex items-start gap-2">
                  <span className="font-bold text-slate-900">1.</span>
                  <span>
                    {tr(lang, 'Нажмите кнопку ', 'Apăsați butonul ')}
                    <span className="inline-flex items-center gap-1 font-semibold text-slate-900">
                      <Share className="h-3.5 w-3.5" />{' '}
                      {tr(lang, 'Поделиться', 'Partajează')}
                    </span>{' '}
                    {tr(
                      lang,
                      'в нижней панели Safari.',
                      'în bara de jos din Safari.'
                    )}
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="font-bold text-slate-900">2.</span>
                  <span>
                    {tr(
                      lang,
                      'Прокрутите список вниз и выберите ',
                      'Derulați lista în jos și selectați '
                    )}
                    <strong className="text-slate-900">
                      {tr(
                        lang,
                        '«На экран Домой»',
                        '«Adaugă la ecranul principal»'
                      )}
                    </strong>
                    .
                  </span>
                </li>
              </ol>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="mt-5 w-full min-h-[44px] rounded-xl bg-slate-900 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-slate-800"
              >
                {tr(lang, 'Понятно', 'Am înțeles')}
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};
