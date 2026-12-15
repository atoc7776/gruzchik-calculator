import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  Calculator,
  CalendarDays,
  CheckCircle2,
  Cloud,
  CloudOff,
  Settings,
} from 'lucide-react';
import { CalculatorView } from './components/CalculatorView';
import { ErrorBoundary } from './components/ErrorBoundary';
import { EstimateModal } from './components/EstimateModal';
import { IncomeDiaryView } from './components/IncomeDiaryView';
import { OfflineIndicator } from './components/OfflineIndicator';
import { PWAInstallButton } from './components/PWAInstallButton';
import { SplashScreen } from './components/SplashScreen';
import { TariffSettingsModal } from './components/TariffSettingsModal';
import {
  auth,
  completeRedirectSignIn,
  isCloudSyncConfigured,
  signInWithGoogle,
  signOutUser,
} from './firebase';
import {
  AppLanguage,
  CalculatorState,
  IncomeEntry,
  TariffSettings,
} from './types/calculator';
import {
  buildIncomeEntryFromCalculator,
  calculateOrder,
  createInitialCalculatorState,
  DEFAULT_TARIFFS,
  formatDateRU,
  formatEstimateText,
  formatMoney,
} from './utils/calculations';
import { requestPersistentStorage } from './utils/backup';
import {
  pushEntryCreate,
  pushEntryDelete,
  pushEntryUpdate,
  pushImportedEntries,
  pushTariffs,
  subscribeUserEntries,
  syncOnSignIn,
} from './utils/cloudSync';
import { getCurrency, tr } from './utils/i18n';
import {
  loadIncomeEntries,
  loadLanguage,
  loadTariffs,
  saveIncomeEntries,
  saveLanguage,
  saveTariffs,
} from './utils/storage';

type ActiveTab = 'calculator' | 'income';

