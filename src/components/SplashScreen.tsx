import React, { useEffect, useState } from 'react';
import type { AppLanguage } from '../types/calculator';
import { tr } from '../utils/i18n';

interface SplashScreenProps {
  lang: AppLanguage;
  isReady?: boolean;
}

export const SplashScreen: React.FC<SplashScreenProps> = ({
  lang,
  isReady = true,
}) => {
  const [phase, setPhase] = useState<'visible' | 'fading' | 'hidden'>('visible');
  const [minTimeElapsed, setMinTimeElapsed] = useState(false);
  const [safetyTimedOut, setSafetyTimedOut] = useState(false);

  useEffect(() => {
    const minTimer = window.setTimeout(() => {
      setMinTimeElapsed(true);
    }, 850);

    const safetyTimer = window.setTimeout(() => {
      setSafetyTimedOut(true);
    }, 6000);

    return () => {
      window.clearTimeout(minTimer);
      window.clearTimeout(safetyTimer);
    };
  }, []);

  useEffect(() => {
    if (phase !== 'visible') return;
    if ((minTimeElapsed && isReady) || safetyTimedOut) {
      setPhase('fading');
    }
  }, [phase, minTimeElapsed, isReady, safetyTimedOut]);

  useEffect(() => {
    if (phase !== 'fading') return;
    const hideTimer = window.setTimeout(() => {
      setPhase('hidden');
    }, 320);
    return () => window.clearTimeout(hideTimer);
  }, [phase]);

  if (phase === 'hidden') return null;

  return (
    <div
      role="status"
      aria-label={tr(lang, 'Загрузка приложения', 'Se încarcă aplicația')}
      onClick={() => {
        if (isReady || safetyTimedOut) {
          setPhase('fading');
        }
      }}
      className={`fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#0F172A] px-6 select-none transition-opacity duration-300 ease-out ${
        phase === 'fading'
          ? 'opacity-0 pointer-events-none'
          : isReady || safetyTimedOut
            ? 'opacity-100 cursor-pointer'
            : 'opacity-100 cursor-wait'
      }`}
    >
      <div className="h-1.5 w-full fixed top-0 left-0 right-0 hazard-stripe" aria-hidden="true" />

      <div className="flex flex-col items-center max-w-xs w-full">
        <div className="w-60 h-60 sm:w-72 sm:h-72 rounded-3xl overflow-hidden border-2 border-[#FACC15]/60 bg-[#13120e] shadow-2xl">
          <img
            src="/assets/aistudio/image_5f991cb3.png"
            alt="Тяжёлый случай"
            className="w-full h-full object-cover"
          />
        </div>

        <h2 className="mt-6 text-2xl font-extrabold tracking-tight text-center">
          {lang === 'ro' ? (
            <>
              <span className="text-white">Calcul</span>{' '}
              <span className="text-[#FACC15]">Greu</span>
            </>
          ) : (
            <>
              <span className="text-white">Тяжёлый</span>{' '}
              <span className="text-[#FACC15]">подсчёт</span>
            </>
          )}
        </h2>
        <p className="mt-1.5 text-xs font-medium text-slate-400 text-center">
          {tr(
            lang,
            'Тяжёлый случай • Калькулятор грузчиков',
            'Caz Greu • Calculator hamali'
          )}
        </p>

        <div className="mt-6 h-1 w-32 overflow-hidden rounded-full bg-white/10">
          <div className="h-full w-full origin-left animate-pulse rounded-full bg-[#FACC15]" />
        </div>
      </div>

      <div className="h-1.5 w-full fixed bottom-0 left-0 right-0 hazard-stripe" aria-hidden="true" />
    </div>
  );
};
