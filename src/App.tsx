import React, { useEffect, useMemo, useState } from 'react';
import {
  Calculator,
  CalendarDays,
  CheckCircle2,
  Settings,
  Truck,
} from 'lucide-react';
import { CalculatorView } from './components/CalculatorView';
import { EstimateModal } from './components/EstimateModal';
import { IncomeDiaryView } from './components/IncomeDiaryView';
import { OfflineIndicator } from './components/OfflineIndicator';
import { PWAInstallButton } from './components/PWAInstallButton';
import { TariffSettingsModal } from './components/TariffSettingsModal';
import {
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
  loadIncomeEntries,
  loadTariffs,
  saveIncomeEntries,
  saveTariffs,
} from './utils/storage';

type ActiveTab = 'calculator' | 'income';

export default function App() {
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

  const calc = useMemo(
    () => calculateOrder(calcState, tariffs),
    [calcState, tariffs]
  );

  const handleResetCalculator = () => {
    setCalcState((prev) => ({
      ...createInitialCalculatorState(tariffs),
      selectedDate: prev.selectedDate,
    }));
  };

  const handleSaveTariffs = (next: TariffSettings) => {
    setTariffs(next);
    setToastMessage('Тарифы обновлены');
  };

  const handleOpenEstimate = async () => {
    const text = formatEstimateText(calcState, calc, tariffs);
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

    const draft = buildIncomeEntryFromCalculator(calcState, calc);
    const newEntry: IncomeEntry = {
      ...draft,
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      createdAt: new Date().toISOString(),
    };

    setIncomeEntries((prev) => [newEntry, ...prev]);
    setToastMessage(
      `Сохранено +${formatMoney(calc.myShareTotal)} лей в мой доход за ${formatDateRU(
        calcState.selectedDate
      )}!`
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
    setToastMessage(
      `Добавлено +${formatMoney(entry.amount)} лей за ${formatDateRU(entry.date)}`
    );
  };

  const handleUpdateEntry = (updated: IncomeEntry) => {
    setIncomeEntries((prev) =>
      prev.map((item) => (item.id === updated.id ? updated : item))
    );
    setToastMessage('Запись в дневнике обновлена');
  };

  const handleDeleteEntry = (id: string) => {
    setIncomeEntries((prev) => prev.filter((item) => item.id !== id));
  };

  const handleImportBackup = (
    importedEntries: IncomeEntry[],
    importedTariffs: TariffSettings | undefined,
    mode: 'merge' | 'replace'
  ) => {
    if (mode === 'replace') {
      setIncomeEntries(importedEntries);
      if (importedTariffs) {
        setTariffs({ ...DEFAULT_TARIFFS, ...importedTariffs });
      }
      setToastMessage(`Восстановлено записей: ${importedEntries.length}`);
      return;
    }

    setIncomeEntries((prev) => {
      const existingIds = new Set(prev.map((e) => e.id));
      const newOnes = importedEntries.filter((e) => !existingIds.has(e.id));
      return [...newOnes, ...prev];
    });
    if (importedTariffs) {
      setTariffs({ ...DEFAULT_TARIFFS, ...importedTariffs });
    }
    setToastMessage('Данные из копии добавлены');
  };

  return (
    <div className="min-h-screen bg-[#F6F7F9] text-slate-900 flex flex-col">
      <OfflineIndicator />

      {/* Branded Graphite-Black & Yellow Industrial Header */}
      <header className="bg-[#0F172A] text-white">
        <div className="mx-auto flex min-h-[64px] max-w-6xl items-center justify-between gap-3 px-3 py-2.5 sm:px-6">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#FACC15] text-slate-950 shadow-xs">
              <Truck className="h-5 w-5 stroke-[2.25]" />
            </span>
            <div className="min-w-0">
              <h1 className="text-lg sm:text-xl font-extrabold tracking-tight leading-none truncate">
                <span className="text-white">Тяжёлый</span>{' '}
                <span className="text-[#FACC15]">подсчёт</span>
              </h1>
              <p className="mt-1 text-[11px] font-medium text-slate-400 leading-none truncate">
                Тяжёлый случай • Калькулятор грузчиков
              </p>
            </div>
          </div>

          {/* Desktop Tab Switcher */}
          <nav
            aria-label="Основные разделы"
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
              <span>Калькулятор</span>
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
              <span>Мой доход</span>
            </button>
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <PWAInstallButton />
            <button
              type="button"
              onClick={() => setIsSettingsOpen(true)}
              aria-label="Настройки тарифов"
              title="Настройки тарифов"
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
            entries={incomeEntries}
            tariffs={tariffs}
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
        aria-label="Нижняя навигация"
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
            <span className="text-[11px] leading-none">Калькулятор</span>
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
            <span className="text-[11px] leading-none">Мой доход</span>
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
        isOpen={isSettingsOpen}
        tariffs={tariffs}
        onClose={() => setIsSettingsOpen(false)}
        onSave={handleSaveTariffs}
      />

      <EstimateModal
        isOpen={estimateModal.isOpen}
        estimateText={estimateModal.text}
        initialCopied={estimateModal.copied}
        onClose={() =>
          setEstimateModal((prev) => ({ ...prev, isOpen: false }))
        }
      />
    </div>
  );
}
