import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUpRight,
  Calendar,
  Check,
  Clock,
  Copy,
  MapPin,
  MessageSquare,
  Pencil,
  Tag,
  Trash2,
  X,
} from 'lucide-react';
import { AppLanguage, Preorder } from '../types/calculator';
import { copyTextToClipboard, formatPreorderLabel } from '../utils/alarm';
import { formatDateRU, getTodayLocalISO } from '../utils/calculations';
import { tr } from '../utils/i18n';
import { getSourceTagColor } from '../utils/sourceTagColors';
import { AddressAutocompleteInput } from './AddressAutocompleteInput';
import { SourceInputWithTags } from './SourceInputWithTags';
import { YandexMapsButton } from './YandexMapsButton';

interface PreordersViewProps {
  lang: AppLanguage;
  preorders: Preorder[];
  addressSuggestions: string[];
  onDeleteAddressSuggestion: (address: string) => void;
  onCommitAddress?: (address: string) => void;
  sourceTags: string[];
  onSavePreorder: (
    draft: Omit<Preorder, 'id' | 'createdAt'>,
    editingId?: string
  ) => Preorder;
  onDeletePreorder: (id: string) => void;
  onSendToCalculator: (preorder: Preorder) => void;
  onNotify: (message: string) => void;
}

interface SavedPreorderNotice {
  id: string;
  label: string;
  autoCopied: boolean;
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
  addressSuggestions,
  onDeleteAddressSuggestion,
  onCommitAddress,
  sourceTags,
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
  const [address, setAddress] = useState('');
  const [source, setSource] = useState('');
  const [comment, setComment] = useState('');

  const [savedNotice, setSavedNotice] = useState<SavedPreorderNotice | null>(
    null
  );
  const [copiedSavedBtn, setCopiedSavedBtn] = useState(false);
  const [copiedCardId, setCopiedCardId] = useState<string | null>(null);

