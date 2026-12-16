import React, { useEffect, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  FileText,
  Image as ImageIcon,
  Share2,
  X,
} from 'lucide-react';
import { AppLanguage } from '../types/calculator';
import { tr } from '../utils/i18n';
import {
  canShareImageFile,
  downloadReceiptPng,
  RenderedReceiptCard,
  renderEstimateCardPng,
  shareReceiptPng,
} from '../utils/receiptImage';
import { MessengerShareButtons } from './MessengerShareButtons';

interface EstimateModalProps {
  lang: AppLanguage;
  isOpen: boolean;
  estimateText: string;
  initialCopied: boolean;
  onClose: () => void;
  onNotify?: (message: string) => void;
}

type EstimateViewMode = 'text' | 'image';

export const EstimateModal: React.FC<EstimateModalProps> = ({
  lang,
  isOpen,
  estimateText,
  initialCopied,
  onClose,
  onNotify,
}) => {
  const [mode, setMode] = useState<EstimateViewMode>('text');
  const [copied, setCopied] = useState(initialCopied);
  const [card, setCard] = useState<RenderedReceiptCard | null>(null);
  const [isRendering, setIsRendering] = useState(false);
  const [renderError, setRenderError] = useState(false);
  const [imageSavedFeedback, setImageSavedFeedback] = useState(false);

  const supportsFileShare = canShareImageFile();

  useEffect(() => {
    if (isOpen) {
      setCopied(initialCopied);
      setImageSavedFeedback(false);
      setRenderError(false);
    }
  }, [isOpen, initialCopied]);

  useEffect(() => {
    if (!isOpen || !estimateText) {
      setCard(null);
      return;
    }
    let cancelled = false;
    setIsRendering(true);
    setRenderError(false);
    renderEstimateCardPng(estimateText, lang)
      .then((rendered) => {
        if (!cancelled) {
          setCard(rendered);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setRenderError(true);
        }
      })
      .finally(() => {
        if (!cancelled) {
          setIsRendering(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [isOpen, estimateText, lang]);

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

  const handleShareCard = async () => {
    if (!card) return;
    try {
      const shared = await shareReceiptPng(card, lang);
      if (!shared) {
        setImageSavedFeedback(true);
        setTimeout(() => setImageSavedFeedback(false), 2500);
      }
    } catch (err) {
      if ((err as Error)?.name !== 'AbortError') {
        downloadReceiptPng(card);
        setImageSavedFeedback(true);
        setTimeout(() => setImageSavedFeedback(false), 2500);
      }
    }
  };

  const handleDownloadCard = () => {
    if (!card) return;
    downloadReceiptPng(card);
    setImageSavedFeedback(true);
    setTimeout(() => setImageSavedFeedback(false), 2500);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 p-0 sm:p-4 backdrop-blur-xs">
      <div className="flex max-h-[90vh] w-full max-w-lg flex-col rounded-t-3xl sm:rounded-2xl border border-slate-200 bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <div>
            <h2 className="text-lg font-bold text-slate-900">
              {tr(lang, 'Смета для клиента', 'Deviz pentru client')}
            </h2>
            <p className="text-xs text-slate-500">
              {mode === 'image'
                ? tr(
                    lang,
                    'Графический чек с логотипом для Viber / WhatsApp',
                    'Card grafic cu logo pentru Viber / WhatsApp'
                  )
                : initialCopied || copied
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

        {/* Mode switcher: Text vs Graphical PNG Card */}
        <div className="px-5 pt-3">
          <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => setMode('text')}
              className={`min-h-[40px] inline-flex items-center justify-center gap-2 rounded-lg text-xs font-bold transition-colors ${
                mode === 'text'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <FileText className="h-4 w-4" />
              <span>{tr(lang, 'Текстовая смета', 'Deviz text')}</span>
            </button>
            <button
              type="button"
              onClick={() => setMode('image')}
              className={`min-h-[40px] inline-flex items-center justify-center gap-2 rounded-lg text-xs font-bold transition-colors ${
                mode === 'image'
                  ? 'bg-slate-900 text-[#FACC15] shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <ImageIcon className="h-4 w-4" />
              <span>{tr(lang, 'Картинка-чек', 'Card PNG')}</span>
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-5">
          {mode === 'text' ? (
            <pre className="whitespace-pre-wrap break-words rounded-xl border border-slate-200 bg-slate-50 p-4 font-mono text-xs sm:text-[13px] leading-relaxed text-slate-900 select-all">
              {estimateText}
            </pre>
          ) : (
            <div className="flex flex-col items-center justify-center">
              {isRendering && !card && (
                <div className="py-12 text-xs font-semibold text-slate-500">
                  {tr(lang, 'Создаём чек...', 'Se generează cardul...')}
                </div>
              )}
              {renderError && (
                <div className="w-full rounded-xl border border-red-200 bg-red-50 p-4 text-xs font-semibold text-red-700">
                  {tr(
                    lang,
                    'Не удалось сформировать картинку. Используйте текстовую смету.',
                    'Nu s-a putut genera imaginea. Folosiți devizul text.'
                  )}
                </div>
              )}
              {card && (
                <img
                  src={card.dataUrl}
                  alt={tr(
                    lang,
                    'Графическая смета-чек',
                    'Card grafic deviz'
                  )}
                  className="w-full rounded-xl border border-slate-200 shadow-sm"
                />
              )}
            </div>
          )}
        </div>

        <div className="space-y-2.5 border-t border-slate-100 px-5 py-4 pb-safe">
          {mode === 'text' ? (
            <>
              <MessengerShareButtons
                lang={lang}
                estimateText={estimateText}
                variant="labeled"
                onNotify={onNotify}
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
            </>
          ) : (
            <div className="flex flex-wrap items-center gap-2.5">
              {supportsFileShare && (
                <button
                  type="button"
                  disabled={!card}
                  onClick={handleShareCard}
                  className="inline-flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-[#FACC15] hover:bg-slate-800 disabled:opacity-40 whitespace-nowrap"
                >
                  <Share2 className="h-4 w-4 shrink-0" />
                  <span>
                    {tr(
                      lang,
                      'Отправить в Viber / WhatsApp',
                      'Trimite pe Viber / WhatsApp'
                    )}
                  </span>
                </button>
              )}

              <button
                type="button"
                disabled={!card}
                onClick={handleDownloadCard}
                className={`inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold disabled:opacity-40 whitespace-nowrap ${
                  supportsFileShare
                    ? 'border border-slate-300 bg-white text-slate-800 hover:bg-slate-50'
                    : 'flex-1 bg-slate-900 text-[#FACC15] hover:bg-slate-800'
                }`}
              >
                {imageSavedFeedback ? (
                  <>
                    <Check className="h-4 w-4 text-emerald-600" />
                    <span>{tr(lang, 'Сохранено', 'Salvat')}</span>
                  </>
                ) : (
                  <>
                    <Download className="h-4 w-4 shrink-0" />
                    <span>{tr(lang, 'Скачать PNG', 'Descarcă PNG')}</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={onClose}
                className="min-h-[48px] rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap"
              >
                {tr(lang, 'Закрыть', 'Închide')}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
