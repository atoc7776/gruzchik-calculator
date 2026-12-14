import {
  CalculationResult,
  CalculatorState,
  TariffSettings,
} from '../types/calculator';

export const DEFAULT_TARIFFS: TariffSettings = {
  firstHourRate: 250,
  subsequentHourRate: 200,
  extraFloorRate: 20,
  pianoBaseRate: 250,
  pianoFloorRate: 50,
  pianoDefaultNorm: 4,
  roofingPerRollFloorRate: 20,
  roofingDefaultRoofSurcharge: 100,
  nightWeekendMultiplier: 2,
};

export function getTodayLocalISO(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function createInitialCalculatorState(
  tariffs: TariffSettings = DEFAULT_TARIFFS
): CalculatorState {
  return {
    selectedDate: getTodayLocalISO(),
    loadersCount: 2,

    hourlyEnabled: true,
    hours: 1,
    minutes: 0,
    walkUpEnabled: false,
    walkUpFloor: 6,
    walkUpHours: 1,
    walkUpMinutes: 0,
    walkUpSynced: true,

    heavyEnabled: false,
    pianoEnabled: false,
    pianoNorm: tariffs.pianoDefaultNorm,
    pianoActualLoaders: 2,
    pianoTotalFloors: 2,
    heavyItems: [],

    roofingEnabled: false,
    rollsCount: 10,
    roofingFloor: 5,
    roofAccessEnabled: false,
    roofAccessFee: tariffs.roofingDefaultRoofSurcharge,

    materialsEnabled: false,
    materialsFloor: 5,
    bags30: { price: 0, qty: 0 },
    bags40: { price: 0, qty: 0 },
    drywall: { price: 0, qty: 0 },

    doubleRateEnabled: false,

    tipsAmount: 0,
    expensesAmount: 0,
    expensesComment: '',
  };
}

export function formatMoney(value: number): string {
  const rounded = Math.round(value);
  return rounded.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
}

export function formatDateRU(isoDate: string): string {
  if (!isoDate) return '';
  const parts = isoDate.split('-');
  if (parts.length !== 3) return isoDate;
  return `${parts[2]}.${parts[1]}.${parts[0]}`;
}

export function formatDuration(totalMinutes: number): string {
  const mins = Math.max(0, Math.round(totalMinutes));
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  if (h === 0) return `${m} мин`;
  if (m === 0) return `${h} ч`;
  return `${h} ч ${m} мин`;
}

export function calculateOrder(
  state: CalculatorState,
  tariffs: TariffSettings
): CalculationResult {
  const loaders = Math.max(1, state.loadersCount);
  const pianoActual = Math.max(1, state.pianoActualLoaders);

  const sharedLoadersCount = state.hourlyEnabled
    ? loaders
    : state.heavyEnabled &&
        state.pianoEnabled &&
        !state.roofingEnabled &&
        !state.materialsEnabled &&
        state.heavyItems.length === 0
      ? pianoActual
      : loaders;

  // Block A: Hourly & walk-up
  const rawTotalMinutes = Math.max(0, state.hours * 60 + state.minutes);
  let quarters = 0;
  let subsequentMinutes = 0;
  let billedMinutes = 0;
  const quarterRate = tariffs.subsequentHourRate / 4;
  let firstHourTotal = 0;
  let subsequentTotal = 0;
  let walkUpRawMinutes = 0;
  let walkUpBilledMinutes = 0;
  let elevatorMinutes = 0;
  let paidFloors = 0;
  let walkUpTotal = 0;
  let hourlyTotal = 0;
  let hourlyPerLoader = 0;

  if (state.hourlyEnabled && rawTotalMinutes > 0) {
    const extraMinutes = Math.max(0, rawTotalMinutes - 60);
    quarters = Math.ceil(extraMinutes / 15);
    subsequentMinutes = quarters * 15;
    billedMinutes = 60 + subsequentMinutes;

    const firstHourPerLoader = tariffs.firstHourRate;
    const subsequentPerLoader = quarters * quarterRate;

    firstHourTotal = Math.round(firstHourPerLoader * loaders);
    subsequentTotal = Math.round(subsequentPerLoader * loaders);

    if (state.walkUpEnabled) {
      if (state.walkUpSynced) {
        walkUpRawMinutes = billedMinutes;
        walkUpBilledMinutes = billedMinutes;
      } else {
        walkUpRawMinutes = Math.max(
          0,
          state.walkUpHours * 60 + state.walkUpMinutes
        );
        const roundedWalkUp = Math.ceil(walkUpRawMinutes / 15) * 15;
        walkUpBilledMinutes = Math.min(billedMinutes, roundedWalkUp);
      }

      elevatorMinutes = Math.max(0, billedMinutes - walkUpBilledMinutes);
      paidFloors = Math.max(0, state.walkUpFloor - 5);
      const walkUpPerLoader =
        paidFloors * tariffs.extraFloorRate * (walkUpBilledMinutes / 60);
      walkUpTotal = Math.round(walkUpPerLoader * loaders);
    } else {
      elevatorMinutes = billedMinutes;
    }

    hourlyTotal = firstHourTotal + subsequentTotal + walkUpTotal;
    hourlyPerLoader = Math.round(hourlyTotal / loaders);
  }

  // Block B: Piano & heavy contract items
  let pianoBaseTotal = 0;
  let pianoFloorsTotal = 0;
  let pianoTotal = 0;
  let pianoPerLoader = 0;

  if (state.heavyEnabled && state.pianoEnabled) {
    const norm = Math.max(1, state.pianoNorm);
    const floors = Math.max(0, state.pianoTotalFloors);
    pianoBaseTotal = Math.round(norm * tariffs.pianoBaseRate);
    pianoFloorsTotal = Math.round(norm * floors * tariffs.pianoFloorRate);
    pianoTotal = pianoBaseTotal + pianoFloorsTotal;
    pianoPerLoader = Math.round(pianoTotal / pianoActual);
  }

  let heavyItemsTotal = 0;
  let heavyItemsPerLoader = 0;
  if (state.heavyEnabled && state.heavyItems.length > 0) {
    heavyItemsTotal = Math.round(
      state.heavyItems.reduce((acc, item) => acc + Math.max(0, item.price), 0)
    );
    heavyItemsPerLoader = Math.round(heavyItemsTotal / sharedLoadersCount);
  }

  // Block В: Roofing (Ruberoid)
  let roofingRollsTotal = 0;
  let roofingAccessTotal = 0;
  let roofingTotal = 0;
  let roofingPerLoader = 0;

  if (state.roofingEnabled && state.rollsCount > 0 && state.roofingFloor > 0) {
    roofingRollsTotal = Math.round(
      state.rollsCount * state.roofingFloor * tariffs.roofingPerRollFloorRate
    );
    roofingAccessTotal = state.roofAccessEnabled
      ? Math.round(Math.max(0, state.roofAccessFee))
      : 0;
    roofingTotal = roofingRollsTotal + roofingAccessTotal;
    roofingPerLoader = Math.round(roofingTotal / sharedLoadersCount);
  }

  // Block Г: Building materials & debris
  let bags30Total = 0;
  let bags40Total = 0;
  let drywallTotal = 0;
  let materialsTotal = 0;
  let materialsPerLoader = 0;

  if (state.materialsEnabled) {
    const mFloor = Math.max(1, state.materialsFloor);
    bags30Total = Math.round(
      Math.max(0, state.bags30.qty) * mFloor * Math.max(0, state.bags30.price)
    );
    bags40Total = Math.round(
      Math.max(0, state.bags40.qty) * mFloor * Math.max(0, state.bags40.price)
    );
    drywallTotal = Math.round(
      Math.max(0, state.drywall.qty) * mFloor * Math.max(0, state.drywall.price)
    );
    materialsTotal = bags30Total + bags40Total + drywallTotal;
    materialsPerLoader = Math.round(materialsTotal / sharedLoadersCount);
  }

  // Block Д: Multipliers (×2 for night, weekends, or holidays)
  const multiplierActive = state.doubleRateEnabled;
  const multiplierValue = multiplierActive ? tariffs.nightWeekendMultiplier : 1;

  const subtotalOrder =
    hourlyTotal + pianoTotal + heavyItemsTotal + roofingTotal + materialsTotal;

  const subtotalMyShareExact =
    (hourlyTotal > 0 ? hourlyTotal / loaders : 0) +
    (pianoTotal > 0 ? pianoTotal / pianoActual : 0) +
    (heavyItemsTotal + roofingTotal + materialsTotal) / sharedLoadersCount;

  const grandTotal = Math.round(subtotalOrder * multiplierValue);
  const baseMyShareTotal = Math.round(subtotalMyShareExact * multiplierValue);

  const safeTips = Math.max(0, state.tipsAmount || 0);
  const safeExpenses = Math.max(0, state.expensesAmount || 0);
  const tipsPerLoader = Math.round(safeTips / sharedLoadersCount);
  const expensesPerLoader = Math.round(safeExpenses / sharedLoadersCount);
  const netAdjustmentExact = (safeTips - safeExpenses) / sharedLoadersCount;
  const netAdjustmentPerLoader = Math.round(netAdjustmentExact);
  const myShareTotal = Math.max(
    0,
    Math.round(subtotalMyShareExact * multiplierValue + netAdjustmentExact)
  );

  return {
    rawTotalMinutes,
    quarters,
    subsequentMinutes,
    billedMinutes,
    quarterRate,
    firstHourTotal,
    subsequentTotal,
    walkUpRawMinutes,
    walkUpBilledMinutes,
    elevatorMinutes,
    paidFloors,
    walkUpTotal,
    hourlyTotal,
    hourlyPerLoader,
    pianoBaseTotal,
    pianoFloorsTotal,
    pianoTotal,
    pianoPerLoader,
    heavyItemsTotal,
    heavyItemsPerLoader,
    roofingRollsTotal,
    roofingAccessTotal,
    roofingTotal,
    roofingPerLoader,
    bags30Total,
    bags40Total,
    drywallTotal,
    materialsTotal,
    materialsPerLoader,
    sharedLoadersCount,
    multiplierActive,
    multiplierValue,
    subtotalOrder,
    grandTotal,
    baseMyShareTotal,
    tipsPerLoader,
    expensesPerLoader,
    netAdjustmentPerLoader,
    myShareTotal,
  };
}

interface EstimateSection {
  title: string;
  lines: string[];
}

export function formatEstimateText(
  state: CalculatorState,
  calc: CalculationResult,
  tariffs: TariffSettings
): string {
  const sections: EstimateSection[] = [];

  // 1. Почасовая работа
  if (calc.hourlyTotal > 0) {
    const rawStr = formatDuration(calc.rawTotalMinutes);
    const billedStr = formatDuration(calc.billedMinutes);
    const timeHeader =
      calc.rawTotalMinutes !== calc.billedMinutes && calc.rawTotalMinutes > 60
        ? `${rawStr}, к оплате ${billedStr}`
        : billedStr;

    const lines: string[] = [
      `   • 1-й час (минималка): ${formatMoney(tariffs.firstHourRate)} лей × ${state.loadersCount} чел. = ${formatMoney(calc.firstHourTotal)} лей`,
    ];

    if (calc.subsequentMinutes > 0) {
      const subPerLoader = calc.subsequentTotal / state.loadersCount;
      lines.push(
        `   • Последующее время (${formatDuration(calc.subsequentMinutes)}, тариф ${formatMoney(tariffs.subsequentHourRate)} лей/ч): ${formatMoney(subPerLoader)} лей × ${state.loadersCount} чел. = ${formatMoney(calc.subsequentTotal)} лей`
      );
    }

    if (calc.walkUpTotal > 0) {
      const walkTimeStr = formatDuration(calc.walkUpBilledMinutes);
      if (calc.elevatorMinutes > 0) {
        lines.push(
          `   • Условия работы: ${formatDuration(calc.elevatorMinutes)} на лифте + ${walkTimeStr} пешком на ${state.walkUpFloor}-й этаж`
        );
      } else {
        lines.push(
          `   • Условия работы: ${walkTimeStr} пешком без лифта на ${state.walkUpFloor}-й этаж`
        );
      }
      lines.push(
        `   • Доплата за этажность без лифта (${state.walkUpFloor} эт., ${walkTimeStr} пешком): ${formatMoney(calc.walkUpTotal)} лей`
      );
    }

    sections.push({
      title: `Почасовая работа (${state.loadersCount} грузч., время: ${timeHeader}):`,
      lines,
    });
  }

  // 2. Перенос пианино
  if (calc.pianoTotal > 0) {
    sections.push({
      title: 'Перенос пианино:',
      lines: [
        `   • Расчёт по нормативу нагрузки ${state.pianoNorm} чел. (факт. исполнителей: ${state.pianoActualLoaders} чел.)`,
        `   • База (с 1-го на 1-й этаж): ${formatMoney(tariffs.pianoBaseRate)} лей × ${state.pianoNorm} = ${formatMoney(calc.pianoBaseTotal)} лей`,
        `   • Этажность (${state.pianoTotalFloors} эт. суммарно): ${state.pianoTotalFloors} эт. × ${formatMoney(tariffs.pianoFloorRate)} лей × ${state.pianoNorm} = ${formatMoney(calc.pianoFloorsTotal)} лей`,
        `   • Итого по позиции = ${formatMoney(calc.pianoTotal)} лей`,
      ],
    });
  }

  // 2b. Тяжёлые грузы и сборка мебели (договорные позиции)
  if (calc.heavyItemsTotal > 0) {
    const activeItems = state.heavyItems.filter((i) => i.price > 0);
    sections.push({
      title: 'Тяжёлые грузы (> 80 кг) и сборка мебели:',
      lines: activeItems.map(
        (item) =>
          `   • ${item.title.trim() || 'Договорная работа'}: ${formatMoney(item.price)} лей`
      ),
    });
  }

  // 3. Подъём рубероида
  if (calc.roofingTotal > 0) {
    const lines: string[] = [
      `   • ${state.rollsCount} рул. × ${state.roofingFloor} эт. × ${formatMoney(tariffs.roofingPerRollFloorRate)} лей = ${formatMoney(calc.roofingRollsTotal)} лей`,
    ];
    if (calc.roofingAccessTotal > 0) {
      lines.push(
        `   • Выход и подъём на крышу = ${formatMoney(calc.roofingAccessTotal)} лей`
      );
    }
    sections.push({
      title: 'Подъём рубероида:',
      lines,
    });
  }

  // 4. Стройматериалы и вынос мусора
  if (calc.materialsTotal > 0) {
    const mFloor = Math.max(1, state.materialsFloor);
    const lines: string[] = [];
    if (calc.bags30Total > 0) {
      lines.push(
        `   • Мешки до 30 кг: ${state.bags30.qty} шт. × ${mFloor} эт. × ${formatMoney(state.bags30.price)} лей = ${formatMoney(calc.bags30Total)} лей`
      );
    }
    if (calc.bags40Total > 0) {
      lines.push(
        `   • Мешки от 40 кг и выше: ${state.bags40.qty} шт. × ${mFloor} эт. × ${formatMoney(state.bags40.price)} лей = ${formatMoney(calc.bags40Total)} лей`
      );
    }
    if (calc.drywallTotal > 0) {
      lines.push(
        `   • Листы гипсокартона: ${state.drywall.qty} шт. × ${mFloor} эт. × ${formatMoney(state.drywall.price)} лей = ${formatMoney(calc.drywallTotal)} лей`
      );
    }
    sections.push({
      title: `Стройматериалы и вынос мусора (${mFloor} эт.):`,
      lines,
    });
  }

  // 5. Повышающий тариф
  if (calc.multiplierActive && calc.subtotalOrder > 0) {
    sections.push({
      title: `Повышающий тариф (Ночь / Выходной ×${calc.multiplierValue}): применён`,
      lines: [],
    });
  }

  const useNumbering = sections.length >= 2;
  const bodyLines: string[] = [];

  sections.forEach((sec, idx) => {
    const heading = useNumbering ? `${idx + 1}. ${sec.title}` : sec.title;
    bodyLines.push(heading);
    sec.lines.forEach((line) => bodyLines.push(line));
  });

  if (bodyLines.length === 0) {
    bodyLines.push('Работы не выбраны');
  }

  return [
    'СМЕТА-РАСЧЁТ УСЛУГ ГРУЗЧИКОВ',
    `Дата: ${formatDateRU(state.selectedDate)}`,
    '----------------------------------------',
    ...bodyLines,
    '----------------------------------------',
    `ИТОГО К ОПЛАТЕ: ${formatMoney(calc.grandTotal)} лей`,
  ].join('\n');
}

export function buildOrderSummaryLabel(
  state: CalculatorState,
  calc: CalculationResult
): string {
  const parts: string[] = [];
  if (calc.hourlyTotal > 0) {
    parts.push(
      `Почасовая (${formatDuration(calc.rawTotalMinutes)}, ${state.loadersCount} чел.)`
    );
  }
  if (calc.pianoTotal > 0) {
    parts.push(`Пианино (${state.pianoTotalFloors} эт.)`);
  }
  if (calc.heavyItemsTotal > 0) {
    parts.push(
      `Тяжести/сборка (${state.heavyItems.filter((i) => i.price > 0).length})`
    );
  }
  if (calc.roofingTotal > 0) {
    parts.push(`Рубероид (${state.rollsCount} рул.)`);
  }
  if (calc.materialsTotal > 0) {
    parts.push(`Стройматериалы/мусор (${state.materialsFloor} эт.)`);
  }
  if (calc.multiplierActive && parts.length > 0) {
    parts.push(`×${calc.multiplierValue}`);
  }
  if (calc.tipsPerLoader > 0) {
    parts.push(`чаевые +${formatMoney(calc.tipsPerLoader)}`);
  }
  if (calc.expensesPerLoader > 0) {
    const comment = state.expensesComment.trim();
    parts.push(
      comment
        ? `расход −${formatMoney(calc.expensesPerLoader)} (${comment})`
        : `расход −${formatMoney(calc.expensesPerLoader)}`
    );
  }
  return parts.length > 0 ? parts.join(' · ') : 'Заказ грузчика';
}
