import { AppLanguage, Preorder } from '../types/calculator';
import { tr } from './i18n';

export function isAndroidDevice(): boolean {
  if (typeof navigator === 'undefined') return false;
  return /android/i.test(navigator.userAgent);
}

export function formatPreorderAlarmLabel(preorder: {
  orderTime: string;
  address: string;
}): string {
  const time = preorder.orderTime.trim();
  const addr = preorder.address.trim();
  if (time && addr) return `${time} — ${addr}`;
  return addr || time || 'Заказ';
}

export function formatManualAlarmCopyText(
  preorder: Pick<Preorder, 'orderTime' | 'alarmTime' | 'address'>
): string {
  const alarm = preorder.alarmTime.trim();
  const order = preorder.orderTime.trim();
  const addr = preorder.address.trim();
  const details = [order, addr].filter(Boolean).join(' ');
  return [alarm, details].filter(Boolean).join(' • ');
}

export function subtractTwoHours(timeHHMM: string): string {
  const match = timeHHMM.match(/^(\d{2}):(\d{2})$/);
  if (!match) return '07:00';
  const totalMins = parseInt(match[1], 10) * 60 + parseInt(match[2], 10);
  const adjusted = (totalMins - 120 + 24 * 60) % (24 * 60);
  const h = String(Math.floor(adjusted / 60)).padStart(2, '0');
  const m = String(adjusted % 60).padStart(2, '0');
  return `${h}:${m}`;
}

export function buildAndroidAlarmIntentUrl(
  preorder: Pick<Preorder, 'orderTime' | 'alarmTime' | 'address'>
): string {
  const match = preorder.alarmTime.match(/^(\d{2}):(\d{2})$/);
  const hour = match ? Math.min(23, Math.max(0, parseInt(match[1], 10))) : 7;
  const minute = match ? Math.min(59, Math.max(0, parseInt(match[2], 10))) : 0;
  const label = formatPreorderAlarmLabel(preorder);

  return (
    `intent://#Intent;` +
    `action=android.intent.action.SET_ALARM;` +
    `S.android.intent.extra.alarm.MESSAGE=${encodeURIComponent(label)};` +
    `i.android.intent.extra.alarm.HOUR=${hour};` +
    `i.android.intent.extra.alarm.MINUTES=${minute};` +
    `B.android.intent.extra.alarm.SKIP_UI=false;` +
    `end;`
  );
}

export function triggerDirectAlarm(
  preorder: Pick<Preorder, 'orderTime' | 'alarmTime' | 'address'>,
  lang: AppLanguage
): {
  isAndroid: boolean;
  attemptedIntent: boolean;
  intentUrl: string;
  label: string;
  manualCopyText: string;
  message: string;
} {
  const intentUrl = buildAndroidAlarmIntentUrl(preorder);
  const manualCopyText = formatManualAlarmCopyText(preorder);
  const label = formatPreorderAlarmLabel(preorder);
  const isAndroid = isAndroidDevice();

  let attemptedIntent = false;
  if (isAndroid) {
    try {
      const a = document.createElement('a');
      a.href = intentUrl;
      a.target = '_top';
      a.rel = 'noopener noreferrer';
      a.style.display = 'none';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      attemptedIntent = true;
    } catch {
      attemptedIntent = false;
    }
  }

  return {
    isAndroid,
    attemptedIntent,
    intentUrl,
    label,
    manualCopyText,
    message: isAndroid
      ? tr(
          lang,
          `Предзаказ сохранён · будильник ${preorder.alarmTime} («${label}»)`,
          `Precomandă salvată · alarmă ${preorder.alarmTime} («${label}»)`
        )
      : tr(
          lang,
          `Предзаказ сохранён (${preorder.alarmTime} — ${label})`,
          `Precomandă salvată (${preorder.alarmTime} — ${label})`
        ),
  };
}

