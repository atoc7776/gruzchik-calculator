import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  AlertTriangle,
  Calculator,
  CalendarDays,
  CheckCircle2,
  Clock,
  Cloud,
  CloudOff,
  Loader2,
  Settings,
  X,
} from 'lucide-react';
import { CalculatorView } from './components/CalculatorView';
import { ErrorBoundary } from './components/ErrorBoundary';
import { EstimateModal } from './components/EstimateModal';
import { IncomeDiaryView } from './components/IncomeDiaryView';
import { OfflineIndicator } from './components/OfflineIndicator';
import { PreordersView } from './components/PreordersView';
import { PWAInstallButton } from './components/PWAInstallButton';
import { SyncConflictModal } from './components/SyncConflictModal';
import { TariffSettingsModal } from './components/TariffSettingsModal';
import {
  auth,
  completeRedirectSignIn,
  extractFirebaseErrorCodeAndMessage,
  isCloudSyncConfigured,
  signInWithGoogle,
  signOutUser,
} from './firebase';
import {
  AppLanguage,
  CalculatorState,
  IncomeEntry,
  Preorder,
  ShiftTimerState,
  TariffSettings,
} from './types/calculator';
import {
  incrementNewEntriesSinceBackup,
  loadBackupSnoozeAt,
  loadNewEntriesSinceBackup,
  requestPersistentStorage,
  resetNewEntriesSinceBackup,
  snoozeBackupReminder,
} from './utils/backup';
import {
  buildIncomeEntryFromCalculator,
  calculateOrder,
  createInitialCalculatorState,
  DEFAULT_TARIFFS,
  formatDateRU,
  formatEstimateText,
  formatMoney,
  getTodayLocalISO,
} from './utils/calculations';
import {
  buildAddressSuggestions,
  normalizeAddressKey,
} from './utils/addressSuggestions';
import {
  analyzeSyncState,
  executeSyncResolution,
  fetchCloudState,
  pushCustomAddresses,
  pushEntryCreate,
  pushEntryDelete,
  pushEntryUpdate,
  pushImportedEntries,
  pushImportedPreorders,
  pushPreorderCreate,
  pushPreorderDelete,
  pushPreorderUpdate,
  pushSourceTags,
  pushSuppressedAddresses,
  pushTariffs,
  sortPreorders,
  subscribeUserEntries,
  subscribeUserPreorders,
  subscribeUserProfile,
  type CloudStateSnapshot,
  type LocalSyncState,
  type SyncAnalysisResult,
  type SyncResolutionChoice,
} from './utils/cloudSync';
import {
  DEFAULT_CHISINAU_STREETS,
  DEFAULT_CHISINAU_STREETS_LATIN,
} from './data/chisinauStreets';
import { getCurrency, tr } from './utils/i18n';
import {
  EMPTY_SHIFT_TIMER_STATE,
  loadCalculatorDraft,
  loadCustomAddresses,
  loadIncomeEntries,
  loadLanguage,
  loadPreorders,
  loadShiftTimerState,
  loadSourceTags,
  loadSuppressedAddresses,
  loadTariffs,
  sanitizeCustomAddressesList,
  sanitizeSourceTagsList,
  sanitizeSuppressedAddressesList,
  saveCalculatorDraft,
  saveCustomAddresses,
  saveIncomeEntries,
  saveLanguage,
  savePreorders,
  saveShiftTimerState,
  saveSourceTags,
  saveSuppressedAddresses,
  saveTariffs,
} from './utils/storage';

type ActiveTab = 'calculator' | 'preorders' | 'income';

interface ToastState {
  message: string;
  undoEntryId?: string;
  undoPreorder?: Preorder;
  undoDraft?: CalculatorState;
  undoTimer?: ShiftTimerState;
}

