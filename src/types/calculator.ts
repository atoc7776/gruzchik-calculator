export type AppLanguage = 'ru' | 'ro';

export interface TariffSettings {
  firstHourRate: number; // 250 лей за 1-й час на 1 грузчика
  subsequentHourRate: number; // 200 лей/час далее (50 лей / 15 мин)
  extraFloorRate: number; // 20 лей за этаж выше 5-го за 1 час на 1 грузчика
  pianoBaseRate: number; // 250 лей с 1-го на 1-й за 1 тарифное место
  pianoFloorRate: number; // 50 лей за этаж за 1 тарифное место
  pianoDefaultNorm: number; // 4 тарифных места по умолчанию
  roofingPerRollFloorRate: number; // 20 лей за 1 рулон за 1 этаж
  roofingDefaultRoofSurcharge: number; // 100 лей/чел за подъём на крышу
  nightWeekendMultiplier: number; // 2 (×2)
  suburbPerLoaderRate: number; // 100 лей/чел за Пригород Кишинёва
}

export interface HeavyContractItem {
  id: string;
  title: string;
  price: number;
}

export interface MaterialCounter {
  price: number;
  qty: number;
}

export interface HourlyMemberDuration {
  hours: number;
  minutes: number;
}

export type WorkBlockType = 'hourly' | 'materials' | 'roofing' | 'piano';

export interface CalculatorState {
  selectedDate: string; // YYYY-MM-DD

  // Block 1: Hourly & walk-up (Основной, автономный)
  hourlyEnabled: boolean;
  hourlyLoadersCount: number;
  hours: number;
  minutes: number;
  hourlyIndividualEnabled: boolean;
  hourlyMemberDurations: HourlyMemberDuration[];
  hourlyMyMemberIndex: number;
  walkUpEnabled: boolean;
  walkUpFloor: number;
  walkUpHours: number;
  walkUpMinutes: number;
  walkUpSynced: boolean;
  hourlyHeavyEnabled: boolean;
  hourlyHeavySurcharge: number;
  hourlyHeavyComment: string;
  hourlyTips: number;
  hourlyTipsComment: string;

  // Block 2: Building materials & debris (автономный)
  materialsEnabled: boolean;
  materialsLoadersCount: number;
  materialsFloor: number;
  bags30: MaterialCounter;
  bags40: MaterialCounter;
  drywall: MaterialCounter;
  materialsTips: number;
  materialsTipsComment: string;

  // Block 3: Roofing / Ruberoid (автономный)
  roofingEnabled: boolean;
  roofingLoadersCount: number;
  rollsCount: number;
  roofingFloor: number;
  roofAccessEnabled: boolean;
  roofAccessFeePerLoader: number;
  roofingTips: number;
  roofingTipsComment: string;

  // Block 4: Piano & heavy > 80kg (автономный)
  heavyEnabled: boolean;
  heavyLoadersCount: number;
  pianoEnabled: boolean;
  pianoNorm: number;
  pianoTotalFloors: number;
  heavyItems: HeavyContractItem[];
  heavyTips: number;
  heavyTipsComment: string;

  // Additional conditions / Surcharges panel
  doubleRateEnabled: boolean;
  suburbEnabled: boolean;
  address: string;
  source: string;
  orderComment: string;
  sourcePreOrderId?: string;
}

export interface ShiftTimerState {
  startedAt: number | null;
  accumulatedSeconds: number;
  isPaused: boolean;
  sourcePreOrderId?: string;
}

export interface CalculationResult {
  // Block 1: Hourly
  rawTotalMinutes: number;
  quarters: number;
  subsequentMinutes: number;
  billedMinutes: number;
  quarterRate: number;
  firstHourTotal: number;
  subsequentTotal: number;
  walkUpRawMinutes: number;
  walkUpBilledMinutes: number;
  elevatorMinutes: number;
  paidFloors: number;
  walkUpTotal: number;
  hourlyHeavyTotal: number;
  hourlyTotal: number;
  hourlyPerLoader: number;
  hourlyMemberTotals: number[];
  hourlyMemberBilledMinutes: number[];
  hourlyMyShareExact: number;

  // Block 2: Materials
  bags30Total: number;
  bags40Total: number;
  drywallTotal: number;
  materialsTotal: number;
  materialsPerLoader: number;

  // Block 3: Ruberoid
  roofingRollsTotal: number;
  roofingAccessTotal: number;
  roofingTotal: number;
  roofingPerLoader: number;

  // Block 4: Piano & heavy
  pianoBaseTotal: number;
  pianoFloorsTotal: number;
  pianoTotal: number;
  pianoPerLoader: number;
  heavyItemsTotal: number;
  heavyItemsPerLoader: number;

  // Surcharges & Totals
  baseWorksTotal: number;
  multipliedBaseWorksTotal: number;
  multiplierActive: boolean;
  multiplierValue: number;
  suburbLoadersCount: number;
  suburbTotal: number;
  activeLoadersCount: number;
  grandTotal: number;
  baseMyShareTotal: number;
  tipsTotal: number;
  tipsPerLoader: number;
  combinedTipsComment: string;
  myShareTotal: number;
}

export interface IncomeEntryDetails {
  workType: WorkBlockType;
  loadersCount: number;
  // Hourly
  hours?: number;
  minutes?: number;
  hourlyIndividualEnabled?: boolean;
  hourlyMemberDurations?: HourlyMemberDuration[];
  hourlyMyMemberIndex?: number;
  walkUpEnabled?: boolean;
  walkUpFloor?: number;
  walkUpHours?: number;
  walkUpMinutes?: number;
  walkUpSynced?: boolean;
  hourlyHeavyEnabled?: boolean;
  hourlyHeavySurcharge?: number;
  hourlyHeavyComment?: string;
  // Materials
  materialsFloor?: number;
  bags30?: MaterialCounter;
  bags40?: MaterialCounter;
  drywall?: MaterialCounter;
  // Ruberoid
  rollsCount?: number;
  roofingFloor?: number;
  roofAccessEnabled?: boolean;
  roofAccessFeePerLoader?: number;
  // Piano / Heavy
  pianoEnabled?: boolean;
  pianoNorm?: number;
  pianoTotalFloors?: number;
  heavyItems?: HeavyContractItem[];
  // Surcharges
  doubleRateEnabled: boolean;
  suburbEnabled: boolean;
}

export interface IncomeEntry {
  id: string;
  date: string; // YYYY-MM-DD
  amount: number; // Моя доля в леях
  orderTotal?: number; // Полная сумма заказа для справки
  summary: string; // Краткое описание работ
  createdAt: string; // ISO timestamp
  updatedAt?: string; // ISO timestamp последнего изменения

  tipsTotal?: number; // Общая сумма чаевых по заказу
  tipsPerLoader?: number; // Доля чаевых на 1 грузчика
  tipsComment?: string; // Комментарий к чаевым
  address?: string; // Адрес заказа
  source?: string; // От кого / источник заказа
  orderComment?: string; // Общий комментарий к заказу (легаси / заметка предзаказа)
  loadersCount?: number;
  doubleRateEnabled?: boolean;
  suburbEnabled?: boolean;
  roofAccessEnabled?: boolean;
  details?: IncomeEntryDetails;
}

export interface Preorder {
  id: string;
  orderDate: string; // YYYY-MM-DD
  orderTime: string; // HH:MM
  alarmTime?: string; // Legacy optional HH:MM
  address: string;
  source?: string; // От кого / источник заказа
  comment?: string;
  createdAt: string; // ISO timestamp
  updatedAt?: string; // ISO timestamp последнего изменения
}