export default function App() {
  const [language, setLanguage] = useState<AppLanguage>(() => loadLanguage());
  const [activeTab, setActiveTab] = useState<ActiveTab>('calculator');
  const [tariffs, setTariffs] = useState<TariffSettings>(() => loadTariffs());
  const [calcState, setCalcState] = useState<CalculatorState>(() =>
    createInitialCalculatorState(loadTariffs())
  );
  const [incomeEntries, setIncomeEntries] = useState<IncomeEntry[]>(() =>
    loadIncomeEntries()
  );

  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [estimateModal, setEstimateModal] = useState<{
    isOpen: boolean;
    text: string;
    copied: boolean;
  }>({
    isOpen: false,
    text: '',
    copied: false,
  });
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [syncStatus, setSyncStatus] = useState<
    'idle' | 'syncing' | 'synced' | 'error'
  >('idle');

  const latestEntriesRef = useRef(incomeEntries);
  latestEntriesRef.current = incomeEntries;
  const latestTariffsRef = useRef(tariffs);
  latestTariffsRef.current = tariffs;
  const latestLangRef = useRef(language);
  latestLangRef.current = language;

  useEffect(() => {
    saveLanguage(language);
    if (typeof document !== 'undefined') {
      document.documentElement.lang = language;
      document.title =
        language === 'ro' ? 'Calcul Greu' : 'Тяжёлый подсчёт';
    }
  }, [language]);

  useEffect(() => {
    saveTariffs(tariffs);
  }, [tariffs]);

  useEffect(() => {
    saveIncomeEntries(incomeEntries);
  }, [incomeEntries]);

  useEffect(() => {
    requestPersistentStorage();
  }, []);

  useEffect(() => {
    if (!toastMessage) return;
    const timer = setTimeout(() => setToastMessage(null), 3000);
    return () => clearTimeout(timer);
  }, [toastMessage]);

  const runInitialCloudSync = useCallback(async (firebaseUser: User) => {
    setSyncStatus('syncing');
    try {
      const result = await syncOnSignIn(
        firebaseUser.uid,
        latestEntriesRef.current,
        latestTariffsRef.current
      );
      setIncomeEntries(result.mergedEntries);
      if (result.cloudTariffs) {
        setTariffs(result.cloudTariffs);
      }
      setSyncStatus('synced');
      if (result.downloadedCount > 0 || result.uploadedCount > 0) {
        const curLang = latestLangRef.current;
        setToastMessage(
          tr(
            curLang,
            `Синхронизировано с Google (в облако: ${result.uploadedCount}, с облака: ${result.downloadedCount})`,
            `Sincronizat cu Google (încărcat: ${result.uploadedCount}, descărcat: ${result.downloadedCount})`
          )
        );
      }
    } catch {
      setSyncStatus('error');
    }
  }, []);

  useEffect(() => {
    if (!auth || !isCloudSyncConfigured) {
      setAuthReady(true);
      return;
    }
    void completeRedirectSignIn();
    let unsubscribeSnapshot: (() => void) | null = null;
    const unsubscribeAuth = onAuthStateChanged(auth, async (firebaseUser) => {
      if (unsubscribeSnapshot) {
        unsubscribeSnapshot();
        unsubscribeSnapshot = null;
      }
      setUser(firebaseUser);
      setAuthReady(true);

      if (!firebaseUser) {
        setSyncStatus('idle');
        return;
      }

      await runInitialCloudSync(firebaseUser);

      unsubscribeSnapshot = subscribeUserEntries(
        firebaseUser.uid,
        (cloudEntries) => {
          setIncomeEntries(cloudEntries);
          setSyncStatus('synced');
        },
        () => {
          setSyncStatus('error');
        }
      );
    });

    return () => {
      unsubscribeAuth();
      if (unsubscribeSnapshot) unsubscribeSnapshot();
    };
  }, [runInitialCloudSync]);

  const handleSignInGoogle = async () => {
    setAuthError(null);
    try {
      const res = await signInWithGoogle();
      if (res !== 'redirect') {
        setToastMessage(
          tr(
            language,
            'Вход через Google выполнен',
            'Conectare Google reușită'
          )
        );
      }
    } catch (err) {
      const code =
        (err as { code?: string })?.code ||
        (err instanceof Error ? err.message : '');
      if (
        code === 'auth/popup-closed-by-user' ||
        code === 'auth/cancelled-popup-request'
      ) {
        return;
      }

      const host =
        typeof window !== 'undefined' ? window.location.hostname : '';
      let detailed = tr(
        language,
        'Не удалось войти через Google. Проверьте подключение к интернету.',
        'Nu s-a putut efectua conectarea cu Google. Verificați conexiunea.'
      );
      if (code === 'auth/unauthorized-domain') {
        detailed = tr(
          language,
          `Вход заблокирован для адреса «${host}». Откройте приложение по основной ссылке AI Studio или добавьте этот домен в Firebase Console → Authentication → Authorized domains.`,
          `Conectarea este blocată pentru domeniul «${host}». Deschideți linkul principal AI Studio sau adăugați domeniul în Firebase Console → Authentication → Authorized domains.`
        );
      } else if (code === 'auth/popup-blocked') {
        detailed = tr(
          language,
          'Браузер заблокировал всплывающее окно Google. Разрешите всплывающие окна в настройках браузера и попробуйте снова.',
          'Browserul a blocat fereastra pop-up Google. Permiteți pop-up-urile și încercați din nou.'
        );
      } else if (code === 'auth/operation-not-allowed') {
        detailed = tr(
          language,
          'Вход через Google отключён в настройках Firebase Authentication.',
          'Conectarea Google nu este activată în Firebase Authentication.'
        );
      } else if (code === 'auth/not-configured') {
        detailed = tr(
          language,
          'На этом адресе не задана конфигурация Firebase для облачной синхронизации.',
          'Configurația Firebase pentru sincronizare nu este setată pe acest site.'
        );
      } else if (code) {
        detailed = `${tr(
          language,
          'Ошибка входа через Google',
          'Eroare conectare Google'
        )}: ${code}`;
      }

      setAuthError(detailed);
      setToastMessage(detailed);
    }
  };

  const handleSignOutGoogle = async () => {
    try {
      await signOutUser();
      setToastMessage(
        tr(
          language,
          'Вы вышли из Google-аккаунта (локальные записи сохранены)',
          'V-ați deconectat de la Google (datele locale au fost păstrate)'
        )
      );
    } catch {
      setToastMessage(
        tr(language, 'Ошибка при выходе из аккаунта', 'Eroare la deconectare')
      );
    }
  };

  const handleManualSync = async () => {
    if (!user) return;
    await runInitialCloudSync(user);
    setToastMessage(
      tr(language, 'Синхронизация выполнена', 'Sincronizare finalizată')
    );
  };

  const calc = useMemo(
    () => calculateOrder(calcState, tariffs),
    [calcState, tariffs]
  );

  const currency = getCurrency(language);

  const handleResetCalculator = () => {
    setCalcState((prev) => ({
      ...createInitialCalculatorState(tariffs),
      selectedDate: prev.selectedDate,
    }));
  };

  const handleSaveTariffs = (next: TariffSettings) => {
    setTariffs(next);
    if (user) {
      setSyncStatus('syncing');
      pushTariffs(user.uid, next)
        .then(() => setSyncStatus('synced'))
        .catch(() => setSyncStatus('error'));
    }
    setToastMessage(tr(language, 'Тарифы обновлены', 'Tarifele au fost actualizate'));
  };

  const handleOpenEstimate = async () => {
    const text = formatEstimateText(calcState, calc, tariffs, language);
    let copied = false;
    try {
      await navigator.clipboard.writeText(text);
      copied = true;
    } catch {
      copied = false;
    }
    setEstimateModal({
      isOpen: true,
      text,
      copied,
    });
  };

  const handleSaveToIncome = () => {
    if (calc.myShareTotal <= 0) return;

    const draft = buildIncomeEntryFromCalculator(calcState, calc, language);
    const newEntry: IncomeEntry = {
      ...draft,
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      createdAt: new Date().toISOString(),
    };

    setIncomeEntries((prev) => [newEntry, ...prev]);
    if (user) {
      setSyncStatus('syncing');
      pushEntryCreate(user.uid, newEntry)
        .then(() => setSyncStatus('synced'))
        .catch(() => setSyncStatus('error'));
    }
    setToastMessage(
      tr(
        language,
        `Сохранено +${formatMoney(calc.myShareTotal)} ${currency} в мой доход за ${formatDateRU(
          calcState.selectedDate
        )}!`,
        `Salvat +${formatMoney(calc.myShareTotal)} ${currency} în venitul meu pentru ${formatDateRU(
          calcState.selectedDate
        )}!`
      )
    );
  };

  const handleAddManualEntry = (
    entry: Omit<IncomeEntry, 'id' | 'createdAt'>
  ) => {
    const newEntry: IncomeEntry = {
      ...entry,
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      createdAt: new Date().toISOString(),
    };
    setIncomeEntries((prev) => [newEntry, ...prev]);
    if (user) {
      setSyncStatus('syncing');
      pushEntryCreate(user.uid, newEntry)
        .then(() => setSyncStatus('synced'))
        .catch(() => setSyncStatus('error'));
    }
    setToastMessage(
      tr(
        language,
        `Добавлено +${formatMoney(entry.amount)} ${currency} за ${formatDateRU(entry.date)}`,
        `Adăugat +${formatMoney(entry.amount)} ${currency} pentru ${formatDateRU(entry.date)}`
      )
    );
  };

  const handleUpdateEntry = (updated: IncomeEntry) => {
    setIncomeEntries((prev) =>
      prev.map((item) => (item.id === updated.id ? updated : item))
    );
    if (user) {
      setSyncStatus('syncing');
      pushEntryUpdate(user.uid, updated)
        .then(() => setSyncStatus('synced'))
        .catch(() => setSyncStatus('error'));
    }
    setToastMessage(
      tr(language, 'Запись в дневнике обновлена', 'Înregistrarea din jurnal a fost actualizată')
    );
  };

  const handleDeleteEntry = (id: string) => {
    setIncomeEntries((prev) => prev.filter((item) => item.id !== id));
    if (user) {
      setSyncStatus('syncing');
      pushEntryDelete(user.uid, id)
        .then(() => setSyncStatus('synced'))
        .catch(() => setSyncStatus('error'));
    }
  };

  const handleImportBackup = (
    importedEntries: IncomeEntry[],
    importedTariffs: TariffSettings | undefined,
    mode: 'merge' | 'replace'
  ) => {
    const currentIds = incomeEntries.map((e) => e.id);
    if (mode === 'replace') {
      setIncomeEntries(importedEntries);
      if (importedTariffs) {
        setTariffs({ ...DEFAULT_TARIFFS, ...importedTariffs });
      }
      if (user) {
        setSyncStatus('syncing');
        pushImportedEntries(
          user.uid,
          importedEntries,
          'replace',
          currentIds,
          importedTariffs ? { ...DEFAULT_TARIFFS, ...importedTariffs } : undefined
        )
          .then(() => setSyncStatus('synced'))
          .catch(() => setSyncStatus('error'));
      }
      setToastMessage(
        tr(
          language,
          `Восстановлено записей: ${importedEntries.length}`,
          `Înregistrări restaurate: ${importedEntries.length}`
        )
      );
      return;
    }

    const existingIds = new Set(currentIds);
    const newOnes = importedEntries.filter((e) => !existingIds.has(e.id));
    setIncomeEntries((prev) => [...newOnes, ...prev]);
    if (importedTariffs) {
      setTariffs({ ...DEFAULT_TARIFFS, ...importedTariffs });
    }
    if (user) {
      setSyncStatus('syncing');
      pushImportedEntries(
        user.uid,
        newOnes,
        'merge',
        currentIds,
        importedTariffs ? { ...DEFAULT_TARIFFS, ...importedTariffs } : undefined
      )
        .then(() => setSyncStatus('synced'))
        .catch(() => setSyncStatus('error'));
    }
    setToastMessage(
      tr(
        language,
        'Данные из копии добавлены',
        'Datele din copie au fost adăugate'
      )
    );
  };

  return (
    <ErrorBoundary lang={language}>
    <div className="min-h-screen bg-[#F6F7F9] text-slate-900 flex flex-col">
      <SplashScreen lang={language} />
      <OfflineIndicator lang={language} />

      {/* Branded Graphite-Black & Yellow Industrial Header */}
      <header className="bg-[#0F172A] text-white">
        <div className="mx-auto flex min-h-[64px] max-w-6xl items-center justify-between gap-2 px-3 py-2.5 sm:gap-3 sm:px-6">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            <img
              src="/pwa-192x192.png"
              alt="Тяжёлый случай"
              className="h-10 w-10 shrink-0 rounded-xl object-cover border border-[#FACC15]/60 bg-[#13120e] shadow-xs"
            />
            <div className="min-w-0">
              <h1 className="text-lg sm:text-xl font-extrabold tracking-tight leading-none truncate">
                {language === 'ro' ? (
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
              </h1>
              <p className="mt-1 text-[11px] font-medium text-slate-400 leading-none truncate">
                {tr(
                  language,
                  'Тяжёлый случай • Калькулятор грузчиков',
                  'Caz Greu • Calculator hamali'
                )}
              </p>
            </div>
          </div>

          {/* Desktop Tab Switcher */}
          <nav
            aria-label={tr(language, 'Основные разделы', 'Secțiuni principale')}
            className="hidden lg:flex items-center gap-6"
          >
            <button
              type="button"
              onClick={() => setActiveTab('calculator')}
              className={`min-h-[44px] inline-flex items-center gap-2 border-b-2 px-1 text-sm font-bold transition-colors whitespace-nowrap shrink-0 ${
                activeTab === 'calculator'
                  ? 'border-[#FACC15] text-[#FACC15]'
                  : 'border-transparent text-slate-300 hover:text-white'
              }`}
            >
              <Calculator className="h-4 w-4" />
              <span>{tr(language, 'Калькулятор', 'Calculator')}</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('income')}
              className={`min-h-[44px] inline-flex items-center gap-2 border-b-2 px-1 text-sm font-bold transition-colors whitespace-nowrap shrink-0 ${
                activeTab === 'income'
                  ? 'border-[#FACC15] text-[#FACC15]'
                  : 'border-transparent text-slate-300 hover:text-white'
              }`}
            >
              <CalendarDays className="h-4 w-4" />
              <span>{tr(language, 'Мой доход', 'Venitul meu')}</span>
            </button>
          </nav>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <PWAInstallButton lang={language} />

            {/* Compact Google Cloud Sync Button */}
            {authReady && isCloudSyncConfigured && (
              <button
                type="button"
                onClick={() => {
                  if (user) {
                    setActiveTab('income');
                  } else {
                    void handleSignInGoogle();
                  }
                }}
                aria-label={
                  user
                    ? tr(
                        language,
                        `Google синхронизация: ${user.email || ''}`,
                        `Sincronizare Google: ${user.email || ''}`
                      )
                    : tr(
                        language,
                        'Войти через Google для синхронизации',
                        'Conectare Google pentru sincronizare'
                      )
                }
                title={
                  user
                    ? tr(
                        language,
                        `Синхронизация: ${user.email || 'Google'}`,
                        `Sincronizat: ${user.email || 'Google'}`
                      )
                    : tr(
                        language,
                        'Войти через Google',
                        'Conectare cu Google'
                      )
                }
                className={`inline-flex h-11 w-11 items-center justify-center rounded-xl border transition-colors shrink-0 ${
                  user
                    ? syncStatus === 'error'
                      ? 'border-red-400/50 bg-red-500/20 text-red-300'
                      : 'border-emerald-400/50 bg-emerald-500/20 text-emerald-300 hover:bg-emerald-500/30'
                    : 'border-white/15 bg-white/10 text-slate-300 hover:bg-white/20 hover:text-white'
                }`}
              >
                {user ? (
                  <Cloud className="h-5 w-5" />
                ) : (
                  <CloudOff className="h-5 w-5" />
                )}
              </button>
            )}

            {/* Compact RU | RO Language Switcher */}
            <div
              role="group"
              aria-label={tr(language, 'Язык интерфейса', 'Limba interfeței')}
              className="inline-flex items-center rounded-xl border border-white/15 bg-white/10 p-0.5 shrink-0"
            >
              <button
                type="button"
                onClick={() => setLanguage('ru')}
                aria-pressed={language === 'ru'}
                className={`min-h-[38px] px-2 sm:px-2.5 rounded-[10px] text-[11px] sm:text-xs font-extrabold tracking-wide transition-colors ${
                  language === 'ru'
                    ? 'bg-[#FACC15] text-slate-950 shadow-xs'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                RU
              </button>
              <button
                type="button"
                onClick={() => setLanguage('ro')}
                aria-pressed={language === 'ro'}
                className={`min-h-[38px] px-2 sm:px-2.5 rounded-[10px] text-[11px] sm:text-xs font-extrabold tracking-wide transition-colors ${
                  language === 'ro'
                    ? 'bg-[#FACC15] text-slate-950 shadow-xs'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                RO
              </button>
            </div>

            <button
              type="button"
              onClick={() => setIsSettingsOpen(true)}
              aria-label={tr(language, 'Настройки тарифов', 'Setări tarife')}
              title={tr(language, 'Настройки тарифов', 'Setări tarife')}
              className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-white/15 bg-white/10 text-white transition-colors hover:bg-white/20 shrink-0"
            >
              <Settings className="h-5 w-5 text-white" />
            </button>
          </div>
        </div>

        {/* Diagonal black-and-yellow hazard stripe */}
        <div className="h-1 w-full hazard-stripe" aria-hidden="true" />
      </header>

      {/* Main Content */}
      <main className="flex-1">
        {activeTab === 'calculator' ? (
          <CalculatorView
            lang={language}
            state={calcState}
            calc={calc}
            tariffs={tariffs}
            onChange={setCalcState}
            onReset={handleResetCalculator}
            onOpenEstimate={handleOpenEstimate}
            onSaveToIncome={handleSaveToIncome}
          />
        ) : (
          <IncomeDiaryView
            lang={language}
            entries={incomeEntries}
            tariffs={tariffs}
            user={user}
            authReady={authReady}
            authError={authError}
            syncStatus={syncStatus}
            onSignInGoogle={handleSignInGoogle}
            onSignOutGoogle={handleSignOutGoogle}
            onManualSync={handleManualSync}
            onAddEntry={handleAddManualEntry}
            onUpdateEntry={handleUpdateEntry}
            onDeleteEntry={handleDeleteEntry}
            onImportBackup={handleImportBackup}
            onNotify={(msg) => setToastMessage(msg)}
          />
        )}
      </main>

      {/* Mobile Bottom Navigation (2 tabs) */}
      <nav
        aria-label={tr(language, 'Нижняя навигация', 'Navigare inferioară')}
        className="fixed bottom-0 left-0 right-0 z-40 h-[56px] border-t border-slate-200 bg-white lg:hidden pb-safe"
      >
        <div className="mx-auto grid h-full max-w-xl grid-cols-2">
          <button
            type="button"
            onClick={() => setActiveTab('calculator')}
            className={`flex flex-col items-center justify-center gap-0.5 transition-colors ${
              activeTab === 'calculator'
                ? 'text-slate-900 font-bold'
                : 'text-slate-500 font-medium'
            }`}
          >
            <Calculator
              className={`h-5 w-5 ${
                activeTab === 'calculator' ? 'text-amber-600' : 'text-slate-400'
              }`}
            />
            <span className="text-[11px] leading-none">
              {tr(language, 'Калькулятор', 'Calculator')}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('income')}
            className={`flex flex-col items-center justify-center gap-0.5 transition-colors ${
              activeTab === 'income'
                ? 'text-slate-900 font-bold'
                : 'text-slate-500 font-medium'
            }`}
          >
            <CalendarDays
              className={`h-5 w-5 ${
                activeTab === 'income' ? 'text-amber-600' : 'text-slate-400'
              }`}
            />
            <span className="text-[11px] leading-none">
              {tr(language, 'Мой доход', 'Venitul meu')}
            </span>
          </button>
        </div>
      </nav>

      {/* Toast Notification */}
      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="fixed top-16 left-1/2 z-50 -translate-x-1/2 flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-3 text-xs sm:text-sm font-semibold text-white shadow-xl max-w-[92vw]"
        >
          <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
          <span className="truncate">{toastMessage}</span>
        </div>
      )}

      {/* Modals */}
      <TariffSettingsModal
        lang={language}
        isOpen={isSettingsOpen}
        tariffs={tariffs}
        onClose={() => setIsSettingsOpen(false)}
        onSave={handleSaveTariffs}
      />

      <EstimateModal
        lang={language}
        isOpen={estimateModal.isOpen}
        estimateText={estimateModal.text}
        initialCopied={estimateModal.copied}
        onClose={() =>
          setEstimateModal((prev) => ({ ...prev, isOpen: false }))
        }
      />
    </div>
    </ErrorBoundary>
  );
}
