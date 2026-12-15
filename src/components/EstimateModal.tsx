import React, { useEffect, useState } from 'react';
import { Check, Copy, X } from 'lucide-react';
import { AppLanguage } from '../types/calculator';
import { tr } from '../utils/i18n';
import { MessengerShareButtons } from './MessengerShareButtons';

interface EstimateModalProps {
  lang: AppLanguage;
  isOpen: boolean;
  estimateText: string;
  initialCopied: boolean;
  onClose: () => void;
}

export const EstimateModal: React.FC<EstimateModalProps> = ({
  lang,
  isOpen,
  estimateText,
  initialCopied,
  onClose,
}) => {
  const [copied, setCopied] = useState(initialCopied);

  useEffect(() => {
    if (isOpen) {
      setCopied(initialCopied);
    }
  }, [isOpen, initialCopied]);

  if (!isOpen) return null;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(estimateText);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 p-0 sm:p-4 backdrop-blur-xs">
      <div className="flex max-h-[88vh] w-full max-w-lg flex-col rounded-t-3xl sm:rounded-2xl border border-slate-200 bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <div>
            <h2 className="text-lg font-bold text-slate-900">
              {tr(lang, 'Смета для клиента', 'Deviz pentru client')}
            </h2>
            <p className="text-xs text-slate-500">
              {initialCopied || copied
                ? tr(
                    lang,
                    'Текст сметы скопирован в буфер обмена',
                    'Textul devizului a fost copiat în memorie'
                  )
                : tr(
                    lang,
                    'Готовый текст для отправки клиенту в мессенджер',
                    'Text gata de trimis clientului pe mesagerie'
                  )}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={tr(lang, 'Закрыть смету', 'Închide devizul')}
            className="flex h-11 w-11 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 hover:text-slate-900"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5">
          <pre className="whitespace-pre-wrap break-words rounded-xl border border-slate-200 bg-slate-50 p-4 font-mono text-xs sm:text-[13px] leading-relaxed text-slate-900 select-all">
            {estimateText}
          </pre>
        </div>

        <div className="space-y-2.5 border-t border-slate-100 px-5 py-4 pb-safe">
          <MessengerShareButtons
            lang={lang}
            estimateText={estimateText}
            variant="labeled"
          />

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-800 whitespace-nowrap"
            >
              {copied ? (
                <>
                  <Check className="h-4 w-4 text-emerald-400" />
                  <span>{tr(lang, 'Скопировано', 'Copiat')}</span>
                </>
              ) : (
                <>
                  <Copy className="h-4 w-4" />
                  <span>
                    {tr(lang, 'Скопировать текст', 'Copiază textul')}
                  </span>
                </>
              )}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="min-h-[48px] rounded-xl border border-slate-300 bg-white px-5 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap"
            >
              {tr(lang, 'Закрыть', 'Închide')}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
