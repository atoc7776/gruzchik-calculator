import {
  CalculationResult,
  CalculatorState,
  IncomeEntry,
  IncomeEntryDetails,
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
  suburbPerLoaderRate: 100,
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

    hourlyEnabled: true,
    hourlyLoadersCount: 2,
    hours: 1,
    minutes: 0,
    walkUpEnabled: false,
    walkUpFloor: 6,
    walkUpHours: 1,
    walkUpMinutes: 0,
    walkUpSynced: true,
    hourlyTips: 0,
    hourlyTipsComment: '',

    materialsEnabled: false,
    materialsLoadersCount: 2,
    materialsFloor: 5,
    bags30: { price: 0, qty: 0 },
    bags40: { price: 0, qty: 0 },
    drywall: { price: 0, qty: 0 },
    materialsTips: 0,
    materialsTipsComment: '',

    roofingEnabled: false,
    roofingLoadersCount: 2,
    rollsCount: 10,
    roofingFloor: 5,
    roofAccessEnabled: false,
    roofAccessFeePerLoader: tariffs.roofingDefaultRoofSurcharge,
    roofingTips: 0,
    roofingTipsComment: '',

    heavyEnabled: false,
    heavyLoadersCount: 2,
    pianoEnabled: false,
    pianoNorm: tariffs.pianoDefaultNorm,
    pianoTotalFloors: 2,
    heavyItems: [],
    heavyTips: 0,
    heavyTipsComment: '',

    doubleRateEnabled: false,
    suburbEnabled: false,
    orderComment: '',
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

export function pluralizeRU(
  n: number,
  one: string,
  few: string,
  many: string
): string {
  const abs = Math.abs(Math.floor(n));
  const mod100 = abs % 100;
  if (mod100 >= 11 && mod100 <= 19) return many;
  const mod10 = abs % 10;
  if (mod10 === 1) return one;
  if (mod10 >= 2 && mod10 <= 4) return few;
  return many;
}

export function formatElapsedSpoken(elapsedSeconds: number): string {
  const totalMinutes = Math.max(0, Math.floor(elapsedSeconds / 60));
  const h = Math.floor(totalMinutes / 60);
  const m = totalMinutes % 60;

  if (h === 0) {
    return `Идёт первый час (минималка) · Прошло ${m} ${pluralizeRU(
      m,
      'минута',
      'минуты',
      'минут'
    )}`;
  }

  const hLabel = `${h} ${pluralizeRU(h, 'час', 'часа', 'часов')}`;
  if (m === 0) {
    return `Прошло ${hLabel}`;
  }
  const mLabel = `${m} ${pluralizeRU(m, 'минута', 'минуты', 'минут')}`;
  return `Прошло ${hLabel} и ${mLabel}`;
}

export function calculateOrder(
  state: CalculatorState,
  tariffs: TariffSettings
): CalculationResult {
  const hourlyLoaders = Math.max(1, state.hourlyLoadersCount);
  const materialsLoaders = Math.max(1, state.materialsLoadersCount);
  const roofingLoaders = Math.max(1, state.roofingLoadersCount);
  const heavyLoaders = Math.max(1, state.heavyLoadersCount);

  // Block 1: Hourly & walk-up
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

    firstHourTotal = Math.round(firstHourPerLoader * hourlyLoaders);
    subsequentTotal = Math.round(subsequentPerLoader * hourlyLoaders);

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
      walkUpTotal = Math.round(walkUpPerLoader * hourlyLoaders);
    } else {
      elevatorMinutes = billedMinutes;
    }

    hourlyTotal = firstHourTotal + subsequentTotal + walkUpTotal;
    hourlyPerLoader = Math.round(hourlyTotal / hourlyLoaders);
  }

  // Block 2: Building materials & debris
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
    materialsPerLoader = Math.round(materialsTotal / materialsLoaders);
  }

  // Block 3: Roofing (Ruberoid)
  let roofingRollsTotal = 0;
  let roofingAccessTotal = 0;
  let roofingTotal = 0;
  let roofingPerLoader = 0;

  if (state.roofingEnabled) {
    if (state.rollsCount > 0 && state.roofingFloor > 0) {
      roofingRollsTotal = Math.round(
        state.rollsCount * state.roofingFloor * tariffs.roofingPerRollFloorRate
      );
    }
    if (state.roofAccessEnabled && (state.rollsCount > 0 || state.roofAccessFeePerLoader > 0)) {
      roofingAccessTotal = Math.round(
        Math.max(0, state.roofAccessFeePerLoader) * roofingLoaders
      );
    }
    roofingTotal = roofingRollsTotal + roofingAccessTotal;
    roofingPerLoader = Math.round(roofingTotal / roofingLoaders);
  }

  // Block 4: Piano & heavy contract items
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
    pianoPerLoader = Math.round(pianoTotal / heavyLoaders);
  }

  let heavyItemsTotal = 0;
  let heavyItemsPerLoader = 0;
  if (state.heavyEnabled && state.heavyItems.length > 0) {
    heavyItemsTotal = Math.round(
      state.heavyItems.reduce((acc, item) => acc + Math.max(0, item.price), 0)
    );
    heavyItemsPerLoader = Math.round(heavyItemsTotal / heavyLoaders);
  }

  // Determine primary active loaders count for suburb surcharge & summary
  const activeLoadersCount =
    hourlyTotal > 0
      ? hourlyLoaders
      : materialsTotal > 0
        ? materialsLoaders
        : roofingTotal > 0
          ? roofingLoaders
          : pianoTotal + heavyItemsTotal > 0
            ? heavyLoaders
            : state.hourlyEnabled
              ? hourlyLoaders
              : state.materialsEnabled
                ? materialsLoaders
                : state.roofingEnabled
                  ? roofingLoaders
                  : state.heavyEnabled
                    ? heavyLoaders
                    : 2;

  // Base works total (subject to ×2 multiplier)
  const baseWorksTotal =
    hourlyTotal +
    materialsTotal +
    roofingRollsTotal +
    pianoTotal +
    heavyItemsTotal;

  const multiplierActive = state.doubleRateEnabled;
  const multiplierValue = multiplierActive ? tariffs.nightWeekendMultiplier : 1;
  const multipliedBaseWorksTotal = Math.round(baseWorksTotal * multiplierValue);

  // Per-loader surcharges (NEVER doubled by ×2)
  const suburbLoadersCount = activeLoadersCount;
  const suburbTotal = state.suburbEnabled
    ? Math.round(tariffs.suburbPerLoaderRate * suburbLoadersCount)
    : 0;

  // Client total (NO tips included)
  const grandTotal =
    multipliedBaseWorksTotal + roofingAccessTotal + suburbTotal;

  // Personal share calculation
  const baseWorksShareExact =
    ((hourlyTotal > 0 ? hourlyTotal / hourlyLoaders : 0) +
      (materialsTotal > 0 ? materialsTotal / materialsLoaders : 0) +
      (roofingRollsTotal > 0 ? roofingRollsTotal / roofingLoaders : 0) +
      (pianoTotal + heavyItemsTotal > 0
        ? (pianoTotal + heavyItemsTotal) / heavyLoaders
        : 0)) *
    multiplierValue;

  const roofAccessShareExact =
    roofingAccessTotal > 0 ? roofingAccessTotal / roofingLoaders : 0;
  const suburbShareExact = state.suburbEnabled
    ? tariffs.suburbPerLoaderRate
    : 0;

  const baseMyShareTotal = Math.round(
    baseWorksShareExact + roofAccessShareExact + suburbShareExact
  );

  // Embedded tips (NOT doubled by ×2, split by each block's own loadersCount)
  const hTips = state.hourlyEnabled ? Math.max(0, state.hourlyTips || 0) : 0;
  const mTips = state.materialsEnabled
    ? Math.max(0, state.materialsTips || 0)
    : 0;
  const rTips = state.roofingEnabled ? Math.max(0, state.roofingTips || 0) : 0;
  const pTips = state.heavyEnabled ? Math.max(0, state.heavyTips || 0) : 0;

  const tipsTotal = Math.round(hTips + mTips + rTips + pTips);
  const tipsShareExact =
    hTips / hourlyLoaders +
    mTips / materialsLoaders +
    rTips / roofingLoaders +
    pTips / heavyLoaders;
  const tipsPerLoader = Math.round(tipsShareExact);

  const tipComments = [
    state.hourlyEnabled ? state.hourlyTipsComment.trim() : '',
    state.materialsEnabled ? state.materialsTipsComment.trim() : '',
    state.roofingEnabled ? state.roofingTipsComment.trim() : '',
    state.heavyEnabled ? state.heavyTipsComment.trim() : '',
  ].filter(Boolean);
  const combinedTipsComment = tipComments.join('; ');

  const myShareTotal = Math.round(
    baseWorksShareExact +
      roofAccessShareExact +
      suburbShareExact +
      tipsShareExact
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

    bags30Total,
    bags40Total,
    drywallTotal,
    materialsTotal,
    materialsPerLoader,

    roofingRollsTotal,
    roofingAccessTotal,
    roofingTotal,
    roofingPerLoader,

    pianoBaseTotal,
    pianoFloorsTotal,
    pianoTotal,
    pianoPerLoader,
    heavyItemsTotal,
    heavyItemsPerLoader,

    baseWorksTotal,
    multipliedBaseWorksTotal,
    multiplierActive,
    multiplierValue,
    suburbLoadersCount,
    suburbTotal,
    activeLoadersCount,
    grandTotal,
    baseMyShareTotal,
    tipsTotal,
    tipsPerLoader,
    combinedTipsComment,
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
      `   • 1-й час (минималка): ${formatMoney(tariffs.firstHourRate)} лей × ${state.hourlyLoadersCount} чел. = ${formatMoney(calc.firstHourTotal)} лей`,
    ];

    if (calc.subsequentMinutes > 0) {
      const subPerLoader = calc.subsequentTotal / state.hourlyLoadersCount;
      lines.push(
        `   • Последующее время (${formatDuration(calc.subsequentMinutes)}, тариф ${formatMoney(tariffs.subsequentHourRate)} лей/ч): ${formatMoney(subPerLoader)} лей × ${state.hourlyLoadersCount} чел. = ${formatMoney(calc.subsequentTotal)} лей`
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
      title: `Почасовая работа (${state.hourlyLoadersCount} грузч., время: ${timeHeader}):`,
      lines,
    });
  }

  // 2. Стройматериалы и вынос мусора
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
      title: `Стройматериалы и вынос мусора (${state.materialsLoadersCount} грузч., ${mFloor} эт.):`,
      lines,
    });
  }

  // 3. Подъём рубероида
  if (calc.roofingTotal > 0) {
    const lines: string[] = [];
    if (calc.roofingRollsTotal > 0) {
      lines.push(
        `   • ${state.rollsCount} рул. × ${state.roofingFloor} эт. × ${formatMoney(tariffs.roofingPerRollFloorRate)} лей = ${formatMoney(calc.roofingRollsTotal)} лей`
      );
    }
    if (calc.roofingAccessTotal > 0) {
      lines.push(
        `   • Подъём на крышу (${state.roofingLoadersCount} чел. × ${formatMoney(state.roofAccessFeePerLoader)} лей) = ${formatMoney(calc.roofingAccessTotal)} лей`
      );
    }
    sections.push({
      title: `Подъём рубероида (${state.roofingLoadersCount} грузч.):`,
      lines,
    });
  }

  // 4. Перенос пианино
  if (calc.pianoTotal > 0) {
    sections.push({
      title: 'Перенос пианино:',
      lines: [
        `   • Расчёт по нормативу нагрузки ${state.pianoNorm} чел. (факт. исполнителей: ${state.heavyLoadersCount} чел.)`,
        `   • База (с 1-го на 1-й этаж): ${formatMoney(tariffs.pianoBaseRate)} лей × ${state.pianoNorm} = ${formatMoney(calc.pianoBaseTotal)} лей`,
        `   • Этажность (${state.pianoTotalFloors} эт. суммарно): ${state.pianoTotalFloors} эт. × ${formatMoney(tariffs.pianoFloorRate)} лей × ${state.pianoNorm} = ${formatMoney(calc.pianoFloorsTotal)} лей`,
        `   • Итого по позиции = ${formatMoney(calc.pianoTotal)} лей`,
      ],
    });
  }

  // 4b. Тяжёлые грузы и сборка мебели (договорные позиции)
  if (calc.heavyItemsTotal > 0) {
    const activeItems = state.heavyItems.filter((i) => i.price > 0);
    sections.push({
      title: `Тяжёлые грузы (> 80 кг) и сборка мебели (${state.heavyLoadersCount} грузч.):`,
      lines: activeItems.map(
        (item) =>
          `   • ${item.title.trim() || 'Договорная работа'}: ${formatMoney(item.price)} лей`
      ),
    });
  }

  // 5. Надбавки
  if (calc.multiplierActive && calc.baseWorksTotal > 0) {
    sections.push({
      title: `Тариф ×${calc.multiplierValue} (ночь / выходной): базовая стоимость работ ${formatMoney(calc.baseWorksTotal)} × ${calc.multiplierValue} = ${formatMoney(calc.multipliedBaseWorksTotal)} лей`,
      lines: [],
    });
  }

  if (calc.suburbTotal > 0) {
    sections.push({
      title: `Пригород Кишинёва (${calc.suburbLoadersCount} чел. × ${formatMoney(tariffs.suburbPerLoaderRate)} лей): ${formatMoney(calc.suburbTotal)} лей`,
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
      `Почасовая (${formatDuration(calc.rawTotalMinutes)}, ${state.hourlyLoadersCount} чел.)`
    );
  }
  if (calc.materialsTotal > 0) {
    parts.push(
      `Стройматериалы (${state.materialsFloor} эт., ${state.materialsLoadersCount} чел.)`
    );
  }
  if (calc.roofingTotal > 0) {
    parts.push(
      `Рубероид (${state.rollsCount} рул., ${state.roofingLoadersCount} чел.)`
    );
  }
  if (calc.pianoTotal > 0) {
    parts.push(
      `Пианино (${state.pianoTotalFloors} эт., ${state.heavyLoadersCount} чел.)`
    );
  }
  if (calc.heavyItemsTotal > 0) {
    parts.push(
      `Тяжести/сборка (${state.heavyItems.filter((i) => i.price > 0).length})`
    );
  }
  if (calc.multiplierActive && calc.baseWorksTotal > 0) {
    parts.push(`Тариф ×${calc.multiplierValue}`);
  }
  if (calc.suburbTotal > 0) {
    parts.push('Пригород');
  }
  if (calc.roofingAccessTotal > 0) {
    parts.push('Крыша');
  }
  return parts.length > 0 ? parts.join(' · ') : 'Заказ грузчика';
}

