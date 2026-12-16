import React from 'react';
import { MessageSquareText } from 'lucide-react';
import { AppLanguage } from '../types/calculator';
import { tr } from '../utils/i18n';

interface MessengerShareButtonsProps {
  lang: AppLanguage;
  estimateText: string;
  disabled?: boolean;
  variant?: 'compact' | 'labeled';
  buttonSizeClass?: string;
  onNotify?: (message: string) => void;
}

const VIBER_SAFE_ENCODED_LEN = 1200;

export const MessengerShareButtons: React.FC<MessengerShareButtonsProps> = ({
  lang,
  estimateText,
  disabled = false,
  variant = 'compact',
  buttonSizeClass = 'h-11 w-10 min-[390px]:w-11',
  onNotify,
}) => {
  const encoded = encodeURIComponent(estimateText);
  const viberHref = `viber://forward?text=${encoded}`;
  const telegramHref = `tg://msg_url?url=&text=${encoded}`;
  const whatsappHref = `https://wa.me/?text=${encoded}`;
  const smsHref = `sms:?body=${encoded}`;

  const handleDisabledClick = (e: React.MouseEvent<HTMLAnchorElement>) => {
    if (disabled) {
      e.preventDefault();
    }
  };

  const openSchemeLink = (url: string) => {
    const a = document.createElement('a');
    a.href = url;
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  const handleViberClick = async () => {
    if (disabled || !estimateText) return;

    let copied = false;
    try {
      await navigator.clipboard?.writeText(estimateText);
      copied = true;
    } catch {
      copied = false;
    }

    if (encoded.length <= VIBER_SAFE_ENCODED_LEN) {
      openSchemeLink(viberHref);
      return;
    }

    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: tr(lang, 'Смета заказа', 'Deviz comandă'),
          text: estimateText,
        });
        return;
      } catch (err) {
        if ((err as Error)?.name === 'AbortError') {
          return;
        }
      }
    }

    if (copied) {
      onNotify?.(
        tr(
          lang,
          'Смета длинная — полный текст скопирован в буфер, вставьте его в Viber',
          'Devizul este lung — textul complet a fost copiat, lipiți-l în Viber'
        )
      );
    }
    openSchemeLink(viberHref);
  };

  if (variant === 'labeled') {
    const baseClass = `inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition-transform duration-100 active:scale-[0.98] whitespace-nowrap ${
      disabled ? 'pointer-events-none opacity-40' : ''
    }`;

    return (
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        <button
          type="button"
          disabled={disabled}
          onClick={() => void handleViberClick()}
          className={`${baseClass} border-[#7360F2]/30 bg-[#7360F2]/10 text-[#5340D6] hover:bg-[#7360F2]/20`}
        >
          <ViberIcon className="h-4 w-4 shrink-0" />
          <span>Viber</span>
        </button>

        <a
          href={disabled ? undefined : telegramHref}
          onClick={handleDisabledClick}
          aria-disabled={disabled}
          className={`${baseClass} border-[#229ED9]/30 bg-[#229ED9]/10 text-[#147EB3] hover:bg-[#229ED9]/20`}
        >
          <TelegramIcon className="h-4 w-4 shrink-0" />
          <span>Telegram</span>
        </a>

        <a
          href={disabled ? undefined : whatsappHref}
          target={disabled ? undefined : '_blank'}
          rel={disabled ? undefined : 'noopener noreferrer'}
          onClick={handleDisabledClick}
          aria-disabled={disabled}
          className={`${baseClass} border-[#25D366]/35 bg-[#25D366]/10 text-[#15803D] hover:bg-[#25D366]/20`}
        >
          <WhatsAppIcon className="h-4 w-4 shrink-0" />
          <span>WhatsApp</span>
        </a>

        <a
          href={disabled ? undefined : smsHref}
          onClick={handleDisabledClick}
          aria-disabled={disabled}
          className={`${baseClass} border-amber-500/35 bg-amber-500/10 text-amber-800 hover:bg-amber-500/20`}
        >
          <MessageSquareText className="h-4 w-4 shrink-0" />
          <span>SMS</span>
        </a>
      </div>
    );
  }

  const compactBase = `inline-flex ${buttonSizeClass} shrink-0 items-center justify-center rounded-xl border transition-transform duration-100 active:scale-95 ${
    disabled ? 'pointer-events-none opacity-40' : ''
  }`;

  return (
    <div className="flex items-center gap-1 min-[390px]:gap-1.5 shrink-0">
      <button
        type="button"
        disabled={disabled}
        onClick={() => void handleViberClick()}
        aria-label={tr(
          lang,
          'Отправить смету в Viber',
          'Trimite devizul pe Viber'
        )}
        title={tr(lang, 'Отправить в Viber', 'Trimite pe Viber')}
        className={`${compactBase} border-[#7360F2]/30 bg-[#7360F2]/12 text-[#5B47DF] hover:bg-[#7360F2]/20`}
      >
        <ViberIcon className="h-5 w-5" />
      </button>

      <a
        href={disabled ? undefined : telegramHref}
        onClick={handleDisabledClick}
        aria-disabled={disabled}
        aria-label={tr(
          lang,
          'Отправить смету в Telegram',
          'Trimite devizul pe Telegram'
        )}
        title={tr(lang, 'Отправить в Telegram', 'Trimite pe Telegram')}
        className={`${compactBase} border-[#229ED9]/30 bg-[#229ED9]/12 text-[#147EB3] hover:bg-[#229ED9]/20`}
      >
        <TelegramIcon className="h-5 w-5" />
      </a>

      <a
        href={disabled ? undefined : whatsappHref}
        target={disabled ? undefined : '_blank'}
        rel={disabled ? undefined : 'noopener noreferrer'}
        onClick={handleDisabledClick}
        aria-disabled={disabled}
        aria-label={tr(
          lang,
          'Отправить смету в WhatsApp',
          'Trimite devizul pe WhatsApp'
        )}
        title={tr(lang, 'Отправить в WhatsApp', 'Trimite pe WhatsApp')}
        className={`${compactBase} border-[#25D366]/35 bg-[#25D366]/12 text-[#15803D] hover:bg-[#25D366]/20`}
      >
        <WhatsAppIcon className="h-5 w-5" />
      </a>

      <a
        href={disabled ? undefined : smsHref}
        onClick={handleDisabledClick}
        aria-disabled={disabled}
        aria-label={tr(
          lang,
          'Отправить смету по SMS',
          'Trimite devizul prin SMS'
        )}
        title={tr(lang, 'Отправить по SMS', 'Trimite prin SMS')}
        className={`${compactBase} border-amber-500/35 bg-amber-500/12 text-amber-800 hover:bg-amber-500/20`}
      >
        <MessageSquareText className="h-5 w-5" />
      </a>
    </div>
  );
};

