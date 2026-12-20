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
    }, 150);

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
    }, 260);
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
      style={{ transitionDuration: '250ms' }}
      className={`fixed inset-0 z-50 flex items-center justify-center bg-[#0F172A] select-none transition-opacity ease-out ${
        phase === 'fading'
          ? 'opacity-0 pointer-events-none'
          : isReady || safetyTimedOut
            ? 'opacity-100 cursor-pointer'
            : 'opacity-100 cursor-wait'
      }`}
    >
      <img
        src="/pwa-512x512.png"
        alt="Тяжёлый случай"
        width={128}
        height={128}
        className="h-32 w-32 rounded-[28px] object-cover"
      />

      <div className="absolute bottom-12 inset-x-0 flex flex-col items-center px-6 pointer-events-none">
        <div className="text-base font-extrabold tracking-tight text-center">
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
        </div>

        <div className="mt-3 h-1 w-24 overflow-hidden rounded-full bg-white/10">
          <div className="h-full w-full origin-left animate-pulse rounded-full bg-[#FACC15]" />
        </div>
      </div>
    </div>
  );
};