export function extractPrimaryIncomeDetails(
  state: CalculatorState,
  calc: CalculationResult
): IncomeEntryDetails | undefined {
  if (calc.hourlyTotal > 0) {
    return {
      workType: 'hourly',
      loadersCount: state.hourlyLoadersCount,
      hours: state.hours,
      minutes: state.minutes,
      walkUpEnabled: state.walkUpEnabled,
      walkUpFloor: state.walkUpFloor,
      walkUpHours: state.walkUpHours,
      walkUpMinutes: state.walkUpMinutes,
      walkUpSynced: state.walkUpSynced,
      doubleRateEnabled: state.doubleRateEnabled,
      suburbEnabled: state.suburbEnabled,
    };
  }
  if (calc.materialsTotal > 0) {
    return {
      workType: 'materials',
      loadersCount: state.materialsLoadersCount,
      materialsFloor: state.materialsFloor,
      bags30: { ...state.bags30 },
      bags40: { ...state.bags40 },
      drywall: { ...state.drywall },
      doubleRateEnabled: state.doubleRateEnabled,
      suburbEnabled: state.suburbEnabled,
    };
  }
  if (calc.roofingTotal > 0) {
    return {
      workType: 'roofing',
      loadersCount: state.roofingLoadersCount,
      rollsCount: state.rollsCount,
      roofingFloor: state.roofingFloor,
      roofAccessEnabled: state.roofAccessEnabled,
      roofAccessFeePerLoader: state.roofAccessFeePerLoader,
      doubleRateEnabled: state.doubleRateEnabled,
      suburbEnabled: state.suburbEnabled,
    };
  }
  if (calc.pianoTotal > 0 || calc.heavyItemsTotal > 0) {
    return {
      workType: 'piano',
      loadersCount: state.heavyLoadersCount,
      pianoEnabled: state.pianoEnabled,
      pianoNorm: state.pianoNorm,
      pianoTotalFloors: state.pianoTotalFloors,
      heavyItems: state.heavyItems.map((i) => ({ ...i })),
      doubleRateEnabled: state.doubleRateEnabled,
      suburbEnabled: state.suburbEnabled,
    };
  }
  return undefined;
}

