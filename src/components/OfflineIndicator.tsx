import React, { useEffect, useState } from 'react';
import { WifiOff } from 'lucide-react';
import { AppLanguage } from '../types/calculator';
import { tr } from '../utils/i18n';

interface OfflineIndicatorProps {
  lang: AppLanguage;
}

export const OfflineIndicator: React.FC<OfflineIndicatorProps> = ({ lang }) => {
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  if (isOnline) return null;

  return (
    <div className="bg-amber-700 px-4 py-1.5 text-center text-xs font-medium text-white flex items-center justify-center gap-2">
      <WifiOff className="h-3.5 w-3.5 shrink-0" />
      <span>
        {tr(
          lang,
          'Автономный режим — расчёты и дневник работают без интернета',
          'Mod offline — calculele și jurnalul funcționează fără internet'
        )}
      </span>
    </div>
  );
};
