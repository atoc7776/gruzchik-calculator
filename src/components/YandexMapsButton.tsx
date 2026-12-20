import React from 'react';
import { ExternalLink } from 'lucide-react';
import type { AppLanguage } from '../types/calculator';
import { buildYandexMapsUrl } from '../utils/addressSuggestions';
import { tr } from '../utils/i18n';

interface YandexMapsButtonProps {
  address: string;
  lang: AppLanguage;
  size?: 'xs' | 'sm';
  className?: string;
}

export const YandexMapsButton: React.FC<YandexMapsButtonProps> = ({
  address,
  lang,
  size = 'xs',
  className = '',
}) => {
  const url = buildYandexMapsUrl(address, lang);
  if (!url) return null;

  const label = tr(
    lang,
    'Открыть в Яндекс Картах',
    'Deschide în Yandex Maps'
  );

  const sizeClasses =
    size === 'sm'
      ? 'min-h-[34px] px-2.5 py-1 text-xs rounded-lg'
      : 'min-h-[26px] px-2 py-0.5 text-[11px] rounded-lg';

  return (
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      onClick={(e) => e.stopPropagation()}
      aria-label={`${label}: ${address.trim()}`}
      className={`inline-flex items-center gap-1 border border-slate-200 bg-slate-50 font-semibold text-slate-700 transition-colors hover:border-slate-300 hover:bg-slate-100 hover:text-slate-950 whitespace-nowrap shrink-0 ${sizeClasses} ${className}`}
    >
      <ExternalLink className="h-3 w-3 shrink-0 text-red-600" />
      <span>{label}</span>
    </a>
  );
};