export function buildCalculatorStateFromDetails(
  details: IncomeEntryDetails,
  tipsTotal: number,
  tipsComment: string,
  orderComment: string,
  tariffs: TariffSettings
): CalculatorState {
  const base = createInitialCalculatorState(tariffs);
  base.hourlyEnabled = details.workType === 'hourly';
  base.materialsEnabled = details.workType === 'materials';
  base.roofingEnabled = details.workType === 'roofing';
  base.heavyEnabled = details.workType === 'piano';
  base.doubleRateEnabled = details.doubleRateEnabled;
  base.suburbEnabled = details.suburbEnabled;
  base.orderComment = orderComment;

  const loaders = Math.max(1, details.loadersCount || 2);

  if (details.workType === 'hourly') {
    base.hourlyLoadersCount = loaders;
    base.hours = details.hours ?? 1;
    base.minutes = details.minutes ?? 0;
    base.walkUpEnabled = Boolean(details.walkUpEnabled);
    base.walkUpFloor = details.walkUpFloor ?? 6;
    base.walkUpHours = details.walkUpHours ?? 1;
    base.walkUpMinutes = details.walkUpMinutes ?? 0;
    base.walkUpSynced = details.walkUpSynced ?? true;
    base.hourlyTips = tipsTotal;
    base.hourlyTipsComment = tipsComment;
  } else if (details.workType === 'materials') {
    base.materialsLoadersCount = loaders;
    base.materialsFloor = details.materialsFloor ?? 5;
    base.bags30 = details.bags30 ? { ...details.bags30 } : { price: 0, qty: 0 };
    base.bags40 = details.bags40 ? { ...details.bags40 } : { price: 0, qty: 0 };
    base.drywall = details.drywall
      ? { ...details.drywall }
      : { price: 0, qty: 0 };
    base.materialsTips = tipsTotal;
    base.materialsTipsComment = tipsComment;
  } else if (details.workType === 'roofing') {
    base.roofingLoadersCount = loaders;
    base.rollsCount = details.rollsCount ?? 10;
    base.roofingFloor = details.roofingFloor ?? 5;
    base.roofAccessEnabled = Boolean(details.roofAccessEnabled);
    base.roofAccessFeePerLoader =
      details.roofAccessFeePerLoader ?? tariffs.roofingDefaultRoofSurcharge;
    base.roofingTips = tipsTotal;
    base.roofingTipsComment = tipsComment;
  } else if (details.workType === 'piano') {
    base.heavyLoadersCount = loaders;
    base.pianoEnabled = details.pianoEnabled ?? true;
    base.pianoNorm = details.pianoNorm ?? tariffs.pianoDefaultNorm;
    base.pianoTotalFloors = details.pianoTotalFloors ?? 2;
    base.heavyItems = details.heavyItems
      ? details.heavyItems.map((i) => ({ ...i }))
      : [];
    base.heavyTips = tipsTotal;
    base.heavyTipsComment = tipsComment;
  }

  return base;
}

export function buildIncomeEntryFromCalculator(
  state: CalculatorState,
  calc: CalculationResult
): Omit<IncomeEntry, 'id' | 'createdAt'> {
  const trimmedTipsComment = calc.combinedTipsComment.trim();
  const trimmedOrderComment = state.orderComment.trim();
  const details = extractPrimaryIncomeDetails(state, calc);

  return {
    date: state.selectedDate,
    amount: calc.myShareTotal,
    orderTotal: calc.grandTotal,
    summary: buildOrderSummaryLabel(state, calc),
    ...(calc.tipsTotal > 0 ? { tipsTotal: calc.tipsTotal } : {}),
    ...(calc.tipsPerLoader > 0 ? { tipsPerLoader: calc.tipsPerLoader } : {}),
    ...(trimmedTipsComment ? { tipsComment: trimmedTipsComment } : {}),
    ...(trimmedOrderComment ? { orderComment: trimmedOrderComment } : {}),
    loadersCount: calc.activeLoadersCount,
    doubleRateEnabled: calc.multiplierActive && calc.baseWorksTotal > 0,
    suburbEnabled: calc.suburbTotal > 0,
    roofAccessEnabled: calc.roofingAccessTotal > 0,
    ...(details ? { details } : {}),
  };
}
