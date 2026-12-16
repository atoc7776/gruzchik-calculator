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

export function subtractTwoHours(timeHHMM: string): string {
  const match = timeHHMM.match(/^(\d{2}):(\d{2})$/);
  if (!match) return '07:00';
  const totalMins = parseInt(match[1], 10) * 60 + parseInt(match[2], 10);
  const adjusted = (totalMins - 120 + 24 * 60) % (24 * 60);
  const h = String(Math.floor(adjusted / 60)).padStart(2, '0');
  const m = String(adjusted % 60).padStart(2, '0');
  return `${h}:${m}`;
}

export function triggerDirectAlarm(
  preorder: Pick<Preorder, 'orderTime' | 'alarmTime' | 'address'>,
  lang: AppLanguage
): { androidLaunched: boolean; message: string } {
  const match = preorder.alarmTime.match(/^(\d{2}):(\d{2})$/);
  const hour = match ? Math.min(23, Math.max(0, parseInt(match[1], 10))) : 7;
  const minute = match ? Math.min(59, Math.max(0, parseInt(match[2], 10))) : 0;
  const label = formatPreorderAlarmLabel(preorder);

  try {
    if (
      typeof Notification !== 'undefined' &&
      Notification.permission === 'default'
    ) {
      void Notification.requestPermission();
    }
  } catch {
    // Ignore unsupported Notification APIs
  }

  if (isAndroidDevice()) {
    const intentUrl =
      `intent:#Intent;` +
      `action=android.intent.action.SET_ALARM;` +
      `S.android.intent.extra.alarm.MESSAGE=${encodeURIComponent(label)};` +
      `i.android.intent.extra.alarm.HOUR=${hour};` +
      `i.android.intent.extra.alarm.MINUTES=${minute};` +
      `B.android.intent.extra.alarm.SKIP_UI=false;` +
      `end`;
    try {
      const a = document.createElement('a');
      a.href = intentUrl;
      a.style.display = 'none';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    } catch {
      // Fallback gracefully to in-app alarm reminder
    }

    return {
      androidLaunched: true,
      message: tr(
        lang,
        `Будильник на ${preorder.alarmTime} («${label}») отправлен в приложение Часы`,
        `Alarma la ${preorder.alarmTime} («${label}») a fost deschisă în Ceas`
      ),
    };
  }

  return {
    androidLaunched: false,
    message: tr(
      lang,
      `Предзаказ сохранён! Сигнал на ${preorder.alarmTime} («${label}») активен в приложении (системный будильник по кнопке доступен на Android)`,
      `Precomanda salvată! Alarma la ${preorder.alarmTime} («${label}») este activă în aplicație (alarma de sistem funcționează pe Android)`
    ),
  };
}

export function playAlarmChime(): void {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const notes = [880, 1174.66, 880, 1174.66];
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      const start = ctx.currentTime + idx * 0.22;
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.exponentialRampToValueAtTime(0.22, start + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.19);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.2);
    });
    setTimeout(() => {
      void ctx.close();
    }, 1500);
  } catch {
    // Audio playback may be blocked prior to gesture
  }
}