  const noticeCardRef = useRef<HTMLDivElement | null>(null);
  const savedCopyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const cardCopyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (savedCopyTimerRef.current) clearTimeout(savedCopyTimerRef.current);
      if (cardCopyTimerRef.current) clearTimeout(cardCopyTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (savedNotice) {
      noticeCardRef.current?.scrollIntoView({
        behavior: 'smooth',
        block: 'nearest',
      });
    }
  }, [savedNotice]);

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
    setAddress('');
    setSource('');
    setComment('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!orderDate || !orderTime) return;

    const cleanAddr = address.trim();
    const cleanSource = source.trim();
    const cleanComment = comment.trim();

    const saved = onSavePreorder(
      {
        orderDate,
        orderTime,
        address: cleanAddr,
        ...(cleanSource ? { source: cleanSource } : {}),
        ...(cleanComment ? { comment: cleanComment } : {}),
      },
      editingId ?? undefined
    );

    const label = formatPreorderLabel(saved);
    const autoCopied = await copyTextToClipboard(label);

    setCopiedSavedBtn(false);
    setSavedNotice({
      id: saved.id,
      label,
      autoCopied,
    });

    onNotify(
      autoCopied
        ? tr(
            lang,
            'Предзаказ сохранён, метка скопирована',
            'Precomanda salvată, eticheta copiată'
          )
        : tr(lang, 'Предзаказ сохранён', 'Precomanda a fost salvată')
    );

    resetForm();
  };

  const handleCopySavedLabel = async () => {
    if (!savedNotice) return;
    const ok = await copyTextToClipboard(savedNotice.label);
    if (ok) {
      setCopiedSavedBtn(true);
      if (savedCopyTimerRef.current) clearTimeout(savedCopyTimerRef.current);
      savedCopyTimerRef.current = setTimeout(() => {
        setCopiedSavedBtn(false);
      }, 2000);
      onNotify(tr(lang, 'Скопировано', 'Copiat'));
    } else {
      onNotify(savedNotice.label);
    }
  };

  const handleCopyCardLabel = async (item: Preorder) => {
    const label = formatPreorderLabel(item);
    const ok = await copyTextToClipboard(label);
    if (ok) {
      setCopiedCardId(item.id);
      if (cardCopyTimerRef.current) clearTimeout(cardCopyTimerRef.current);
      cardCopyTimerRef.current = setTimeout(() => {
        setCopiedCardId(null);
      }, 2000);
      onNotify(tr(lang, 'Скопировано', 'Copiat'));
    } else {
      onNotify(label);
    }
  };

  const handleStartEdit = (item: Preorder) => {
    setEditingId(item.id);
    setOrderDate(item.orderDate);
    setOrderTime(item.orderTime);
    setAddress(item.address);
    setSource(item.source ?? '');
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
                <Clock className="h-5 w-5" />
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
                    'Запись заказа и готовая метка для часов',
                    'Înregistrare comandă și etichetă pentru ceas'
                  )}
                </p>
              </div>
            </div>
            {editingId && (
              <button
                type="button"
                onClick={resetForm}
                aria-label={tr(
                  lang,
                  'Отменить редактирование',
                  'Anulează editarea'
                )}
                className="flex h-9 w-9 items-center justify-center rounded-lg bg-white/10 text-slate-200 hover:bg-white/20"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          <form onSubmit={(e) => void handleSubmit(e)} className="p-4 space-y-3.5">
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
                  onChange={(e) => setOrderTime(e.target.value)}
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

            <div className="block space-y-1">
              <div className="flex flex-wrap items-center justify-between gap-1.5 min-h-[26px]">
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-slate-600">
                  <MapPin className="h-3.5 w-3.5 text-slate-400" />
                  {tr(lang, 'Адрес', 'Adresă')}
                </span>
                <YandexMapsButton address={address} lang={lang} />
              </div>
              <AddressAutocompleteInput
                lang={lang}
                value={address}
                onChange={setAddress}
                suggestions={addressSuggestions}
                onDeleteSuggestion={onDeleteAddressSuggestion}
                onCommitAddress={onCommitAddress}
                placeholder={tr(lang, 'Напр.: Дачия 50', 'Ex.: Dacia 50')}
                ariaLabel={tr(lang, 'Адрес', 'Adresă')}
                inputClassName={inputClass}
              />
            </div>

            <div className="block space-y-1">
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-slate-600">
                <Tag className="h-3.5 w-3.5 text-slate-400" />
                {tr(lang, 'От кого / источник', 'De la cine / sursă')}
              </span>
              <SourceInputWithTags
                lang={lang}
                value={source}
                onChange={setSource}
                sourceTags={sourceTags}
                placeholder={tr(
                  lang,
                  'Напр.: имя, диспетчер',
                  'Ex.: nume, dispecer'
                )}
                ariaLabel={tr(lang, 'От кого / источник', 'De la cine / sursă')}
                inputClassName={inputClass}
              />
            </div>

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

            <button
              type="submit"
              disabled={!orderDate || !orderTime}
              className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#0F172A] px-4 py-3 text-sm font-extrabold text-[#FACC15] transition-transform duration-100 active:scale-[0.98] hover:bg-slate-800 disabled:opacity-40"
            >
              <Check className="h-4 w-4 shrink-0" />
              <span>
                {editingId
                  ? tr(lang, 'Сохранить изменения', 'Salvează modificările')
                  : tr(lang, 'Сохранить предзаказ', 'Salvează precomanda')}
              </span>
            </button>
          </form>

          {savedNotice && (
            <div
              ref={noticeCardRef}
              role="status"
              className="mx-4 mb-4 rounded-xl border border-amber-400 bg-amber-50 p-3.5 space-y-2.5"
            >
              <div className="flex items-start justify-between gap-2">
                <p className="text-xs text-slate-800 leading-snug font-medium">
                  {tr(
                    lang,
                    'Предзаказ сохранён. Браузер не может напрямую открыть или запустить системные «Часы» — поставьте будильник вручную в приложении «Часы» на нужное время и вставьте метку.',
                    'Precomanda a fost salvată. Browserul nu poate deschide sau porni direct aplicația «Ceas» — setați alarma manual în aplicația «Ceas» la ora dorită și inserați eticheta.'
                  )}
                </p>
                <button
                  type="button"
                  onClick={() => setSavedNotice(null)}
                  aria-label={tr(lang, 'Закрыть уведомление', 'Închide mesajul')}
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-slate-500 hover:bg-amber-200/60 hover:text-slate-900"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-200 bg-white px-3 py-2">
                <span className="text-xs font-extrabold text-slate-900 break-words min-w-0">
                  {savedNotice.label}
                </span>
                {savedNotice.autoCopied && (
                  <span className="inline-flex items-center gap-1 rounded-md bg-emerald-100 px-1.5 py-0.5 text-[10px] font-bold text-emerald-800 shrink-0">
                    <Check className="h-3 w-3 shrink-0" />
                    <span>{tr(lang, 'Скопировано', 'Copiat')}</span>
                  </span>
                )}
              </div>

              <button
                type="button"
                onClick={() => void handleCopySavedLabel()}
                className="inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-lg bg-[#0F172A] px-3 py-2 text-xs font-bold text-[#FACC15] hover:bg-slate-800"
              >
                {copiedSavedBtn ? (
                  <Check className="h-4 w-4 text-emerald-400 shrink-0" />
                ) : (
                  <Copy className="h-4 w-4 shrink-0" />
                )}
                <span>
                  {copiedSavedBtn
                    ? tr(lang, 'Скопировано', 'Copiat')
                    : tr(lang, 'Скопировать метку', 'Copiază eticheta')}
                </span>
              </button>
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
                  'Заполните дату, время и детали заказа — предзаказ сохранится в списке',
                  'Completați data, ora și detaliile comenzii — precomanda va fi salvată în listă'
                )}
              </p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {sortedPreorders.map((item) => {
                const isToday = item.orderDate === todayISO;
                const isTomorrow = item.orderDate === tomorrowISO;
                const isPast = item.orderDate < todayISO;
                const label = formatPreorderLabel(item);
                const isCopied = copiedCardId === item.id;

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
                        {item.address.trim() && (
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                            <span className="text-sm font-bold text-slate-900 break-words">
                              {item.address}
                            </span>
                            <YandexMapsButton
                              address={item.address}
                              lang={lang}
                            />
                          </div>
                        )}
                        {item.source?.trim() &&
                          (() => {
                            const src = item.source.trim();
                            const color = getSourceTagColor(src);
                            return (
                              <div>
                                <span
                                  className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-bold ${color.badgeClass}`}
                                >
                                  <Tag
                                    className={`h-3 w-3 shrink-0 ${color.iconClass}`}
                                  />
                                  <span>{src}</span>
                                </span>
                              </div>
                            );
                          })()}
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
                            if (savedNotice?.id === item.id) {
                              setSavedNotice(null);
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
                        onClick={() => void handleCopyCardLabel(item)}
                        title={label}
                        className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-bold text-[#FACC15] hover:bg-slate-800"
                      >
                        {isCopied ? (
                          <Check className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
                        ) : (
                          <Copy className="h-3.5 w-3.5 shrink-0" />
                        )}
                        <span>
                          {isCopied
                            ? tr(lang, 'Скопировано', 'Copiat')
                            : tr(lang, 'Скопировать метку', 'Copiază eticheta')}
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