export default function App() {
  const [language, setLanguage] = useState<AppLanguage>(() => loadLanguage());
  const [activeTab, setActiveTab] = useState<ActiveTab>('calculator');
  const [tariffs, setTariffs] = useState<TariffSettings>(() => loadTariffs());
  const [sourceTags, setSourceTags] = useState<string[]>(() => loadSourceTags());
  const [suppressedAddresses, setSuppressedAddresses] = useState<string[]>(() =>
    loadSuppressedAddresses()
  );
  const [customAddresses, setCustomAddresses] = useState<string[]>(() =>
    loadCustomAddresses()
  );
  const [timerState, setTimerState] = useState<ShiftTimerState>(() =>
    loadShiftTimerState()
  );
  const [calcState, setCalcState] = useState<CalculatorState>(() => {
    const initialTimer = loadShiftTimerState();
    const timerActive =
      initialTimer.startedAt !== null ||
      initialTimer.isPaused ||
      initialTimer.accumulatedSeconds > 0;
    const draft = loadCalculatorDraft(loadTariffs(), timerActive);
    if (!draft.sourcePreOrderId && initialTimer.sourcePreOrderId) {
      return { ...draft, sourcePreOrderId: initialTimer.sourcePreOrderId };
    }
    return draft;
  });
  const [incomeEntries, setIncomeEntries] = useState<IncomeEntry[]>(() =>
    loadIncomeEntries()
  );
  const [preorders, setPreorders] = useState<Preorder[]>(() =>
    sortPreorders(loadPreorders())
  );
  const linkedPreorder = useMemo(
    () =>
      calcState.sourcePreOrderId
        ? preorders.find((p) => p.id === calcState.sourcePreOrderId) ?? null
        : null,
    [preorders, calcState.sourcePreOrderId]
  );

  const [newEntriesSinceBackup, setNewEntriesSinceBackup] = useState<number>(() =>
    loadNewEntriesSinceBackup()
  );
  const [backupSnoozeAt, setBackupSnoozeAt] = useState<number>(() =>
    loadBackupSnoozeAt()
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
  const [toast, setToast] = useState<ToastState | null>(null);
  const [isSavingIncome, setIsSavingIncome] = useState(false);
  const [justSavedIncome, setJustSavedIncome] = useState(false);

  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [initialBootSettled, setInitialBootSettled] = useState(false);
  const [bootOverlayFading, setBootOverlayFading] = useState(false);
  const [bootOverlayHidden, setBootOverlayHidden] = useState(false);
  const initialBootSettledRef = useRef(false);
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [syncStatus, setSyncStatus] = useState<
    'idle' | 'syncing' | 'synced' | 'error'
  >('idle');
  const [pendingConflict, setPendingConflict] = useState<{
    uid: string;
    local: LocalSyncState;
    cloud: CloudStateSnapshot;
    analysis: SyncAnalysisResult;
  } | null>(null);
  const [isResolvingConflict, setIsResolvingConflict] = useState(false);

  const latestEntriesRef = useRef(incomeEntries);
  latestEntriesRef.current = incomeEntries;
  const latestPreordersRef = useRef(preorders);
  latestPreordersRef.current = preorders;
  const latestTariffsRef = useRef(tariffs);
  latestTariffsRef.current = tariffs;
  const latestSourceTagsRef = useRef(sourceTags);
  latestSourceTagsRef.current = sourceTags;
  const latestSuppressedRef = useRef(suppressedAddresses);
  latestSuppressedRef.current = suppressedAddresses;
  const latestCustomAddressesRef = useRef(customAddresses);
  latestCustomAddressesRef.current = customAddresses;
  const latestLangRef = useRef(language);
  latestLangRef.current = language;
  const unsubEntriesRef = useRef<(() => void) | null>(null);
  const unsubPreordersRef = useRef<(() => void) | null>(null);
  const unsubProfileRef = useRef<(() => void) | null>(null);
  const saveCooldownRef = useRef<number>(0);
  const justSavedTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showToast = useCallback(
    (
      message: string,
      undoEntryId?: string,
      undoPreorder?: Preorder,
      undoDraft?: CalculatorState,
      undoTimer?: ShiftTimerState
    ) => {
      setToast({ message, undoEntryId, undoPreorder, undoDraft, undoTimer });
    },
    []
  );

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
    saveSourceTags(sourceTags);
  }, [sourceTags]);

  useEffect(() => {
    saveSuppressedAddresses(suppressedAddresses);
  }, [suppressedAddresses]);

  useEffect(() => {
    saveCustomAddresses(customAddresses);
  }, [customAddresses]);

  useEffect(() => {
    saveIncomeEntries(incomeEntries);
  }, [incomeEntries]);

  useEffect(() => {
    savePreorders(preorders);
  }, [preorders]);

  useEffect(() => {
    saveCalculatorDraft(calcState);
  }, [calcState]);

  useEffect(() => {
    saveShiftTimerState(timerState);
  }, [timerState]);

  useEffect(() => {
    requestPersistentStorage();
  }, []);

  useEffect(() => {
    if (!toast) return;
    const duration = toast.undoEntryId ? 5000 : 3000;
    const timer = setTimeout(() => setToast(null), duration);
    return () => clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    return () => {
      if (justSavedTimerRef.current) {
        clearTimeout(justSavedTimerRef.current);
      }
    };
  }, []);

  const formatAuthError = useCallback(
    (code: string, rawMessage: string, lang: AppLanguage): string => {
      const host =
        typeof window !== 'undefined' ? window.location.hostname : '';
      if (code === 'auth/unauthorized-domain') {
        return tr(
          lang,
          `Домен «${host}» не разрешён для входа Google (${code}). Откройте основную ссылку приложения или добавьте домен в Firebase Console → Authentication → Authorized domains.`,
          `Domeniul «${host}» nu este autorizat pentru Google (${code}). Deschideți linkul principal sau adăugați domeniul în Firebase Console → Authorized domains.`
        );
      }
      if (code === 'auth/popup-blocked') {
        return tr(
          lang,
          `Браузер заблокировал всплывающее окно Google (${code}). Разрешите всплывающие окна для этого сайта в адресной строке и нажмите «Войти через Google» снова.`,
          `Browserul a blocat fereastra pop-up Google (${code}). Permiteți pop-up-urile pentru acest site și încercați din nou.`
        );
      }
      if (code === 'auth/popup-closed-by-user') {
        return tr(
          lang,
          `Окно входа Google было закрыто до завершения авторизации (${code}). Нажмите «Войти через Google» ещё раз.`,
          `Fereastra de conectare Google a fost închisă înainte de finalizare (${code}). Încercați din nou.`
        );
      }
      if (code === 'auth/cancelled-popup-request') {
        return tr(
          lang,
          `Запрос на вход был отменён новым нажатием (${code}). Попробуйте ещё раз.`,
          `Cererea de conectare a fost anulată (${code}). Încercați din nou.`
        );
      }
      if (code === 'auth/redirect-session-lost') {
        return tr(
          lang,
          `Браузер вернулся после входа, но заблокировал сохранение сессии (${code}). Включите сторонние cookies или разрешите всплывающие окна для входа через Google.`,
          `Browserul a revenit, dar a blocat salvarea sesiunii (${code}). Permiteți cookie-urile sau pop-up-urile pentru conectarea cu Google.`
        );
      }
      if (code === 'auth/operation-not-allowed') {
        return tr(
          lang,
          `Вход через Google отключён в настройках Firebase Authentication (${code}).`,
          `Conectarea Google nu este activată în Firebase Authentication (${code}).`
        );
      }
      if (code === 'auth/network-request-failed') {
        return tr(
          lang,
          `Нет ответа от серверов Google при входе (${code}). Проверьте интернет или отключите блокировщик рекламы/трекеров.`,
          `Eroare de rețea la conectarea cu Google (${code}). Verificați conexiunea sau dezactivați ad-blockerul.`
        );
      }
      if (code === 'auth/not-configured') {
        return tr(
          lang,
          'На этом адресе не задана конфигурация Firebase для облачной синхронизации.',
          'Configurația Firebase pentru sincronizare nu este setată pe acest site.'
        );
      }
      const detail = code || rawMessage || 'unknown';
      return `${tr(
        lang,
        'Ошибка входа через Google',
        'Eroare conectare Google'
      )} (${detail})`;
    },
    []
  );

  const formatSyncError = useCallback(
    (err: unknown, lang: AppLanguage): string => {
      const { code, rawMessage } = extractFirebaseErrorCodeAndMessage(err);
      if (code === 'permission-denied') {
        return tr(
          lang,
          `Нет прав доступа к облачным данным (${code}). Попробуйте выйти и войти через Google повторно.`,
          `Acces refuzat la datele din cloud (${code}). Deconectați-vă și conectați-vă din nou cu Google.`
        );
      }
      if (code === 'unavailable') {
        return tr(
          lang,
          `Нет связи с облаком Firestore (${code}). Данные сохранены локально и синхронизируются при подключении к сети.`,
          `Fără conexiune cu cloudul Firestore (${code}). Datele sunt salvate local.`
        );
      }
      if (code === 'resource-exhausted') {
        return tr(
          lang,
          `Превышена дневная квота облачной базы данных (${code}). Данные сохраняются локально.`,
          `Cota zilnică a bazei de date a fost depășită (${code}). Datele sunt salvate local.`
        );
      }
      const detail = code || rawMessage.slice(0, 140) || 'unknown';
      return `${tr(
        lang,
        'Ошибка синхронизации с облаком',
        'Eroare sincronizare cloud'
      )} (${detail})`;
    },
    []
  );

  const detachCloudListeners = useCallback(() => {
    if (unsubEntriesRef.current) {
      unsubEntriesRef.current();
      unsubEntriesRef.current = null;
    }
    if (unsubPreordersRef.current) {
      unsubPreordersRef.current();
      unsubPreordersRef.current = null;
    }
    if (unsubProfileRef.current) {
      unsubProfileRef.current();
      unsubProfileRef.current = null;
    }
  }, []);

  const attachCloudListeners = useCallback(
    (uid: string) => {
      detachCloudListeners();
      const handleSnapshotError = (err: Error) => {
        setSyncStatus('error');
        setSyncError(formatSyncError(err, latestLangRef.current));
      };

      unsubEntriesRef.current = subscribeUserEntries(
        uid,
        (cloudEntries) => {
          setIncomeEntries(cloudEntries);
          setSyncStatus('synced');
          setSyncError(null);
        },
        handleSnapshotError
      );

      unsubPreordersRef.current = subscribeUserPreorders(
        uid,
        (cloudPreorders) => {
          setPreorders(cloudPreorders);
          setSyncStatus('synced');
          setSyncError(null);
        },
        handleSnapshotError
      );

      unsubProfileRef.current = subscribeUserProfile(
        uid,
        (profile) => {
          if (profile.tariffs) setTariffs(profile.tariffs);
          if (profile.sourceTags !== null) setSourceTags(profile.sourceTags);
          if (profile.suppressedAddresses !== null) {
            setSuppressedAddresses(profile.suppressedAddresses);
          }
          if (profile.customAddresses !== null) {
            setCustomAddresses(profile.customAddresses);
          }
        },
        handleSnapshotError
      );
    },
    [detachCloudListeners, formatSyncError]
  );

  const applySyncedState = useCallback((synced: LocalSyncState) => {
    setIncomeEntries(synced.entries);
    setPreorders(synced.preorders);
    setTariffs(synced.tariffs);
    setSourceTags(synced.sourceTags);
    setSuppressedAddresses(synced.suppressedAddresses);
    setCustomAddresses(synced.customAddresses);
  }, []);

  const getLocalSyncSnapshot = useCallback(
    (): LocalSyncState => ({
      entries: latestEntriesRef.current,
      preorders: latestPreordersRef.current,
      tariffs: latestTariffsRef.current,
      sourceTags: latestSourceTagsRef.current,
      suppressedAddresses: latestSuppressedRef.current,
      customAddresses: latestCustomAddressesRef.current,
    }),
    []
  );

  const runInitialCloudSync = useCallback(
    async (firebaseUser: User): Promise<boolean> => {
      setSyncStatus('syncing');
      setSyncError(null);
      try {
        const cloud = await fetchCloudState(firebaseUser.uid);
        const local = getLocalSyncSnapshot();
        const analysis = analyzeSyncState(local, cloud);

        if (analysis.needsUserChoice) {
          detachCloudListeners();
          setPendingConflict({
            uid: firebaseUser.uid,
            local,
            cloud,
            analysis,
          });
          setSyncStatus('idle');
          return false;
        }

        const result = await executeSyncResolution(
          firebaseUser.uid,
          analysis.recommendedChoice,
          local,
          cloud
        );
        applySyncedState(result);
        setPendingConflict(null);
        setSyncStatus('synced');
        attachCloudListeners(firebaseUser.uid);

        if (result.downloadedCount > 0 || result.uploadedCount > 0) {
          const curLang = latestLangRef.current;
          showToast(
            tr(
              curLang,
              `Синхронизировано с Google (в облако: ${result.uploadedCount}, с облака: ${result.downloadedCount})`,
              `Sincronizat cu Google (încărcat: ${result.uploadedCount}, descărcat: ${result.downloadedCount})`
            )
          );
        }
        return true;
      } catch (err) {
        setSyncStatus('error');
        const msg = formatSyncError(err, latestLangRef.current);
        setSyncError(msg);
        showToast(msg);
        return false;
      }
    },
    [
      applySyncedState,
      attachCloudListeners,
      detachCloudListeners,
      formatSyncError,
      getLocalSyncSnapshot,
      showToast,
    ]
  );

  useEffect(() => {
    const markBootSettled = () => {
      if (!initialBootSettledRef.current) {
        initialBootSettledRef.current = true;
        setInitialBootSettled(true);
      }
    };

    if (!auth || !isCloudSyncConfigured) {
      setAuthReady(true);
      markBootSettled();
      return;
    }

    let cancelled = false;
    let unsubscribeAuth: (() => void) | null = null;

    const initAuth = async () => {
      try {
        const redirectOutcome = await completeRedirectSignIn();
        if (!cancelled && redirectOutcome.errorCode) {
          const msg = formatAuthError(
            redirectOutcome.errorCode,
            redirectOutcome.errorMessage || '',
            latestLangRef.current
          );
          setAuthError(msg);
          showToast(msg);
        }
      } catch (err) {
        if (!cancelled) {
          const { code, rawMessage } = extractFirebaseErrorCodeAndMessage(err);
          const msg = formatAuthError(code, rawMessage, latestLangRef.current);
          setAuthError(msg);
        }
      }

      if (cancelled || !auth) return;

      unsubscribeAuth = onAuthStateChanged(auth, async (firebaseUser) => {
        if (cancelled) return;
        detachCloudListeners();
        setUser(firebaseUser);
        setAuthReady(true);

        if (!firebaseUser) {
          setPendingConflict(null);
          setSyncStatus('idle');
          setSyncError(null);
          markBootSettled();
          return;
        }

        setAuthError(null);
        try {
          await runInitialCloudSync(firebaseUser);
        } finally {
          if (!cancelled) {
            markBootSettled();
          }
        }
      });
    };

    const safetyTimer = window.setTimeout(() => {
      markBootSettled();
    }, 4500);

    void initAuth();

    return () => {
      cancelled = true;
      window.clearTimeout(safetyTimer);
      if (unsubscribeAuth) unsubscribeAuth();
      detachCloudListeners();
    };
  }, [detachCloudListeners, formatAuthError, runInitialCloudSync, showToast]);

  useEffect(() => {
    if (!initialBootSettled) return;
    const rafId = window.requestAnimationFrame(() => {
      setBootOverlayFading(true);
    });
    const hideTimer = window.setTimeout(() => {
      setBootOverlayHidden(true);
    }, 220);
    return () => {
      window.cancelAnimationFrame(rafId);
      window.clearTimeout(hideTimer);
    };
  }, [initialBootSettled]);

  const handleResolveSyncConflict = async (choice: SyncResolutionChoice) => {
    if (!pendingConflict || isResolvingConflict) return;
    setIsResolvingConflict(true);
    setSyncStatus('syncing');
    setSyncError(null);
    try {
      const result = await executeSyncResolution(
        pendingConflict.uid,
        choice,
        pendingConflict.local,
        pendingConflict.cloud
      );
      applySyncedState(result);
      const resolvedUid = pendingConflict.uid;
      setPendingConflict(null);
      setSyncStatus('synced');
      attachCloudListeners(resolvedUid);
      showToast(
        tr(language, 'Синхронизация выполнена', 'Sincronizare finalizată')
      );
    } catch (err) {
      setSyncStatus('error');
      const msg = formatSyncError(err, language);
      setSyncError(msg);
      showToast(msg);
    } finally {
      setIsResolvingConflict(false);
    }
  };

  const handleCancelSyncConflict = async () => {
    setPendingConflict(null);
    setSyncStatus('idle');
    try {
      await signOutUser();
    } catch {
      // Ignore sign-out errors
    }
  };

  const handleSignInGoogle = async () => {
    if (isSigningIn) return;
    setAuthError(null);
    setSyncError(null);
    setIsSigningIn(true);
    try {
      const res = await signInWithGoogle();
      if (res !== 'redirect') {
        showToast(
          tr(
            language,
            'Вход через Google выполнен',
            'Conectare Google reușită'
          )
        );
      }
    } catch (err) {
      const { code, rawMessage } = extractFirebaseErrorCodeAndMessage(err);
      const detailed = formatAuthError(code, rawMessage, language);
      setAuthError(detailed);
      showToast(detailed);
    } finally {
      setIsSigningIn(false);
    }
  };

  const handleSignOutGoogle = async () => {
    try {
      detachCloudListeners();
      setPendingConflict(null);
      setSyncError(null);
      await signOutUser();
      showToast(
        tr(
          language,
          'Вы вышли из Google-аккаунта (локальные записи сохранены)',
          'V-ați deconectat de la Google (datele locale au fost păstrate)'
        )
      );
    } catch {
      showToast(
        tr(language, 'Ошибка при выходе из аккаунта', 'Eroare la deconectare')
      );
    }
  };

  const handleManualSync = async () => {
    if (!user || syncStatus === 'syncing') return;
    const ok = await runInitialCloudSync(user);
    if (ok) {
      showToast(
        tr(language, 'Синхронизация выполнена', 'Sincronizare finalizată')
      );
    }
  };

  const calc = useMemo(
    () => calculateOrder(calcState, tariffs),
    [calcState, tariffs]
  );

  const currency = getCurrency(language);

  const defaultStreetKeys = useMemo(
    () =>
      new Set([
        ...DEFAULT_CHISINAU_STREETS.map(normalizeAddressKey),
        ...DEFAULT_CHISINAU_STREETS_LATIN.map(normalizeAddressKey),
      ]),
    []
  );

  const addressSuggestions = useMemo(
    () =>
      buildAddressSuggestions(
        incomeEntries,
        preorders,
        suppressedAddresses,
        customAddresses,
        language
      ),
    [incomeEntries, preorders, suppressedAddresses, customAddresses, language]
  );

  const rememberCustomAddress = useCallback(
    (rawAddr?: string) => {
      const clean = rawAddr?.trim() ?? '';
      if (clean.length < 2) return;
      const key = normalizeAddressKey(clean);
      if (!key) return;
      const prev = latestCustomAddressesRef.current;
      const filtered = prev.filter((item) => normalizeAddressKey(item) !== key);
      const next = sanitizeCustomAddressesList([clean, ...filtered]);
      const changed =
        next.length !== prev.length || next[0] !== prev[0];
      setCustomAddresses(next);
      if (user && changed) {
        pushCustomAddresses(user.uid, next, latestTariffsRef.current).catch(
          () => setSyncStatus('error')
        );
      }
    },
    [user]
  );

  const handleCommitCustomAddress = useCallback(
    (rawAddr: string) => {
      const clean = rawAddr.trim();
      if (clean.length < 3) return;
      const key = normalizeAddressKey(clean);
      if (!key) return;
      if (suppressedAddresses.includes(key)) return;
      if (defaultStreetKeys.has(key)) return;
      rememberCustomAddress(clean);
    },
    [suppressedAddresses, defaultStreetKeys, rememberCustomAddress]
  );

  const handleDeleteAddressSuggestion = useCallback(
    (rawAddr: string) => {
      const key = normalizeAddressKey(rawAddr);
      if (!key) return;
      const prevCustom = latestCustomAddressesRef.current;
      const nextCustom = prevCustom.filter(
        (item) => normalizeAddressKey(item) !== key
      );
      if (nextCustom.length !== prevCustom.length) {
        setCustomAddresses(nextCustom);
        if (user) {
          pushCustomAddresses(
            user.uid,
            nextCustom,
            latestTariffsRef.current
          ).catch(() => setSyncStatus('error'));
        }
      }
      setSuppressedAddresses((prev) => {
        if (prev.includes(key)) return prev;
        const next = sanitizeSuppressedAddressesList([...prev, key]);
        if (user) {
          pushSuppressedAddresses(user.uid, next, latestTariffsRef.current).catch(
            () => setSyncStatus('error')
          );
        }
        return next;
      });
    },
    [user]
  );

  const unSuppressAddressIfUsed = useCallback(
    (rawAddr?: string) => {
      rememberCustomAddress(rawAddr);
      const key = rawAddr ? normalizeAddressKey(rawAddr) : '';
      if (!key) return;
      setSuppressedAddresses((prev) => {
        if (!prev.includes(key)) return prev;
        const next = prev.filter((item) => item !== key);
        if (user) {
          pushSuppressedAddresses(user.uid, next, latestTariffsRef.current).catch(
            () => setSyncStatus('error')
          );
        }
        return next;
      });
    },
    [user, rememberCustomAddress]
  );

  const upcomingPreordersCount = useMemo(() => {
    const today = getTodayLocalISO();
    return preorders.filter((p) => p.orderDate >= today).length;
  }, [preorders]);

  const handleStartTimer = useCallback(
    (customStartedAt?: number) => {
      const nowTs = Date.now();
      const safeStart =
        typeof customStartedAt === 'number' && Number.isFinite(customStartedAt)
          ? Math.min(customStartedAt, nowTs)
          : nowTs;
      setTimerState((prev) => ({
        startedAt: safeStart,
        accumulatedSeconds: 0,
        isPaused: false,
        sourcePreOrderId: calcState.sourcePreOrderId ?? prev.sourcePreOrderId,
      }));
      setCalcState((prev) =>
        prev.hourlyEnabled ? prev : { ...prev, hourlyEnabled: true }
      );
    },
    [calcState.sourcePreOrderId]
  );

  const handleAdjustTimerStart = useCallback((newStartedAt: number) => {
    const nowTs = Date.now();
    if (!Number.isFinite(newStartedAt) || newStartedAt > nowTs) return;
    setTimerState((prev) => {
      if (prev.isPaused) {
        return {
          ...prev,
          startedAt: null,
          accumulatedSeconds: Math.max(
            0,
            Math.floor((nowTs - newStartedAt) / 1000)
          ),
          isPaused: true,
        };
      }
      return {
        ...prev,
        startedAt: newStartedAt,
        accumulatedSeconds: 0,
        isPaused: false,
      };
    });
  }, []);

  const handlePauseTimer = useCallback(() => {
    const nowTs = Date.now();
    setTimerState((prev) => {
      if (prev.startedAt === null || prev.isPaused) return prev;
      const delta = Math.max(0, Math.floor((nowTs - prev.startedAt) / 1000));
      return {
        startedAt: null,
        accumulatedSeconds: prev.accumulatedSeconds + delta,
        isPaused: true,
        sourcePreOrderId: prev.sourcePreOrderId,
      };
    });
  }, []);

  const handleResumeTimer = useCallback(() => {
    const ts = Date.now();
    setTimerState((prev) => {
      if (!prev.isPaused && prev.startedAt !== null) return prev;
      return {
        startedAt: ts,
        accumulatedSeconds: prev.accumulatedSeconds,
        isPaused: false,
        sourcePreOrderId: prev.sourcePreOrderId,
      };
    });
  }, []);

  const handleResetTimer = useCallback(() => {
    setTimerState(EMPTY_SHIFT_TIMER_STATE);
  }, []);

  const handleApplyTimerElapsed = useCallback((hours: number, minutes: number) => {
    setTimerState(EMPTY_SHIFT_TIMER_STATE);
    setCalcState((prev) => ({
      ...prev,
      hourlyEnabled: true,
      hours,
      minutes,
    }));
  }, []);

  const handleUnlinkPreorder = useCallback(() => {
    setCalcState((prev) => ({ ...prev, sourcePreOrderId: undefined }));
    setTimerState((prev) =>
      prev.sourcePreOrderId ? { ...prev, sourcePreOrderId: undefined } : prev
    );
  }, []);

  const handleResetCalculator = () => {
    const isTimerActive =
      timerState.startedAt !== null ||
      timerState.isPaused ||
      timerState.accumulatedSeconds > 0;
    setCalcState((prev) => ({
      ...createInitialCalculatorState(tariffs),
      selectedDate: prev.selectedDate,
    }));
    if (isTimerActive) {
      showToast(
        tr(
          language,
          timerState.isPaused
            ? 'Поля очищены. Таймер на паузе и не сброшен'
            : 'Поля очищены. Таймер продолжает идти',
          timerState.isPaused
            ? 'Câmpurile au fost golite. Cronometrul este în pauză'
            : 'Câmpurile au fost golite. Cronometrul continuă'
        )
      );
    }
  };

  const handleSaveSettings = (
    nextTariffs: TariffSettings,
    nextSourceTags: string[]
  ) => {
    const cleanTags = sanitizeSourceTagsList(nextSourceTags);
    setTariffs(nextTariffs);
    setSourceTags(cleanTags);
    if (user) {
      setSyncStatus('syncing');
      Promise.all([
        pushTariffs(user.uid, nextTariffs),
        pushSourceTags(user.uid, cleanTags, nextTariffs),
      ])
        .then(() => setSyncStatus('synced'))
        .catch(() => setSyncStatus('error'));
    }
    showToast(tr(language, 'Настройки сохранены', 'Setările au fost salvate'));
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

  const handleDeleteEntry = useCallback(
    (id: string) => {
      setIncomeEntries((prev) => prev.filter((item) => item.id !== id));
      if (user) {
        setSyncStatus('syncing');
        pushEntryDelete(user.uid, id)
          .then(() => setSyncStatus('synced'))
          .catch(() => setSyncStatus('error'));
      }
    },
    [user]
  );

  const handleSaveToIncome = () => {
    if (calc.myShareTotal <= 0 || isSavingIncome) return;
    const now = Date.now();
    if (now - saveCooldownRef.current < 1200) return;

    saveCooldownRef.current = now;
    setIsSavingIncome(true);

    const draftSnapshot = calcState;
    const timerSnapshot = timerState;

    unSuppressAddressIfUsed(draftSnapshot.address);

    const draft = buildIncomeEntryFromCalculator(draftSnapshot, calc, language);
    const nowIso = new Date().toISOString();
    const newEntry: IncomeEntry = {
      ...draft,
      id: `${now}-${Math.random().toString(36).slice(2, 7)}`,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    setIncomeEntries((prev) => [newEntry, ...prev]);
    setNewEntriesSinceBackup(incrementNewEntriesSinceBackup(1));

    // Complete & remove linked preorder if order came from "Предзаказы"
    const linkedId =
      draftSnapshot.sourcePreOrderId || timerSnapshot.sourcePreOrderId;
    const completedPreorder = linkedId
      ? preorders.find((p) => p.id === linkedId)
      : undefined;
    if (completedPreorder) {
      setPreorders((prev) =>
        prev.filter((p) => p.id !== completedPreorder.id)
      );
    }

    // Clear active draft and timer binding for the next order
    setCalcState(createInitialCalculatorState(tariffs));
    setTimerState(EMPTY_SHIFT_TIMER_STATE);

    if (user) {
      setSyncStatus('syncing');
      const ops: Promise<void>[] = [
        pushEntryCreate(user.uid, newEntry, latestTariffsRef.current),
      ];
      if (completedPreorder) {
        ops.push(pushPreorderDelete(user.uid, completedPreorder.id));
      }
      Promise.all(ops)
        .then(() => setSyncStatus('synced'))
        .catch(() => setSyncStatus('error'));
    }

    setJustSavedIncome(true);
    setIsSavingIncome(false);
    if (justSavedTimerRef.current) {
      clearTimeout(justSavedTimerRef.current);
    }
    justSavedTimerRef.current = setTimeout(() => {
      setJustSavedIncome(false);
    }, 1500);

    showToast(
      tr(
        language,
        `Сохранено +${formatMoney(calc.myShareTotal)} ${currency} (${formatDateRU(
          draftSnapshot.selectedDate
        )})`,
        `Salvat +${formatMoney(calc.myShareTotal)} ${currency} (${formatDateRU(
          draftSnapshot.selectedDate
        )})`
      ),
      newEntry.id,
      completedPreorder,
      draftSnapshot,
      timerSnapshot
    );
  };

  const handleUndoSavedEntry = (
    entryId: string,
    undoPreorder?: Preorder,
    undoDraft?: CalculatorState,
    undoTimer?: ShiftTimerState
  ) => {
    handleDeleteEntry(entryId);
    if (undoPreorder) {
      setPreorders((prev) =>
        prev.some((p) => p.id === undoPreorder.id)
          ? prev
          : sortPreorders([...prev, undoPreorder])
      );
      if (user) {
        setSyncStatus('syncing');
        pushPreorderCreate(user.uid, undoPreorder)
          .then(() => setSyncStatus('synced'))
          .catch(() => setSyncStatus('error'));
      }
    }
    if (undoDraft) {
      setCalcState(undoDraft);
    }
    if (
      undoTimer &&
      (undoTimer.startedAt !== null ||
        undoTimer.isPaused ||
        undoTimer.accumulatedSeconds > 0 ||
        Boolean(undoTimer.sourcePreOrderId))
    ) {
      setTimerState(undoTimer);
    }
    setJustSavedIncome(false);
    showToast(tr(language, 'Запись отменена', 'Înregistrare anulată'));
  };

  const handleAddManualEntry = (
    entry: Omit<IncomeEntry, 'id' | 'createdAt'>
  ) => {
    unSuppressAddressIfUsed(entry.address);
    const nowIso = new Date().toISOString();
    const newEntry: IncomeEntry = {
      ...entry,
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    setIncomeEntries((prev) => [newEntry, ...prev]);
    setNewEntriesSinceBackup(incrementNewEntriesSinceBackup(1));

    if (user) {
      setSyncStatus('syncing');
      pushEntryCreate(user.uid, newEntry, latestTariffsRef.current)
        .then(() => setSyncStatus('synced'))
        .catch(() => setSyncStatus('error'));
    }
    showToast(
      tr(
        language,
        `Добавлено +${formatMoney(entry.amount)} ${currency} за ${formatDateRU(
          entry.date
        )}`,
        `Adăugat +${formatMoney(entry.amount)} ${currency} pentru ${formatDateRU(
          entry.date
        )}`
      )
    );
  };

  const handleUpdateEntry = (updated: IncomeEntry) => {
    unSuppressAddressIfUsed(updated.address);
    const stamped: IncomeEntry = {
      ...updated,
      updatedAt: new Date().toISOString(),
    };
    setIncomeEntries((prev) =>
      prev.map((item) => (item.id === stamped.id ? stamped : item))
    );
    if (user) {
      setSyncStatus('syncing');
      pushEntryUpdate(user.uid, stamped)
        .then(() => setSyncStatus('synced'))
        .catch(() => setSyncStatus('error'));
    }
    showToast(
      tr(
        language,
        'Запись в дневнике обновлена',
        'Înregistrarea din jurnal a fost actualizată'
      )
    );
  };

  const handleSavePreorder = (
    draft: Omit<Preorder, 'id' | 'createdAt'>,
    editingId?: string
  ): Preorder => {
    unSuppressAddressIfUsed(draft.address);
    const nowIso = new Date().toISOString();
    if (editingId) {
      const existing = preorders.find((p) => p.id === editingId);
      const updated: Preorder = {
        ...draft,
        id: editingId,
        createdAt: existing?.createdAt || nowIso,
        updatedAt: nowIso,
      };
      setPreorders((prev) =>
        sortPreorders(prev.map((p) => (p.id === editingId ? updated : p)))
      );
      if (user) {
        setSyncStatus('syncing');
        pushPreorderUpdate(user.uid, updated)
          .then(() => setSyncStatus('synced'))
          .catch(() => setSyncStatus('error'));
      }
      return updated;
    }

    const created: Preorder = {
      ...draft,
      id: `po-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    setPreorders((prev) => sortPreorders([...prev, created]));
    if (user) {
      setSyncStatus('syncing');
      pushPreorderCreate(user.uid, created, latestTariffsRef.current)
        .then(() => setSyncStatus('synced'))
        .catch(() => setSyncStatus('error'));
    }
    return created;
  };

  const handleDeletePreorder = (id: string) => {
    setCalcState((prev) =>
      prev.sourcePreOrderId === id
        ? { ...prev, sourcePreOrderId: undefined }
        : prev
    );
    setTimerState((prev) =>
      prev.sourcePreOrderId === id
        ? { ...prev, sourcePreOrderId: undefined }
        : prev
    );
    setPreorders((prev) => prev.filter((item) => item.id !== id));
    if (user) {
      setSyncStatus('syncing');
      pushPreorderDelete(user.uid, id)
        .then(() => setSyncStatus('synced'))
        .catch(() => setSyncStatus('error'));
    }
    showToast(tr(language, 'Предзаказ удалён', 'Precomanda a fost ștearsă'));
  };

  const handleSendPreorderToCalculator = (preorder: Preorder) => {
    const commentParts = [preorder.orderTime, preorder.comment || ''].filter(
      (s) => s.trim().length > 0
    );
    setCalcState((prev) => ({
      ...prev,
      selectedDate: preorder.orderDate,
      address: preorder.address.trim(),
      source: (preorder.source ?? '').trim(),
      orderComment: commentParts.join(' · '),
      sourcePreOrderId: preorder.id,
    }));
    setTimerState((prev) =>
      prev.startedAt !== null || prev.isPaused || prev.accumulatedSeconds > 0
        ? { ...prev, sourcePreOrderId: preorder.id }
        : prev
    );
    setActiveTab('calculator');
    showToast(
      tr(
        language,
        'Данные предзаказа перенесены в калькулятор',
        'Datele precomenzii au fost transferate în calculator'
      )
    );
  };

  const handleBackupCompleted = () => {
    resetNewEntriesSinceBackup();
    setNewEntriesSinceBackup(0);
    setBackupSnoozeAt(0);
  };

  const handleSnoozeBackupReminder = () => {
    const snoozed = snoozeBackupReminder();
    setBackupSnoozeAt(snoozed);
  };

  const handleImportBackup = (
    importedEntries: IncomeEntry[],
    importedTariffs: TariffSettings | undefined,
    mode: 'merge' | 'replace',
    importedPreorders?: Preorder[],
    importedSourceTags?: string[],
    importedSuppressedAddresses?: string[]
  ) => {
    const currentIds = incomeEntries.map((e) => e.id);
    const currentPreorderIds = preorders.map((p) => p.id);

    if (mode === 'replace') {
      setIncomeEntries(importedEntries);
      if (importedTariffs) {
        setTariffs({ ...DEFAULT_TARIFFS, ...importedTariffs });
      }
      if (Array.isArray(importedPreorders)) {
        setPreorders(sortPreorders(importedPreorders));
      }
      const nextTags = Array.isArray(importedSourceTags)
        ? sanitizeSourceTagsList(importedSourceTags)
        : undefined;
      if (nextTags) {
        setSourceTags(nextTags);
      }
      const nextSuppressed = Array.isArray(importedSuppressedAddresses)
        ? sanitizeSuppressedAddressesList(importedSuppressedAddresses)
        : undefined;
      if (nextSuppressed) {
        setSuppressedAddresses(nextSuppressed);
      }

      if (user) {
        setSyncStatus('syncing');
        const nextTariffsVal = importedTariffs
          ? { ...DEFAULT_TARIFFS, ...importedTariffs }
          : undefined;
        const promises: Promise<void>[] = [
          pushImportedEntries(
            user.uid,
            importedEntries,
            'replace',
            currentIds,
            nextTariffsVal
          ),
        ];
        if (Array.isArray(importedPreorders)) {
          promises.push(
            pushImportedPreorders(
              user.uid,
              importedPreorders,
              'replace',
              currentPreorderIds
            )
          );
        }
        if (nextTags) {
          promises.push(
            pushSourceTags(user.uid, nextTags, nextTariffsVal ?? tariffs)
          );
        }
        if (nextSuppressed) {
          promises.push(
            pushSuppressedAddresses(
              user.uid,
              nextSuppressed,
              nextTariffsVal ?? tariffs
            )
          );
        }
        Promise.all(promises)
          .then(() => setSyncStatus('synced'))
          .catch(() => setSyncStatus('error'));
      }
      showToast(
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

    const existingPreorderIds = new Set(currentPreorderIds);
    const newPreorders = Array.isArray(importedPreorders)
      ? importedPreorders.filter((p) => !existingPreorderIds.has(p.id))
      : [];
    if (newPreorders.length > 0) {
      setPreorders((prev) => sortPreorders([...prev, ...newPreorders]));
    }

    if (importedTariffs) {
      setTariffs({ ...DEFAULT_TARIFFS, ...importedTariffs });
    }
    const mergedTags =
      importedSourceTags && importedSourceTags.length > 0
        ? sanitizeSourceTagsList([...sourceTags, ...importedSourceTags])
        : undefined;
    if (mergedTags) {
      setSourceTags(mergedTags);
    }
    const mergedSuppressed =
      importedSuppressedAddresses && importedSuppressedAddresses.length > 0
        ? sanitizeSuppressedAddressesList([
            ...suppressedAddresses,
            ...importedSuppressedAddresses,
          ])
        : undefined;
    if (mergedSuppressed) {
      setSuppressedAddresses(mergedSuppressed);
    }

    if (user) {
      setSyncStatus('syncing');
      const nextTariffsVal = importedTariffs
        ? { ...DEFAULT_TARIFFS, ...importedTariffs }
        : undefined;
      const promises: Promise<void>[] = [
        pushImportedEntries(
          user.uid,
          newOnes,
          'merge',
          currentIds,
          nextTariffsVal
        ),
      ];
      if (newPreorders.length > 0) {
        promises.push(
          pushImportedPreorders(
            user.uid,
            newPreorders,
            'merge',
            currentPreorderIds
          )
        );
      }
      if (mergedTags) {
        promises.push(
          pushSourceTags(user.uid, mergedTags, nextTariffsVal ?? tariffs)
        );
      }
      if (mergedSuppressed) {
        promises.push(
          pushSuppressedAddresses(
            user.uid,
            mergedSuppressed,
            nextTariffsVal ?? tariffs
          )
        );
      }
      Promise.all(promises)
        .then(() => setSyncStatus('synced'))
        .catch(() => setSyncStatus('error'));
    }
    showToast(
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
        {!bootOverlayHidden && (
          <div
            aria-hidden="true"
            style={{ transitionDuration: '200ms' }}
            className={`fixed inset-0 z-50 bg-[#0F172A] transition-opacity ease-out ${
              bootOverlayFading
                ? 'opacity-0 pointer-events-none'
                : 'opacity-100'
            }`}
          />
        )}
        <OfflineIndicator lang={language} />

        {/* Branded Graphite-Black & Yellow Industrial Header */}
        <header className="bg-[#0F172A] text-white">
          <div className="mx-auto flex min-h-[64px] max-w-6xl items-center justify-between gap-2 px-3 py-2.5 sm:gap-3 sm:px-6">
            <div className="flex items-center gap-2 sm:gap-3 min-w-0">
              <img
                src="/pwa-192x192.png"
                alt="Тяжёлый случай"
                className="h-9 w-9 sm:h-10 sm:w-10 shrink-0 rounded-xl object-cover border border-[#FACC15]/60 bg-[#13120e] shadow-xs"
              />
              <div className="min-w-0">
                <h1 className="text-base sm:text-xl font-extrabold tracking-tight leading-none">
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
                <p className="mt-1 text-[10px] sm:text-[11px] font-medium text-slate-400 leading-tight whitespace-normal">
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
              aria-label={tr(
                language,
                'Основные разделы',
                'Secțiuni principale'
              )}
              className="hidden lg:flex items-center gap-5"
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
                onClick={() => setActiveTab('preorders')}
                className={`min-h-[44px] inline-flex items-center gap-2 border-b-2 px-1 text-sm font-bold transition-colors whitespace-nowrap shrink-0 ${
                  activeTab === 'preorders'
                    ? 'border-[#FACC15] text-[#FACC15]'
                    : 'border-transparent text-slate-300 hover:text-white'
                }`}
              >
                <Clock className="h-4 w-4" />
                <span>{tr(language, 'Предзаказы', 'Precomenzi')}</span>
                {upcomingPreordersCount > 0 && (
                  <span className="rounded-md bg-[#FACC15] px-1.5 py-0.5 font-mono text-[10px] font-extrabold text-slate-950">
                    {upcomingPreordersCount}
                  </span>
                )}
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

            <div className="flex items-center gap-1 sm:gap-2 shrink-0">
              <PWAInstallButton lang={language} />

              {/* Compact Google Cloud Sync Button */}
              {authReady && isCloudSyncConfigured && (
                <button
                  type="button"
                  disabled={isSigningIn}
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
                  className={`inline-flex h-9 w-9 sm:h-11 sm:w-11 items-center justify-center rounded-xl border transition-colors shrink-0 disabled:opacity-60 ${
                    user
                      ? syncStatus === 'error'
                        ? 'border-red-400/50 bg-red-500/20 text-red-300'
                        : 'border-emerald-400/50 bg-emerald-500/20 text-emerald-300 hover:bg-emerald-500/30'
                      : 'border-white/15 bg-white/10 text-slate-300 hover:bg-white/20 hover:text-white'
                  }`}
                >
                  {isSigningIn || syncStatus === 'syncing' ? (
                    <Loader2 className="h-4 w-4 sm:h-5 sm:w-5 animate-spin" />
                  ) : user ? (
                    <Cloud className="h-4 w-4 sm:h-5 sm:w-5" />
                  ) : (
                    <CloudOff className="h-4 w-4 sm:h-5 sm:w-5" />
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
                  className={`min-h-[32px] sm:min-h-[38px] px-1.5 sm:px-2.5 rounded-[9px] text-[11px] sm:text-xs font-extrabold tracking-wide transition-colors ${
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
                  className={`min-h-[32px] sm:min-h-[38px] px-1.5 sm:px-2.5 rounded-[9px] text-[11px] sm:text-xs font-extrabold tracking-wide transition-colors ${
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
                className="inline-flex h-9 w-9 sm:h-11 sm:w-11 items-center justify-center rounded-xl border border-white/15 bg-white/10 text-white transition-colors hover:bg-white/20 shrink-0"
              >
                <Settings className="h-4 w-4 sm:h-5 sm:w-5 text-white" />
              </button>
            </div>
          </div>

          {/* Diagonal black-and-yellow hazard stripe */}
          <div className="h-1 w-full hazard-stripe" aria-hidden="true" />
        </header>

        {/* Visible Google Auth / Sync Error Banner across all tabs */}
        {(authError || syncError) && (
          <div className="mx-auto w-full max-w-6xl px-3 sm:px-6 pt-3">
            <div
              role="alert"
              className="flex items-start justify-between gap-2.5 rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-xs sm:text-sm font-medium text-amber-950 shadow-xs"
            >
              <div className="flex items-start gap-2 min-w-0">
                <AlertTriangle className="h-4 w-4 shrink-0 text-amber-700 mt-0.5" />
                <span className="break-words">{authError || syncError}</span>
              </div>
              <button
                type="button"
                onClick={() => {
                  setAuthError(null);
                  setSyncError(null);
                }}
                aria-label={tr(language, 'Закрыть', 'Închide')}
                className="shrink-0 rounded-lg p-1 text-amber-700 hover:bg-amber-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}

        {/* Main Content */}
        <main className="flex-1">
          {activeTab === 'calculator' ? (
            <CalculatorView
              lang={language}
              state={calcState}
              calc={calc}
              tariffs={tariffs}
              timerState={timerState}
              linkedPreorder={linkedPreorder}
              addressSuggestions={addressSuggestions}
              onDeleteAddressSuggestion={handleDeleteAddressSuggestion}
              onCommitAddress={handleCommitCustomAddress}
              sourceTags={sourceTags}
              onChange={setCalcState}
              onStartTimer={handleStartTimer}
              onAdjustTimerStart={handleAdjustTimerStart}
              onPauseTimer={handlePauseTimer}
              onResumeTimer={handleResumeTimer}
              onResetTimer={handleResetTimer}
              onApplyTimerElapsed={handleApplyTimerElapsed}
              onUnlinkPreorder={handleUnlinkPreorder}
              onReset={handleResetCalculator}
              onOpenEstimate={handleOpenEstimate}
              onSaveToIncome={handleSaveToIncome}
              isSavingIncome={isSavingIncome}
              justSavedIncome={justSavedIncome}
              onNotify={(msg) => showToast(msg)}
            />
          ) : activeTab === 'preorders' ? (
            <PreordersView
              lang={language}
              preorders={preorders}
              addressSuggestions={addressSuggestions}
              onDeleteAddressSuggestion={handleDeleteAddressSuggestion}
              onCommitAddress={handleCommitCustomAddress}
              sourceTags={sourceTags}
              onSavePreorder={handleSavePreorder}
              onDeletePreorder={handleDeletePreorder}
              onSendToCalculator={handleSendPreorderToCalculator}
              onNotify={(msg) => showToast(msg)}
            />
          ) : (
            <IncomeDiaryView
              lang={language}
              entries={incomeEntries}
              preorders={preorders}
              tariffs={tariffs}
              sourceTags={sourceTags}
              suppressedAddresses={suppressedAddresses}
              addressSuggestions={addressSuggestions}
              onDeleteAddressSuggestion={handleDeleteAddressSuggestion}
              onCommitAddress={handleCommitCustomAddress}
              user={user}
              authReady={authReady}
              isSigningIn={isSigningIn}
              authError={authError}
              syncError={syncError}
              syncStatus={syncStatus}
              newEntriesSinceBackup={newEntriesSinceBackup}
              backupSnoozeAt={backupSnoozeAt}
              onBackupCompleted={handleBackupCompleted}
              onSnoozeBackupReminder={handleSnoozeBackupReminder}
              onSignInGoogle={handleSignInGoogle}
              onSignOutGoogle={handleSignOutGoogle}
              onManualSync={handleManualSync}
              onDismissAuthError={() => {
                setAuthError(null);
                setSyncError(null);
              }}
              onAddEntry={handleAddManualEntry}
              onUpdateEntry={handleUpdateEntry}
              onDeleteEntry={handleDeleteEntry}
              onImportBackup={handleImportBackup}
              onNotify={(msg) => showToast(msg)}
            />
          )}
        </main>

        {/* Mobile Bottom Navigation (3 tabs) */}
        <nav
          aria-label={tr(language, 'Нижняя навигация', 'Navigare inferioară')}
          className="fixed bottom-0 left-0 right-0 z-40 h-[58px] border-t border-slate-200 bg-white lg:hidden pb-safe"
        >
          <div className="mx-auto grid h-full max-w-xl grid-cols-3">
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
                  activeTab === 'calculator'
                    ? 'text-amber-600'
                    : 'text-slate-400'
                }`}
              />
              <span className="text-[11px] leading-none">
                {tr(language, 'Калькулятор', 'Calculator')}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('preorders')}
              className={`relative flex flex-col items-center justify-center gap-0.5 transition-colors ${
                activeTab === 'preorders'
                  ? 'text-slate-900 font-bold'
                  : 'text-slate-500 font-medium'
              }`}
            >
              <div className="relative">
                <Clock
                  className={`h-5 w-5 ${
                    activeTab === 'preorders'
                      ? 'text-amber-600'
                      : 'text-slate-400'
                  }`}
                />
                {upcomingPreordersCount > 0 && (
                  <span className="absolute -top-1.5 -right-2.5 min-w-[16px] rounded-md bg-[#FACC15] px-1 text-center font-mono text-[9px] font-extrabold leading-[14px] text-slate-950 border border-slate-900/20">
                    {upcomingPreordersCount}
                  </span>
                )}
              </div>
              <span className="text-[11px] leading-none">
                {tr(language, 'Предзаказы', 'Precomenzi')}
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

        {/* Toast Notification with Optional Undo */}
        {toast && (
          <div
            role="status"
            aria-live="polite"
            className="fixed top-16 left-1/2 z-50 -translate-x-1/2 flex items-center gap-2.5 rounded-xl bg-slate-900 px-4 py-2.5 text-xs sm:text-sm font-semibold text-white shadow-xl max-w-[94vw]"
          >
            <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
            <span className="truncate">{toast.message}</span>
            {toast.undoEntryId && (
              <button
                type="button"
                onClick={() =>
                  handleUndoSavedEntry(
                    toast.undoEntryId!,
                    toast.undoPreorder,
                    toast.undoDraft,
                    toast.undoTimer
                  )
                }
                className="shrink-0 rounded-lg bg-[#FACC15] px-2.5 py-1 text-xs font-extrabold text-slate-950 hover:bg-yellow-300"
              >
                {tr(language, 'Отменить', 'Anulează')}
              </button>
            )}
          </div>
        )}

        {/* Modals */}
        <TariffSettingsModal
          lang={language}
          isOpen={isSettingsOpen}
          tariffs={tariffs}
          sourceTags={sourceTags}
          onClose={() => setIsSettingsOpen(false)}
          onSave={handleSaveSettings}
        />

        <EstimateModal
          lang={language}
          isOpen={estimateModal.isOpen}
          estimateText={estimateModal.text}
          initialCopied={estimateModal.copied}
          onClose={() =>
            setEstimateModal((prev) => ({ ...prev, isOpen: false }))
          }
          onNotify={(msg) => showToast(msg)}
        />

        {pendingConflict && (
          <SyncConflictModal
            lang={language}
            isOpen={true}
            isApplying={isResolvingConflict}
            localState={pendingConflict.local}
            cloudState={pendingConflict.cloud}
            analysis={pendingConflict.analysis}
            userEmail={user?.email}
            onResolve={(choice) => {
              void handleResolveSyncConflict(choice);
            }}
            onCancelSignOut={() => {
              void handleCancelSyncConflict();
            }}
          />
        )}
      </div>
    </ErrorBoundary>
  );
}

