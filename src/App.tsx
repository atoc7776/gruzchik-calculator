import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  Calculator,
  CalendarDays,
  CheckCircle2,
  Clock,
  Cloud,
  CloudOff,
  Settings,
} from 'lucide-react';
import { CalculatorView } from './components/CalculatorView';
import { ErrorBoundary } from './components/ErrorBoundary';
import { EstimateModal } from './components/EstimateModal';
import { IncomeDiaryView } from './components/IncomeDiaryView';
import { OfflineIndicator } from './components/OfflineIndicator';
import { PreordersView } from './components/PreordersView';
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
  syncOnSignIn,
  syncPreordersOnSignIn,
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
  const [authError, setAuthError] = useState<string | null>(null);
  const [syncStatus, setSyncStatus] = useState<
    'idle' | 'syncing' | 'synced' | 'error'
  >('idle');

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
  const latestLangRef = useRef(language);
  latestLangRef.current = language;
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

  const runInitialCloudSync = useCallback(
    async (firebaseUser: User) => {
      setSyncStatus('syncing');
      try {
        const [entryResult, mergedPreorders] = await Promise.all([
          syncOnSignIn(
            firebaseUser.uid,
            latestEntriesRef.current,
            latestTariffsRef.current,
            latestSourceTagsRef.current,
            latestSuppressedRef.current
          ),
          syncPreordersOnSignIn(
            firebaseUser.uid,
            latestPreordersRef.current
          ),
        ]);
        setIncomeEntries(entryResult.mergedEntries);
        setPreorders(mergedPreorders);
        if (entryResult.cloudTariffs) {
          setTariffs(entryResult.cloudTariffs);
        }
        if (entryResult.cloudSourceTags !== null) {
          setSourceTags(entryResult.cloudSourceTags);
        }
        if (entryResult.cloudSuppressedAddresses !== null) {
          setSuppressedAddresses(entryResult.cloudSuppressedAddresses);
        }
        setSyncStatus('synced');
        if (
          entryResult.downloadedCount > 0 ||
          entryResult.uploadedCount > 0
        ) {
          const curLang = latestLangRef.current;
          showToast(
            tr(
              curLang,
              `Синхронизировано с Google (в облако: ${entryResult.uploadedCount}, с облака: ${entryResult.downloadedCount})`,
              `Sincronizat cu Google (încărcat: ${entryResult.uploadedCount}, descărcat: ${entryResult.downloadedCount})`
            )
          );
        }
      } catch {
        setSyncStatus('error');
      }
    },
    [showToast]
  );

  useEffect(() => {
    if (!auth || !isCloudSyncConfigured) {
      setAuthReady(true);
      return;
    }
    void completeRedirectSignIn();
    let unsubscribeEntriesSnapshot: (() => void) | null = null;
    let unsubscribePreordersSnapshot: (() => void) | null = null;

    const unsubscribeAuth = onAuthStateChanged(auth, async (firebaseUser) => {
      if (unsubscribeEntriesSnapshot) {
        unsubscribeEntriesSnapshot();
        unsubscribeEntriesSnapshot = null;
      }
      if (unsubscribePreordersSnapshot) {
        unsubscribePreordersSnapshot();
        unsubscribePreordersSnapshot = null;
      }
      setUser(firebaseUser);
      setAuthReady(true);

      if (!firebaseUser) {
        setSyncStatus('idle');
        return;
      }

      await runInitialCloudSync(firebaseUser);

      unsubscribeEntriesSnapshot = subscribeUserEntries(
        firebaseUser.uid,
        (cloudEntries) => {
          setIncomeEntries(cloudEntries);
          setSyncStatus('synced');
        },
        () => {
          setSyncStatus('error');
        }
      );

      unsubscribePreordersSnapshot = subscribeUserPreorders(
        firebaseUser.uid,
        (cloudPreorders) => {
          setPreorders(cloudPreorders);
          setSyncStatus('synced');
        },
        () => {
          setSyncStatus('error');
        }
      );
    });

    return () => {
      unsubscribeAuth();
      if (unsubscribeEntriesSnapshot) unsubscribeEntriesSnapshot();
      if (unsubscribePreordersSnapshot) unsubscribePreordersSnapshot();
    };
  }, [runInitialCloudSync]);

  const handleSignInGoogle = async () => {
    setAuthError(null);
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
      showToast(detailed);
    }
  };

  const handleSignOutGoogle = async () => {
    try {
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
    if (!user) return;
    await runInitialCloudSync(user);
    showToast(
      tr(language, 'Синхронизация выполнена', 'Sincronizare finalizată')
    );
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

  const rememberCustomAddress = useCallback((rawAddr?: string) => {
    const clean = rawAddr?.trim() ?? '';
    if (clean.length < 2) return;
    const key = normalizeAddressKey(clean);
    if (!key) return;
    setCustomAddresses((prev) => {
      const filtered = prev.filter((item) => normalizeAddressKey(item) !== key);
      return sanitizeCustomAddressesList([clean, ...filtered]);
    });
  }, []);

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
      setCustomAddresses((prev) =>
        prev.filter((item) => normalizeAddressKey(item) !== key)
      );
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

  const handleStartTimer = useCallback(() => {
    const ts = Date.now();
    setTimerState((prev) => ({
      startedAt: ts,
      accumulatedSeconds: 0,
      isPaused: false,
      sourcePreOrderId: calcState.sourcePreOrderId ?? prev.sourcePreOrderId,
    }));
    setCalcState((prev) =>
      prev.hourlyEnabled ? prev : { ...prev, hourlyEnabled: true }
    );
  }, [calcState.sourcePreOrderId]);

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
    setCalcState((prev) => ({
      ...createInitialCalculatorState(tariffs),
      selectedDate: prev.selectedDate,
    }));
    setTimerState(EMPTY_SHIFT_TIMER_STATE);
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
    const newEntry: IncomeEntry = {
      ...draft,
      id: `${now}-${Math.random().toString(36).slice(2, 7)}`,
      createdAt: new Date().toISOString(),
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
      const ops: Promise<void>[] = [pushEntryCreate(user.uid, newEntry)];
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
    const newEntry: IncomeEntry = {
      ...entry,
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      createdAt: new Date().toISOString(),
    };
    setIncomeEntries((prev) => [newEntry, ...prev]);
    setNewEntriesSinceBackup(incrementNewEntriesSinceBackup(1));

    if (user) {
      setSyncStatus('syncing');
      pushEntryCreate(user.uid, newEntry)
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
    setIncomeEntries((prev) =>
      prev.map((item) => (item.id === updated.id ? updated : item))
    );
    if (user) {
      setSyncStatus('syncing');
      pushEntryUpdate(user.uid, updated)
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
    if (editingId) {
      const existing = preorders.find((p) => p.id === editingId);
      const updated: Preorder = {
        ...draft,
        id: editingId,
        createdAt: existing?.createdAt || new Date().toISOString(),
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
      createdAt: new Date().toISOString(),
    };
    setPreorders((prev) => sortPreorders([...prev, created]));
    if (user) {
      setSyncStatus('syncing');
      pushPreorderCreate(user.uid, created)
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
        <SplashScreen lang={language} />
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
                  className={`inline-flex h-9 w-9 sm:h-11 sm:w-11 items-center justify-center rounded-xl border transition-colors shrink-0 ${
                    user
                      ? syncStatus === 'error'
                        ? 'border-red-400/50 bg-red-500/20 text-red-300'
                        : 'border-emerald-400/50 bg-emerald-500/20 text-emerald-300 hover:bg-emerald-500/30'
                      : 'border-white/15 bg-white/10 text-slate-300 hover:bg-white/20 hover:text-white'
                  }`}
                >
                  {user ? (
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
              authError={authError}
              syncStatus={syncStatus}
              newEntriesSinceBackup={newEntriesSinceBackup}
              backupSnoozeAt={backupSnoozeAt}
              onBackupCompleted={handleBackupCompleted}
              onSnoozeBackupReminder={handleSnoozeBackupReminder}
              onSignInGoogle={handleSignInGoogle}
              onSignOutGoogle={handleSignOutGoogle}
              onManualSync={handleManualSync}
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
      </div>
    </ErrorBoundary>
  );
}

