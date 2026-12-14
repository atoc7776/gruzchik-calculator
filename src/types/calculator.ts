export interface TariffSettings {
  firstHourRate: number; // 250 лей за 1-й час на 1 грузчика
  subsequentHourRate: number; // 200 лей/час далее (50 лей / 15 мин)
  extraFloorRate: number; // 20 лей за этаж выше 5-го за 1 час на 1 грузчика
  pianoBaseRate: number; // 250 лей с 1-го на 1-й за 1 тарифное место
  pianoFloorRate: number; // 50 лей за этаж за 1 тарифное место
  pianoDefaultNorm: number; // 4 тарифных места по умолчанию
  roofingPerRollFloorRate: number; // 20 лей за 1 рулон за 1 этаж
  roofingDefaultRoofSurcharge: number; // 100 лей за выход на крышу
  nightWeekendMultiplier: number; // 2 (×2)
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

export interface CalculatorState {
  selectedDate: string; // YYYY-MM-DD
  loadersCount: number;

  // Block A: Hourly & walk-up
  hourlyEnabled: boolean;
  hours: number;
  minutes: number;
  walkUpEnabled: boolean;
  walkUpFloor: number;
  walkUpHours: number;
  walkUpMinutes: number;
  walkUpSynced: boolean;

  // Block B: Piano & heavy > 80kg
  heavyEnabled: boolean;
  pianoEnabled: boolean;
  pianoNorm: number;
  pianoActualLoaders: number;
  pianoTotalFloors: number;
  heavyItems: HeavyContractItem[];

  // Block В: Roofing (Ruberoid)
  roofingEnabled: boolean;
  rollsCount: number;
  roofingFloor: number;
  roofAccessEnabled: boolean;
  roofAccessFee: number;

  // Block Г: Building materials & debris
  materialsEnabled: boolean;
  materialsFloor: number;
  bags30: MaterialCounter;
  bags40: MaterialCounter;
  drywall: MaterialCounter;

  // Block Д: Multipliers
  doubleRateEnabled: boolean;

  // Internal accounting (only for personal share & income diary)
  tipsAmount: number;
  expensesAmount: number;
  expensesComment: string;
}

export interface CalculationResult {
  // Block A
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
  hourlyTotal: number;
  hourlyPerLoader: number;

  // Block B
  pianoBaseTotal: number;
  pianoFloorsTotal: number;
  pianoTotal: number;
  pianoPerLoader: number;
  heavyItemsTotal: number;
  heavyItemsPerLoader: number;

  // Block В
  roofingRollsTotal: number;
  roofingAccessTotal: number;
  roofingTotal: number;
  roofingPerLoader: number;

  // Block Г
  bags30Total: number;
  bags40Total: number;
  drywallTotal: number;
  materialsTotal: number;
  materialsPerLoader: number;

  // Multipliers & Totals
  sharedLoadersCount: number;
  multiplierActive: boolean;
  multiplierValue: number;
  subtotalOrder: number;
  grandTotal: number;
  baseMyShareTotal: number;
  tipsPerLoader: number;
  expensesPerLoader: number;
  netAdjustmentPerLoader: number;
  myShareTotal: number;
}

export interface IncomeEntry {
  id: string;
  date: string; // YYYY-MM-DD
  amount: number; // Моя доля в леях
  orderTotal?: number; // Полная сумма заказа для справки
  summary: string; // Краткое описание работ
  createdAt: string; // ISO timestamp
}
