import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlarmClock,
  ArrowUpRight,
  Calendar,
  Check,
  Clock,
  Copy,
  ExternalLink,
  MapPin,
  MessageSquare,
  Pencil,
  Trash2,
  X,
} from 'lucide-react';
import { AppLanguage, Preorder } from '../types/calculator';
import {
  formatPreorderAlarmLabel,
  subtractTwoHours,
  triggerDirectAlarm,
} from '../utils/alarm';
import { formatDateRU, getTodayLocalISO } from '../utils/calculations';
import { tr } from '../utils/i18n';

interface PreordersViewProps {
  lang: AppLanguage;
  preorders: Preorder[];
  onSavePreorder: (
    draft: Omit<Preorder, 'id' | 'createdAt'>,
    editingId?: string
  ) => Preorder;
  onDeletePreorder: (id: string) => void;
  onSendToCalculator: (preorder: Preorder) => void;
  onNotify: (message: string) => void;
}

interface AlarmFallbackState {
  preorder: Preorder;
  intentUrl: string;
  label: string;
  manualCopyText: string;
  isAndroid: boolean;
}

function getTomorrowISO(): string {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export const PreordersView: React.FC<PreordersViewProps> = ({
  lang,
  preorders,
  onSavePreorder,
  onDeletePreorder,
  onSendToCalculator,
  onNotify,
}) => {
  const todayISO = getTodayLocalISO();
  const tomorrowISO = getTomorrowISO();

  const [editingId, setEditingId] = useState<string | null>(null);
  const [orderDate, setOrderDate] = useState(tomorrowISO);
  const [orderTime, setOrderTime] = useState('09:00');
  const [alarmTime, setAlarmTime] = useState('07:00');
  const [alarmManuallyEdited, setAlarmManuallyEdited] = useState(false);
  const [address, setAddress] = useState('');
  const [comment, setComment] = useState('');
  const [alarmFallback, setAlarmFallback] = useState<AlarmFallbackState | null>(
    null
  );
  const [copiedFallback, setCopiedFallback] = useState<'full' | 'label' | null>(
    null
  );

  const cleanupFallbackWatchRef = useRef<(() => void) | null>(null);
  const fallbackCardRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    return () => {
      cleanupFallbackWatchRef.current?.();
    };
  }, []);

  useEffect(() => {
    if (alarmFallback) {
      fallbackCardRef.current?.scrollIntoView({
        behavior: 'smooth',
        block: 'nearest',
      });
    }
  }, [alarmFallback]);

  const sortedPreorders = useMemo(
    () =>
      [...preorders].sort((a, b) => {
        const byDate = a.orderDate.localeCompare(b.orderDate);
        if (byDate !== 0) return byDate;
        const byTime = a.orderTime.localeCompare(b.orderTime);
        if (byTime !== 0) return byTime;
        return a.createdAt.localeCompare(b.createdAt);
      }),
    [preorders]
  );

  const resetForm = () => {
    setEditingId(null);
    setOrderDate(tomorrowISO);
    setOrderTime('09:00');
    setAlarmTime('07:00');
    setAlarmManuallyEdited(false);
    setAddress('');
    setComment('');
  };

  const handleOrderTimeChange = (nextTime: string) => {
    setOrderTime(nextTime);
    if (!alarmManuallyEdited && !editingId) {
      setAlarmTime(subtractTwoHours(nextTime));
    }
  };

  const launchAlarmForPreorder = (saved: Preorder) => {
    cleanupFallbackWatchRef.current?.();
    setCopiedFallback(null);

    const alarmRes = triggerDirectAlarm(saved, lang);
    onNotify(alarmRes.message);

    const nextFallback: AlarmFallbackState = {
      preorder: saved,
      intentUrl: alarmRes.intentUrl,
      label: alarmRes.label,
      manualCopyText: alarmRes.manualCopyText,
      isAndroid: alarmRes.isAndroid,
    };

    if (!alarmRes.attemptedIntent) {
      setAlarmFallback(nextFallback);
      return;
    }

    // If Android Clock opened cleanly, page blurs / becomes hidden within ~700ms.
    // Chrome blocks non-BROWSABLE system Clock intents on most Android devices,
    // so show the quick copy + retry card whenever the page stays active.
    let leftPage = false;
    const onSwitchAway = () => {
      if (document.visibilityState === 'hidden' || !document.hasFocus()) {
        leftPage = true;
        cleanup();
      }
    };
    const timer = window.setTimeout(() => {
      cleanup();
      if (!leftPage && document.visibilityState !== 'hidden') {
        setAlarmFallback(nextFallback);
      }
    }, 700);

    const cleanup = () => {
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', onSwitchAway);
      window.removeEventListener('pagehide', onSwitchAway);
      window.removeEventListener('blur', onSwitchAway);
      cleanupFallbackWatchRef.current = null;
    };

    document.addEventListener('visibilitychange', onSwitchAway);
    window.addEventListener('pagehide', onSwitchAway);
    window.addEventListener('blur', onSwitchAway);
    cleanupFallbackWatchRef.current = cleanup;
    setAlarmFallback(null);
  };

  const handleCopyFallbackText = async (kind: 'full' | 'label') => {
    if (!alarmFallback) return;
    const text =
      kind === 'label' ? alarmFallback.label : alarmFallback.manualCopyText;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedFallback(kind);
      onNotify(
        tr(lang, `Скопировано: ${text}`, `Copiat: ${text}`)
      );
      window.setTimeout(() => setCopiedFallback(null), 2000);
    } catch {
      onNotify(text);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanAddr = address.trim();
    if (!cleanAddr || !orderDate || !orderTime || !alarmTime) return;

    const cleanComment = comment.trim();
    // 1. Save preorder first
    const saved = onSavePreorder(
      {
        orderDate,
        orderTime,
        alarmTime,
        address: cleanAddr,
        ...(cleanComment ? { comment: cleanComment } : {}),
      },
      editingId ?? undefined
    );

    // 2. Immediately launch Android SET_ALARM intent (and watch for browser block)
    launchAlarmForPreorder(saved);
    resetForm();
  };

  const handleStartEdit = (item: Preorder) => {
    setEditingId(item.id);
    setOrderDate(item.orderDate);
    setOrderTime(item.orderTime);
    setAlarmTime(item.alarmTime);
    setAlarmManuallyEdited(true);
    setAddress(item.address);
    setComment(item.comment ?? '');
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const inputClass =
    'h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm font-medium text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:bg-white focus:outline-none';

  return (
    <div className="mx-auto max-w-6xl px-3 sm:px-6 pt-4 pb-24 lg:pb-12 space-y-5">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Form Card */}
        <section className="lg:col-span-5 rounded-2xl border-2 border-slate-900 bg-white overflow-hidden shadow-xs">
          <div className="flex items-center justify-between gap-2 border-b border-slate-200 bg-[#0F172A] px-4 py-3 text-white">
            <div className="flex items-center gap-2.5">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#FACC15] text-slate-950">
                <AlarmClock className="h-5 w-5" />
              </span>
              <div>
                <h2 className="text-base font-extrabold leading-tight">
                  {editingId
                    ? tr(lang, 'Изменить предзаказ', 'Editează precomanda')
                    : tr(lang, 'Новый предзаказ', 'Precomandă nouă')}
                </h2>
                <p className="text-[11px] text-slate-300">
                  {tr(
                    lang,
                    'Сохранение и запуск будильника в 1 нажатие',
                    'Salvare și setare alarmă dintr-o atingere'
                  )}
                </p>
              </div>
            </div>
            {editingId && (
              <button
                type="button"
                onClick={resetForm}
                aria-label={tr(lang, 'Отменить редактирование', 'Anulează editarea')}
                className="flex h-9 w-9 items-center justify-center rounded-lg bg-white/10 text-slate-200 hover:bg-white/20"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          <form onSubmit={handleSubmit} className="p-4 space-y-3.5">
            <div className="grid grid-cols-2 gap-3">
              <label className="block space-y-1">
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-slate-600">
                  <Calendar className="h-3.5 w-3.5 text-slate-400" />
                  {tr(lang, 'Дата заказа', 'Data comenzii')}
                </span>
                <input
                  type="date"
                  required
                  value={orderDate}
                  onChange={(e) => setOrderDate(e.target.value)}
                  className={inputClass}
                />
              </label>

              <label className="block space-y-1">
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-slate-600">
                  <Clock className="h-3.5 w-3.5 text-slate-400" />
                  {tr(lang, 'Время начала', 'Ora începerii')}
                </span>
                <input
                  type="time"
                  required
                  value={orderTime}
                  onChange={(e) => handleOrderTimeChange(e.target.value)}
                  className={`${inputClass} font-mono font-bold`}
                />
              </label>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setOrderDate(todayISO)}
                className={`rounded-lg px-2.5 py-1 text-xs font-semibold border transition-colors ${
                  orderDate === todayISO
                    ? 'border-slate-900 bg-slate-900 text-[#FACC15]'
                    : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100'
                }`}
              >
                {tr(lang, 'Сегодня', 'Azi')}
              </button>
              <button
                type="button"
                onClick={() => setOrderDate(tomorrowISO)}
                className={`rounded-lg px-2.5 py-1 text-xs font-semibold border transition-colors ${
                  orderDate === tomorrowISO
                    ? 'border-slate-900 bg-slate-900 text-[#FACC15]'
                    : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100'
                }`}
              >
                {tr(lang, 'Завтра', 'Mâine')}
              </button>
            </div>

            <label className="block space-y-1">
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-slate-600">
                <MapPin className="h-3.5 w-3.5 text-slate-400" />
                {tr(lang, 'Адрес', 'Adresă')}
              </span>
              <input
                type="text"
                required
                maxLength={300}
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder={tr(lang, 'Напр.: Дачия 50', 'Ex.: Dacia 50')}
                className={inputClass}
              />
            </label>

            <label className="block space-y-1">
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-slate-600">
                <MessageSquare className="h-3.5 w-3.5 text-slate-400" />
                {tr(
                  lang,
                  'Комментарий (груз, этажи, контакт)',
                  'Comentariu (marfă, etaje, contact)'
                )}
              </span>
              <textarea
                rows={2}
                maxLength={500}
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                placeholder={tr(
                  lang,
                  'Напр.: 5-й эт. без лифта, шкаф + диван, 069...',
                  'Ex.: et. 5 fără lift, dulap + canapea, 069...'
                )}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:bg-white focus:outline-none resize-none"
              />
            </label>

            <div className="rounded-xl border border-amber-300 bg-orange-50/75 p-3 space-y-1.5">
              <label className="flex items-center justify-between gap-3">
                <div>
                  <div className="inline-flex items-center gap-1.5 text-xs font-extrabold text-slate-900">
                    <AlarmClock className="h-4 w-4 text-amber-700" />
                    <span>
                      {tr(
                        lang,
                        'Время сигнала / подъёма',
                        'Ora alarmei / trezire'
                      )}
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-600">
                    {tr(
                      lang,
                      `Подпись: ${orderTime || '--:--'} — ${address.trim() || '...'}`,
                      `Etichetă: ${orderTime || '--:--'} — ${address.trim() || '...'}`
                    )}
                  </div>
                </div>
                <input
                  type="time"
                  required
                  value={alarmTime}
                  onChange={(e) => {
                    setAlarmTime(e.target.value);
                    setAlarmManuallyEdited(true);
                  }}
                  className="h-11 w-28 rounded-xl border border-amber-300 bg-white px-2.5 font-mono text-base font-extrabold text-slate-900 focus:border-slate-900 focus:outline-none shrink-0"
                />
              </label>
            </div>

            <button
              type="submit"
              disabled={!address.trim()}
              className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#0F172A] px-4 py-3 text-sm font-extrabold text-[#FACC15] transition-transform duration-100 active:scale-[0.98] hover:bg-slate-800 disabled:opacity-40"
            >
              <AlarmClock className="h-4 w-4 shrink-0" />
              <span>
                {editingId
                  ? tr(
                      lang,
                      'Сохранить и обновить будильник',
                      'Salvează și actualizează alarma'
                    )
                  : tr(
                      lang,
                      'Сохранить и поставить будильник',
                      'Salvează și setează alarma'
                    )}
              </span>
            </button>
          </form>

          {alarmFallback && (
            <div
              ref={fallbackCardRef}
              role="status"
              className="mx-4 mb-4 rounded-xl border border-amber-400 bg-amber-50 p-3.5 space-y-2.5"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="space-y-1 min-w-0">
                  <div className="text-xs font-extrabold text-slate-900">
                    {alarmFallback.isAndroid
                      ? tr(
                          lang,
                          'Браузер заблокировал переход в «Часы»',
                          'Browserul a blocat deschiderea aplicației «Ceas»'
                        )
                      : tr(
                          lang,
                          'Быстрая установка будильника',
                          'Setare rapidă a alarmei'
                        )}
                  </div>
                  <p className="text-xs text-slate-700 leading-snug">
                    {alarmFallback.isAndroid
                      ? tr(
                          lang,
                          'Предзаказ сохранён. Android запрещает браузерам и веб-приложениям напрямую запускать системные «Часы» (если не установлено стороннее приложение будильника). Скопируйте время и подпись и поставьте будильник в «Часах» за 2 секунды:',
                          'Precomanda este salvată. Android restricționează lansarea directă a aplicației «Ceas» din browser/PWA. Copiați ora și eticheta și setați alarma în «Ceas»:'
                        )
                      : tr(
                          lang,
                          'Предзаказ сохранён. Автозапуск будильника работает не на всех устройствах — скопируйте время и адрес для быстрой установки вручную:',
                          'Precomanda este salvată. Copiați ora și adresa pentru a seta alarma rapid manual:'
                        )}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setAlarmFallback(null)}
                  aria-label={tr(lang, 'Закрыть подсказку', 'Închide mesajul')}
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-slate-500 hover:bg-amber-200/60 hover:text-slate-900"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="flex items-center justify-between gap-2 rounded-lg border border-amber-200 bg-white px-3 py-2">
                <span className="font-mono text-base font-extrabold text-slate-900 shrink-0">
                  {alarmFallback.preorder.alarmTime}
                </span>
                <span className="text-xs font-semibold text-slate-700 text-right break-words min-w-0">
                  {alarmFallback.label}
                </span>
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => void handleCopyFallbackText('full')}
                  className="inline-flex min-h-[40px] flex-1 min-w-[160px] items-center justify-center gap-1.5 rounded-lg bg-[#0F172A] px-3 py-2 text-xs font-bold text-[#FACC15] hover:bg-slate-800"
                >
                  {copiedFallback === 'full' ? (
                    <Check className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
                  ) : (
                    <Copy className="h-3.5 w-3.5 shrink-0" />
                  )}
                  <span>
                    {copiedFallback === 'full'
                      ? tr(lang, 'Скопировано!', 'Copiat!')
                      : tr(
                          lang,
                          'Скопировать время и адрес',
                          'Copiază ora și adresa'
                        )}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => void handleCopyFallbackText('label')}
                  className="inline-flex min-h-[40px] flex-1 min-w-[140px] items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-900 hover:bg-slate-100"
                >
                  {copiedFallback === 'label' ? (
                    <Check className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                  ) : (
                    <Copy className="h-3.5 w-3.5 text-slate-600 shrink-0" />
                  )}
                  <span>
                    {copiedFallback === 'label'
                      ? tr(lang, 'Метка скопирована!', 'Etichetă copiată!')
                      : tr(
                          lang,
                          'Копировать метку',
                          'Copiază eticheta'
                        )}
                  </span>
                </button>

                {alarmFallback.isAndroid && (
                  <a
                    href={alarmFallback.intentUrl}
                    target="_top"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-[38px] w-full items-center justify-center gap-1.5 rounded-lg border border-amber-300 bg-white/80 px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-white"
                  >
                    <ExternalLink className="h-3.5 w-3.5 shrink-0" />
                    <span>{tr(lang, 'Открыть будильник', 'Deschide alarma')}</span>
                  </a>
                )}
              </div>
            </div>
          )}
        </section>

        {/* List Card */}
        <section className="lg:col-span-7 rounded-2xl border border-slate-200 bg-white p-4 space-y-3">
          <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-3">
            <div>
              <h3 className="text-base font-bold text-slate-900">
                {tr(lang, 'Запланированные предзаказы', 'Precomenzi programate')}
              </h3>
              <p className="text-xs text-slate-500">
                {tr(
                  lang,
                  'Сортировка по ближайшей дате и времени',
                  'Sortate după cea mai apropiată dată și oră'
                )}
              </p>
            </div>
            <span className="rounded-lg bg-slate-100 px-2.5 py-1 font-mono text-xs font-bold text-slate-700">
              {sortedPreorders.length}
            </span>
          </div>

          {sortedPreorders.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-200 py-10 px-4 text-center space-y-1">
              <p className="text-sm font-semibold text-slate-600">
                {tr(
                  lang,
                  'Пока нет сохранённых предзаказов',
                  'Nu există încă precomenzi salvate'
                )}
              </p>
              <p className="text-xs text-slate-400">
                {tr(
                  lang,
                  'Заполните форму слева и сразу поставьте будильник на нужный час',
                  'Completați formularul și setați alarma pentru ora dorită'
                )}
              </p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {sortedPreorders.map((item) => {
                const isToday = item.orderDate === todayISO;
                const isTomorrow = item.orderDate === tomorrowISO;
                const isPast = item.orderDate < todayISO;
                const label = formatPreorderAlarmLabel(item);

                return (
                  <article
                    key={item.id}
                    className={`rounded-xl border p-3.5 space-y-2.5 transition-colors ${
                      isToday
                        ? 'border-amber-400 bg-orange-50/55'
                        : isPast
                          ? 'border-slate-200 bg-slate-50/60 opacity-80'
                          : 'border-slate-200 bg-white'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-mono text-xs font-extrabold text-slate-900">
                            {formatDateRU(item.orderDate)} · {item.orderTime}
                          </span>
                          {isToday && (
                            <span className="rounded-md bg-[#FACC15] px-1.5 py-0.5 text-[10px] font-extrabold uppercase text-slate-950">
                              {tr(lang, 'Сегодня', 'Azi')}
                            </span>
                          )}
                          {isTomorrow && (
                            <span className="rounded-md bg-emerald-100 px-1.5 py-0.5 text-[10px] font-extrabold uppercase text-emerald-800">
                              {tr(lang, 'Завтра', 'Mâine')}
                            </span>
                          )}
                        </div>
                        <div className="text-sm font-bold text-slate-900 break-words">
                          {item.address}
                        </div>
                        {item.comment && (
                          <div className="text-xs text-slate-600 break-words">
                            {item.comment}
                          </div>
                        )}
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleStartEdit(item)}
                          aria-label={tr(lang, 'Редактировать', 'Editează')}
                          className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                        >
                          <Pencil className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            if (editingId === item.id) resetForm();
                            if (alarmFallback?.preorder.id === item.id) {
                              setAlarmFallback(null);
                            }
                            onDeletePreorder(item.id);
                          }}
                          aria-label={tr(lang, 'Удалить', 'Șterge')}
                          className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-500 hover:bg-red-50 hover:text-red-700"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-slate-200/70">
                      <button
                        type="button"
                        onClick={() => launchAlarmForPreorder(item)}
                        title={label}
                        className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-bold text-[#FACC15] hover:bg-slate-800"
                      >
                        <AlarmClock className="h-3.5 w-3.5 shrink-0" />
                        <span>
                          {tr(lang, 'Будильник', 'Alarmă')} {item.alarmTime}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => onSendToCalculator(item)}
                        className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-emerald-600/30 bg-emerald-50 px-3 py-1.5 text-xs font-bold text-emerald-800 hover:bg-emerald-100"
                      >
                        <span>
                          {tr(lang, 'В калькулятор', 'În calculator')}
                        </span>
                        <ArrowUpRight className="h-3.5 w-3.5 shrink-0" />
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