const ViberIcon: React.FC<{ className?: string }> = ({ className }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth={1.9}
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
    className={className}
  >
    <path d="M4.5 5.5A3.5 3.5 0 0 1 8 2h8a3.5 3.5 0 0 1 3.5 3.5v8A3.5 3.5 0 0 1 16 17h-5.2L7 20.5V17a3.5 3.5 0 0 1-2.5-3.35V5.5Z" />
    <path d="M9.5 7.2c.4 0 .8.3.9.7l.4 1.3a.8.8 0 0 1-.2.8l-.6.6a5.4 5.4 0 0 0 2.9 2.9l.6-.6a.8.8 0 0 1 .8-.2l1.3.4c.4.1.7.5.7.9v.7a1.1 1.1 0 0 1-1.2 1.1 7.8 7.8 0 0 1-6.9-6.9 1.1 1.1 0 0 1 1.1-1.2h.2Z" />
  </svg>
);

const TelegramIcon: React.FC<{ className?: string }> = ({ className }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth={1.9}
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
    className={className}
  >
    <path d="M21 4.5 3.5 11.4c-.7.3-.7 1.3.1 1.5l4.4 1.4 1.7 5.2c.2.6 1 .7 1.4.2l2.5-2.6 4.5 3.3c.6.4 1.4.1 1.6-.6L22 5.7c.2-.8-.5-1.4-1-1.2Z" />
    <path d="m8 14.3 9.7-6.3" />
  </svg>
);

const WhatsAppIcon: React.FC<{ className?: string }> = ({ className }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth={1.9}
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
    className={className}
  >
    <path d="M20.5 11.8a8.5 8.5 0 0 1-12.5 7.5L3.5 20.5l1.3-4.3A8.5 8.5 0 1 1 20.5 11.8Z" />
    <path d="M9.4 8.5c.3 0 .6.2.7.5l.4 1.2a.7.7 0 0 1-.1.7l-.5.5a4.8 4.8 0 0 0 2.6 2.6l.5-.5a.7.7 0 0 1 .7-.1l1.2.4c.3.1.5.4.5.7v.6a1 1 0 0 1-1.1 1 6.8 6.8 0 0 1-6-6 1 1 0 0 1 1-1.1h.1Z" />
  </svg>
);
