import {
  AppLanguage,
  CalculationResult,
  CalculatorState,
  IncomeEntry,
  IncomeEntryDetails,
  TariffSettings,
} from '../types/calculator';
import { getCurrency, tr } from './i18n';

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

    // Block 1: Hourly & walk-up
    hourlyEnabled: true,
    hourlyLoadersCount: 2,
    hours: 1,
    minutes: 0,
    hourlyIndividualEnabled: false,
    hourlyMemberDurations: [
      { hours: 1, minutes: 0 },
      { hours: 1, minutes: 0 },
    ],
    hourlyMyMemberIndex: 0,
    walkUpEnabled: false,
    walkUpFloor: 6,
    walkUpHours: 1,
    walkUpMinutes: 0,
    walkUpSynced: true,
    hourlyHeavyEnabled: false,
    hourlyHeavySurcharge: 0,
    hourlyHeavyComment: '',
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
    address: '',
    source: '',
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

export function formatDuration(
  totalMinutes: number,
  lang: AppLanguage = 'ru'
): string {
  const mins = Math.max(0, Math.round(totalMinutes));
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  const hUnit = lang === 'ro' ? 'h' : 'ч';
  const mUnit = lang === 'ro' ? 'min' : 'мин';
  if (h === 0) return `${m} ${mUnit}`;
  if (m === 0) return `${h} ${hUnit}`;
  return `${h} ${hUnit} ${m} ${mUnit}`;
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

export function formatElapsedSpoken(
  elapsedSeconds: number,
  lang: AppLanguage = 'ru'
): string {
  const totalMinutes = Math.max(0, Math.floor(elapsedSeconds / 60));
  const h = Math.floor(totalMinutes / 60);
  const m = totalMinutes % 60;

  if (lang === 'ro') {
    if (h === 0) {
      return `Prima oră (tarif minim) · Au trecut ${m} ${m === 1 ? 'minut' : 'minute'}`;
    }
    const hLabel = `${h} ${h === 1 ? 'oră' : 'ore'}`;
    if (m === 0) {
      return `Au trecut ${hLabel}`;
    }
    const mLabel = `${m} ${m === 1 ? 'minut' : 'minute'}`;
    return `Au trecut ${hLabel} și ${mLabel}`;
  }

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
  let hourlyHeavyTotal = 0;
  let hourlyTotal = 0;
  let hourlyPerLoader = 0;
  let hourlyMemberTotals: number[] = [];
  let hourlyMemberBilledMinutes: number[] = [];
  let hourlyMyShareExact = 0;

  const isIndividualHourly = Boolean(state.hourlyIndividualEnabled);

  if (state.hourlyEnabled) {
    if (state.hourlyHeavyEnabled) {
      hourlyHeavyTotal = Math.round(
        Math.max(0, state.hourlyHeavySurcharge || 0)
      );
    }

    if (isIndividualHourly) {
      paidFloors = state.walkUpEnabled ? Math.max(0, state.walkUpFloor - 5) : 0;
      const manualWalkUpRaw = Math.max(
        0,
        state.walkUpHours * 60 + state.walkUpMinutes
      );
      const manualWalkUpRounded = Math.ceil(manualWalkUpRaw / 15) * 15;

      let firstExactSum = 0;
      let subExactSum = 0;
      let walkUpExactSum = 0;
      const memberExactTotals: number[] = [];
      let maxRaw = 0;
      let maxBilled = 0;
      let maxWalkUpBilled = 0;
      const heavyPerLoaderExact = hourlyHeavyTotal / hourlyLoaders;

      for (let i = 0; i < hourlyLoaders; i++) {
        const dur = state.hourlyMemberDurations?.[i];
        const mHours = dur ? Math.max(0, Math.min(24, dur.hours || 0)) : state.hours;
        const mMins = dur ? Math.max(0, Math.min(59, dur.minutes || 0)) : state.minutes;
        const mRaw = Math.max(0, mHours * 60 + mMins);
        if (mRaw > maxRaw) maxRaw = mRaw;

        if (mRaw <= 0) {
          hourlyMemberTotals.push(Math.round(heavyPerLoaderExact));
          hourlyMemberBilledMinutes.push(0);
          memberExactTotals.push(heavyPerLoaderExact);
          continue;
        }

        const extraM = Math.max(0, mRaw - 60);
        const qM = Math.ceil(extraM / 15);
        const billedM = 60 + qM * 15;
        if (billedM > maxBilled) maxBilled = billedM;

        const firstM = tariffs.firstHourRate;
        const subM = qM * quarterRate;

        let wuBilledM = 0;
        let wuM = 0;
        if (state.walkUpEnabled) {
          wuBilledM = state.walkUpSynced
            ? billedM
            : Math.min(billedM, manualWalkUpRounded);
          if (wuBilledM > maxWalkUpBilled) maxWalkUpBilled = wuBilledM;
          wuM = paidFloors * tariffs.extraFloorRate * (wuBilledM / 60);
        }

        const totalMExact = firstM + subM + wuM + heavyPerLoaderExact;
        firstExactSum += firstM;
        subExactSum += subM;
        walkUpExactSum += wuM;
        memberExactTotals.push(totalMExact);
        hourlyMemberTotals.push(Math.round(totalMExact));
        hourlyMemberBilledMinutes.push(billedM);
      }

      firstHourTotal = Math.round(firstExactSum);
      subsequentTotal = Math.round(subExactSum);
      walkUpTotal = Math.round(walkUpExactSum);
      hourlyTotal =
        firstHourTotal + subsequentTotal + walkUpTotal + hourlyHeavyTotal;

      billedMinutes = maxBilled;
      subsequentMinutes = Math.max(0, billedMinutes - 60);
      quarters = Math.ceil(subsequentMinutes / 15);
      walkUpRawMinutes = state.walkUpEnabled
        ? state.walkUpSynced
          ? maxRaw
          : manualWalkUpRaw
        : 0;
      walkUpBilledMinutes = maxWalkUpBilled;
      elevatorMinutes = Math.max(0, billedMinutes - walkUpBilledMinutes);

      const safeMyIdx = Math.min(
        hourlyLoaders - 1,
        Math.max(0, Math.floor(state.hourlyMyMemberIndex || 0))
      );
      hourlyMyShareExact = memberExactTotals[safeMyIdx] ?? 0;
      hourlyPerLoader = Math.round(hourlyMyShareExact);
    } else if (rawTotalMinutes > 0 || hourlyHeavyTotal > 0) {
      if (rawTotalMinutes > 0) {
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
      }

      hourlyTotal =
        firstHourTotal + subsequentTotal + walkUpTotal + hourlyHeavyTotal;
      hourlyPerLoader = Math.round(hourlyTotal / hourlyLoaders);
      hourlyMyShareExact = hourlyTotal / hourlyLoaders;
      hourlyMemberTotals = new Array<number>(hourlyLoaders).fill(hourlyPerLoader);
      hourlyMemberBilledMinutes = new Array<number>(hourlyLoaders).fill(
        billedMinutes
      );
    }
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
    ((hourlyTotal > 0 ? hourlyMyShareExact : 0) +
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
    hourlyHeavyTotal,
    hourlyTotal,
    hourlyPerLoader,
    hourlyMemberTotals,
    hourlyMemberBilledMinutes,
    hourlyMyShareExact,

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
  tariffs: TariffSettings,
  lang: AppLanguage = 'ru'
): string {
  const cur = getCurrency(lang);
  const sections: EstimateSection[] = [];
  const personUnit = tr(lang, 'чел.', 'pers.');
  const floorUnit = tr(lang, 'эт.', 'et.');
  const loaderUnit = tr(lang, 'грузч.', 'hamali');
  const pcsUnit = tr(lang, 'шт.', 'buc.');
  const rollUnit = tr(lang, 'рул.', 'rol.');

  // 1. Почасовая работа / Lucru pe oră
  if (calc.hourlyTotal > 0) {
    if (state.hourlyIndividualEnabled) {
      const loaders = Math.max(1, state.hourlyLoadersCount);
      const lines: string[] = [];
      const paidFloors = state.walkUpEnabled
        ? Math.max(0, state.walkUpFloor - 5)
        : 0;
      const manualWuRaw = Math.max(
        0,
        state.walkUpHours * 60 + state.walkUpMinutes
      );
      const manualWuRounded = Math.ceil(manualWuRaw / 15) * 15;

      for (let i = 0; i < loaders; i++) {
        const dur = state.hourlyMemberDurations?.[i];
        const mRaw = dur
          ? Math.max(0, (dur.hours || 0) * 60 + (dur.minutes || 0))
          : Math.max(0, state.hours * 60 + state.minutes);
        if (mRaw <= 0) continue;

        const billedM = calc.hourlyMemberBilledMinutes[i] ?? 60;
        const subM = Math.max(0, billedM - 60);
        const rawStr = formatDuration(mRaw, lang);
        const billedStr = formatDuration(billedM, lang);
        const timePart =
          mRaw !== billedM && mRaw > 60
            ? tr(
                lang,
                `${rawStr} (к оплате ${billedStr})`,
                `${rawStr} (de achitat ${billedStr})`
              )
            : billedStr;

        const subAmt = Math.round(
          (subM / 15) * (tariffs.subsequentHourRate / 4)
        );
        let wuAmt = 0;
        if (state.walkUpEnabled && paidFloors > 0) {
          const wuBilled = state.walkUpSynced
            ? billedM
            : Math.min(billedM, manualWuRounded);
          wuAmt = Math.round(
            paidFloors * tariffs.extraFloorRate * (wuBilled / 60)
          );
        }
        const memberSum = tariffs.firstHourRate + subAmt + wuAmt;
        const extraPieces: string[] = [
          tr(
            lang,
            `1-й ч ${formatMoney(tariffs.firstHourRate)} ${cur}`,
            `prima h ${formatMoney(tariffs.firstHourRate)} ${cur}`
          ),
        ];
        if (subAmt > 0) {
          extraPieces.push(
            tr(
              lang,
              `далее ${formatDuration(subM, lang)} (${formatMoney(subAmt)} ${cur})`,
              `ulterior ${formatDuration(subM, lang)} (${formatMoney(subAmt)} ${cur})`
            )
          );
        }
        if (wuAmt > 0) {
          extraPieces.push(
            tr(
              lang,
              `пешком ${state.walkUpFloor} эт. (+${formatMoney(wuAmt)} ${cur})`,
              `pe jos et. ${state.walkUpFloor} (+${formatMoney(wuAmt)} ${cur})`
            )
          );
        }

        lines.push(
          tr(
            lang,
            `   • Грузчик №${i + 1} (${timePart}): ${extraPieces.join(' + ')} = ${formatMoney(memberSum)} ${cur}`,
            `   • Hamal №${i + 1} (${timePart}): ${extraPieces.join(' + ')} = ${formatMoney(memberSum)} ${cur}`
          )
        );
      }

      if (calc.hourlyHeavyTotal > 0) {
        const heavyLabel = state.hourlyHeavyComment.trim();
        const heavySuffix = heavyLabel ? ` (${heavyLabel})` : '';
        lines.push(
          tr(
            lang,
            `   • Разовая надбавка за тяжёлый/габаритный предмет${heavySuffix}: ${formatMoney(calc.hourlyHeavyTotal)} ${cur}`,
            `   • Adaos unic obiect greu/voluminos${heavySuffix}: ${formatMoney(calc.hourlyHeavyTotal)} ${cur}`
          )
        );
      }

      sections.push({
        title: tr(
          lang,
          `Почасовая работа (${state.hourlyLoadersCount} ${loaderUnit}, разное время):`,
          `Lucru pe oră (${state.hourlyLoadersCount} ${loaderUnit}, timp individual):`
        ),
        lines,
      });
    } else {
      const rawStr = formatDuration(calc.rawTotalMinutes, lang);
      const billedStr = formatDuration(calc.billedMinutes, lang);
      const timeHeader =
        calc.rawTotalMinutes !== calc.billedMinutes && calc.rawTotalMinutes > 60
          ? tr(
              lang,
              `${rawStr}, к оплате ${billedStr}`,
              `${rawStr}, de achitat ${billedStr}`
            )
          : billedStr;

      const lines: string[] = [];
      if (calc.firstHourTotal > 0) {
        lines.push(
          tr(
            lang,
            `   • 1-й час (минималка): ${formatMoney(tariffs.firstHourRate)} ${cur} × ${state.hourlyLoadersCount} ${personUnit} = ${formatMoney(calc.firstHourTotal)} ${cur}`,
            `   • Prima oră (tarif minim): ${formatMoney(tariffs.firstHourRate)} ${cur} × ${state.hourlyLoadersCount} ${personUnit} = ${formatMoney(calc.firstHourTotal)} ${cur}`
          )
        );
      }

      if (calc.subsequentMinutes > 0) {
        const subPerLoader = calc.subsequentTotal / state.hourlyLoadersCount;
        lines.push(
          tr(
            lang,
            `   • Последующее время (${formatDuration(calc.subsequentMinutes, lang)}, тариф ${formatMoney(tariffs.subsequentHourRate)} ${cur}/ч): ${formatMoney(subPerLoader)} ${cur} × ${state.hourlyLoadersCount} ${personUnit} = ${formatMoney(calc.subsequentTotal)} ${cur}`,
            `   • Timp ulterior (${formatDuration(calc.subsequentMinutes, lang)}, tarif ${formatMoney(tariffs.subsequentHourRate)} ${cur}/h): ${formatMoney(subPerLoader)} ${cur} × ${state.hourlyLoadersCount} ${personUnit} = ${formatMoney(calc.subsequentTotal)} ${cur}`
          )
        );
      }

      if (calc.walkUpTotal > 0) {
        const walkTimeStr = formatDuration(calc.walkUpBilledMinutes, lang);
        if (calc.elevatorMinutes > 0) {
          lines.push(
            tr(
              lang,
              `   • Условия работы: ${formatDuration(calc.elevatorMinutes, lang)} на лифте + ${walkTimeStr} пешком на ${state.walkUpFloor}-й этаж`,
              `   • Condiții de lucru: ${formatDuration(calc.elevatorMinutes, lang)} cu liftul + ${walkTimeStr} pe jos până la etajul ${state.walkUpFloor}`
            )
          );
        } else {
          lines.push(
            tr(
              lang,
              `   • Условия работы: ${walkTimeStr} пешком без лифта на ${state.walkUpFloor}-й этаж`,
              `   • Condiții de lucru: ${walkTimeStr} pe jos fără lift până la etajul ${state.walkUpFloor}`
            )
          );
        }
        lines.push(
          tr(
            lang,
            `   • Доплата за этажность без лифта (${state.walkUpFloor} ${floorUnit}, ${walkTimeStr} пешком): ${formatMoney(calc.walkUpTotal)} ${cur}`,
            `   • Adaos pentru etaje fără lift (${state.walkUpFloor} ${floorUnit}, ${walkTimeStr} pe jos): ${formatMoney(calc.walkUpTotal)} ${cur}`
          )
        );
      }

      if (calc.hourlyHeavyTotal > 0) {
        const heavyLabel = state.hourlyHeavyComment.trim();
        const heavySuffix = heavyLabel ? ` (${heavyLabel})` : '';
        lines.push(
          tr(
            lang,
            `   • Разовая надбавка за тяжёлый/габаритный предмет${heavySuffix}: ${formatMoney(calc.hourlyHeavyTotal)} ${cur}`,
            `   • Adaos unic obiect greu/voluminos${heavySuffix}: ${formatMoney(calc.hourlyHeavyTotal)} ${cur}`
          )
        );
      }

      sections.push({
        title:
          calc.rawTotalMinutes > 0
            ? tr(
                lang,
                `Почасовая работа (${state.hourlyLoadersCount} ${loaderUnit}, время: ${timeHeader}):`,
                `Lucru pe oră (${state.hourlyLoadersCount} ${loaderUnit}, timp: ${timeHeader}):`
              )
            : tr(
                lang,
                `Почасовая работа (${state.hourlyLoadersCount} ${loaderUnit}):`,
                `Lucru pe oră (${state.hourlyLoadersCount} ${loaderUnit}):`
              ),
        lines,
      });
    }
  }

  // 2. Стройматериалы и вынос мусора / Materiale de construcție și evacuare moloz
  if (calc.materialsTotal > 0) {
    const mFloor = Math.max(1, state.materialsFloor);
    const lines: string[] = [];
    if (calc.bags30Total > 0) {
      lines.push(
        tr(
          lang,
          `   • Мешки до 30 кг: ${state.bags30.qty} ${pcsUnit} × ${mFloor} ${floorUnit} × ${formatMoney(state.bags30.price)} ${cur} = ${formatMoney(calc.bags30Total)} ${cur}`,
          `   • Saci până la 30 kg: ${state.bags30.qty} ${pcsUnit} × ${mFloor} ${floorUnit} × ${formatMoney(state.bags30.price)} ${cur} = ${formatMoney(calc.bags30Total)} ${cur}`
        )
      );
    }
    if (calc.bags40Total > 0) {
      lines.push(
        tr(
          lang,
          `   • Мешки от 40 кг и выше: ${state.bags40.qty} ${pcsUnit} × ${mFloor} ${floorUnit} × ${formatMoney(state.bags40.price)} ${cur} = ${formatMoney(calc.bags40Total)} ${cur}`,
          `   • Saci de la 40 kg și mai mult: ${state.bags40.qty} ${pcsUnit} × ${mFloor} ${floorUnit} × ${formatMoney(state.bags40.price)} ${cur} = ${formatMoney(calc.bags40Total)} ${cur}`
        )
      );
    }
    if (calc.drywallTotal > 0) {
      lines.push(
        tr(
          lang,
          `   • Листы гипсокартона: ${state.drywall.qty} ${pcsUnit} × ${mFloor} ${floorUnit} × ${formatMoney(state.drywall.price)} ${cur} = ${formatMoney(calc.drywallTotal)} ${cur}`,
          `   • Foi de gips-carton: ${state.drywall.qty} ${pcsUnit} × ${mFloor} ${floorUnit} × ${formatMoney(state.drywall.price)} ${cur} = ${formatMoney(calc.drywallTotal)} ${cur}`
        )
      );
    }
    sections.push({
      title: tr(
        lang,
        `Стройматериалы и вынос мусора (${state.materialsLoadersCount} ${loaderUnit}, ${mFloor} ${floorUnit}):`,
        `Materiale de construcție și evacuare moloz (${state.materialsLoadersCount} ${loaderUnit}, ${mFloor} ${floorUnit}):`
      ),
      lines,
    });
  }

  // 3. Подъём рубероида / Ridicare ruberoid
  if (calc.roofingTotal > 0) {
    const lines: string[] = [];
    if (calc.roofingRollsTotal > 0) {
      lines.push(
        `   • ${state.rollsCount} ${rollUnit} × ${state.roofingFloor} ${floorUnit} × ${formatMoney(tariffs.roofingPerRollFloorRate)} ${cur} = ${formatMoney(calc.roofingRollsTotal)} ${cur}`
      );
    }
    if (calc.roofingAccessTotal > 0) {
      lines.push(
        tr(
          lang,
          `   • Подъём на крышу (${state.roofingLoadersCount} ${personUnit} × ${formatMoney(state.roofAccessFeePerLoader)} ${cur}) = ${formatMoney(calc.roofingAccessTotal)} ${cur}`,
          `   • Ridicare pe acoperiș (${state.roofingLoadersCount} ${personUnit} × ${formatMoney(state.roofAccessFeePerLoader)} ${cur}) = ${formatMoney(calc.roofingAccessTotal)} ${cur}`
        )
      );
    }
    sections.push({
      title: tr(
        lang,
        `Подъём рубероида (${state.roofingLoadersCount} ${loaderUnit}):`,
        `Ridicare ruberoid (${state.roofingLoadersCount} ${loaderUnit}):`
      ),
      lines,
    });
  }

  // 4. Перенос пианино / Transportare pianină
  if (calc.pianoTotal > 0) {
    sections.push({
      title: tr(lang, 'Перенос пианино:', 'Transportare pianină:'),
      lines: [
        tr(
          lang,
          `   • Расчёт по нормативу нагрузки ${state.pianoNorm} ${personUnit} (факт. исполнителей: ${state.heavyLoadersCount} ${personUnit})`,
          `   • Calcul conform normei de sarcină ${state.pianoNorm} ${personUnit} (hamali efectivi: ${state.heavyLoadersCount} ${personUnit})`
        ),
        tr(
          lang,
          `   • База (с 1-го на 1-й этаж): ${formatMoney(tariffs.pianoBaseRate)} ${cur} × ${state.pianoNorm} = ${formatMoney(calc.pianoBaseTotal)} ${cur}`,
          `   • Bază (de la etajul 1 la etajul 1): ${formatMoney(tariffs.pianoBaseRate)} ${cur} × ${state.pianoNorm} = ${formatMoney(calc.pianoBaseTotal)} ${cur}`
        ),
        tr(
          lang,
          `   • Этажность (${state.pianoTotalFloors} ${floorUnit} суммарно): ${state.pianoTotalFloors} ${floorUnit} × ${formatMoney(tariffs.pianoFloorRate)} ${cur} × ${state.pianoNorm} = ${formatMoney(calc.pianoFloorsTotal)} ${cur}`,
          `   • Etaje (${state.pianoTotalFloors} ${floorUnit} în total): ${state.pianoTotalFloors} ${floorUnit} × ${formatMoney(tariffs.pianoFloorRate)} ${cur} × ${state.pianoNorm} = ${formatMoney(calc.pianoFloorsTotal)} ${cur}`
        ),
        tr(
          lang,
          `   • Итого по позиции = ${formatMoney(calc.pianoTotal)} ${cur}`,
          `   • Total poziție = ${formatMoney(calc.pianoTotal)} ${cur}`
        ),
      ],
    });
  }

  // 4b. Тяжёлые грузы и сборка мебели / Greutăți (> 80 kg) și asamblare mobilă
  if (calc.heavyItemsTotal > 0) {
    const activeItems = state.heavyItems.filter((i) => i.price > 0);
    sections.push({
      title: tr(
        lang,
        `Тяжёлые грузы (> 80 кг) и сборка мебели (${state.heavyLoadersCount} ${loaderUnit}):`,
        `Greutăți (> 80 kg) și asamblare mobilă (${state.heavyLoadersCount} ${loaderUnit}):`
      ),
      lines: activeItems.map(
        (item) =>
          `   • ${item.title.trim() || tr(lang, 'Договорная работа', 'Lucrare negociată')}: ${formatMoney(item.price)} ${cur}`
      ),
    });
  }

  // 5. Надбавки / Adaosuri
  if (calc.multiplierActive && calc.baseWorksTotal > 0) {
    sections.push({
      title: tr(
        lang,
        `Тариф ×${calc.multiplierValue} (ночь / выходной): базовая стоимость работ ${formatMoney(calc.baseWorksTotal)} × ${calc.multiplierValue} = ${formatMoney(calc.multipliedBaseWorksTotal)} ${cur}`,
        `Tarif ×${calc.multiplierValue} (noapte / weekend): costul de bază al lucrărilor ${formatMoney(calc.baseWorksTotal)} × ${calc.multiplierValue} = ${formatMoney(calc.multipliedBaseWorksTotal)} ${cur}`
      ),
      lines: [],
    });
  }

  if (calc.suburbTotal > 0) {
    sections.push({
      title: tr(
        lang,
        `Пригород Кишинёва (${calc.suburbLoadersCount} ${personUnit} × ${formatMoney(tariffs.suburbPerLoaderRate)} ${cur}): ${formatMoney(calc.suburbTotal)} ${cur}`,
        `Suburbia Chișinău (${calc.suburbLoadersCount} ${personUnit} × ${formatMoney(tariffs.suburbPerLoaderRate)} ${cur}): ${formatMoney(calc.suburbTotal)} ${cur}`
      ),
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
    bodyLines.push(tr(lang, 'Работы не выбраны', 'Nu au fost selectate lucrări'));
  }

  return [
    tr(lang, 'СМЕТА-РАСЧЁТ УСЛУГ ГРУЗЧИКОВ', 'DEVIZ DE CALCUL SERVICII HAMALI'),
    `${tr(lang, 'Дата', 'Data')}: ${formatDateRU(state.selectedDate)}`,
    '----------------------------------------',
    ...bodyLines,
    '----------------------------------------',
    `${tr(lang, 'ИТОГО К ОПЛАТЕ', 'TOTAL DE PLATĂ')}: ${formatMoney(calc.grandTotal)} ${cur}`,
  ].join('\n');
}

export function buildOrderSummaryLabel(
  state: CalculatorState,
  calc: CalculationResult,
  lang: AppLanguage = 'ru'
): string {
  const personUnit = tr(lang, 'чел.', 'pers.');
  const floorUnit = tr(lang, 'эт.', 'et.');
  const rollUnit = tr(lang, 'рул.', 'rol.');
  const parts: string[] = [];
  if (calc.hourlyTotal > 0) {
    if (state.hourlyIndividualEnabled) {
      const myIdx = Math.min(
        Math.max(0, state.hourlyLoadersCount - 1),
        Math.max(0, state.hourlyMyMemberIndex || 0)
      );
      const myDur = state.hourlyMemberDurations?.[myIdx];
      const myMins = myDur
        ? Math.max(0, myDur.hours * 60 + myDur.minutes)
        : calc.rawTotalMinutes;
      parts.push(
        tr(
          lang,
          `Почасовая (${formatDuration(myMins, lang)}, ${state.hourlyLoadersCount} ${personUnit}, разное время)`,
          `Lucru pe oră (${formatDuration(myMins, lang)}, ${state.hourlyLoadersCount} ${personUnit}, timp diferit)`
        )
      );
    } else {
      parts.push(
        tr(
          lang,
          `Почасовая (${formatDuration(calc.rawTotalMinutes, lang)}, ${state.hourlyLoadersCount} ${personUnit})`,
          `Lucru pe oră (${formatDuration(calc.rawTotalMinutes, lang)}, ${state.hourlyLoadersCount} ${personUnit})`
        )
      );
    }
    if (calc.hourlyHeavyTotal > 0) {
      const hTitle = state.hourlyHeavyComment.trim();
      parts.push(
        hTitle
          ? tr(lang, `+ предмет: ${hTitle}`, `+ obiect: ${hTitle}`)
          : tr(lang, '+ тяжёлый предмет', '+ obiect greu')
      );
    }
  }
  if (calc.materialsTotal > 0) {
    parts.push(
      tr(
        lang,
        `Стройматериалы (${state.materialsFloor} ${floorUnit}, ${state.materialsLoadersCount} ${personUnit})`,
        `Materiale de construcție (${state.materialsFloor} ${floorUnit}, ${state.materialsLoadersCount} ${personUnit})`
      )
    );
  }
  if (calc.roofingTotal > 0) {
    parts.push(
      tr(
        lang,
        `Рубероид (${state.rollsCount} ${rollUnit}, ${state.roofingLoadersCount} ${personUnit})`,
        `Ruberoid (${state.rollsCount} ${rollUnit}, ${state.roofingLoadersCount} ${personUnit})`
      )
    );
  }
  if (calc.pianoTotal > 0) {
    parts.push(
      tr(
        lang,
        `Пианино (${state.pianoTotalFloors} ${floorUnit}, ${state.heavyLoadersCount} ${personUnit})`,
        `Pianină (${state.pianoTotalFloors} ${floorUnit}, ${state.heavyLoadersCount} ${personUnit})`
      )
    );
  }
  if (calc.heavyItemsTotal > 0) {
    parts.push(
      tr(
        lang,
        `Тяжести/сборка (${state.heavyItems.filter((i) => i.price > 0).length})`,
        `Greutăți/asamblare (${state.heavyItems.filter((i) => i.price > 0).length})`
      )
    );
  }
  if (calc.multiplierActive && calc.baseWorksTotal > 0) {
    parts.push(
      tr(
        lang,
        `Тариф ×${calc.multiplierValue}`,
        `Tarif ×${calc.multiplierValue}`
      )
    );
  }
  if (calc.suburbTotal > 0) {
    parts.push(tr(lang, 'Пригород', 'Suburbie'));
  }
  if (calc.roofingAccessTotal > 0) {
    parts.push(tr(lang, 'Крыша', 'Acoperiș'));
  }
  return parts.length > 0
    ? parts.join(' · ')
    : tr(lang, 'Заказ грузчика', 'Comandă hamal');
}

export function formatIncomeEntrySummary(
  entry: IncomeEntry,
  lang: AppLanguage
): string {
  const details = entry.details;
  if (!details) {
    if (
      lang === 'ro' &&
      (entry.summary === 'Запись вручную' || entry.summary === 'Заказ')
    ) {
      return entry.summary === 'Запись вручную'
        ? 'Adăugat manual'
        : 'Comandă';
    }
    if (
      lang === 'ru' &&
      (entry.summary === 'Adăugat manual' || entry.summary === 'Comandă')
    ) {
      return entry.summary === 'Adăugat manual' ? 'Запись вручную' : 'Заказ';
    }
    return entry.summary;
  }

  const personUnit = tr(lang, 'чел.', 'pers.');
  const floorUnit = tr(lang, 'эт.', 'et.');
  const rollUnit = tr(lang, 'рул.', 'rol.');
  const loaders = Math.max(1, details.loadersCount || entry.loadersCount || 2);
  const parts: string[] = [];

  if (details.workType === 'hourly') {
    if (
      details.hourlyIndividualEnabled &&
      details.hourlyMemberDurations &&
      details.hourlyMemberDurations.length > 0
    ) {
      const myIdx = Math.min(
        details.hourlyMemberDurations.length - 1,
        Math.max(0, details.hourlyMyMemberIndex || 0)
      );
      const myDur = details.hourlyMemberDurations[myIdx];
      const mins = myDur
        ? myDur.hours * 60 + myDur.minutes
        : (details.hours ?? 1) * 60 + (details.minutes ?? 0);
      parts.push(
        tr(
          lang,
          `Почасовая (${formatDuration(mins, lang)}, ${loaders} ${personUnit}, разное время)`,
          `Lucru pe oră (${formatDuration(mins, lang)}, ${loaders} ${personUnit}, timp diferit)`
        )
      );
    } else {
      const mins = (details.hours ?? 1) * 60 + (details.minutes ?? 0);
      parts.push(
        tr(
          lang,
          `Почасовая (${formatDuration(mins, lang)}, ${loaders} ${personUnit})`,
          `Lucru pe oră (${formatDuration(mins, lang)}, ${loaders} ${personUnit})`
        )
      );
    }
    if (details.hourlyHeavyEnabled && (details.hourlyHeavySurcharge ?? 0) > 0) {
      const hTitle = details.hourlyHeavyComment?.trim() || '';
      parts.push(
        hTitle
          ? tr(lang, `+ предмет: ${hTitle}`, `+ obiect: ${hTitle}`)
          : tr(lang, '+ тяжёлый предмет', '+ obiect greu')
      );
    }
  } else if (details.workType === 'materials') {
    parts.push(
      tr(
        lang,
        `Стройматериалы (${details.materialsFloor ?? 1} ${floorUnit}, ${loaders} ${personUnit})`,
        `Materiale de construcție (${details.materialsFloor ?? 1} ${floorUnit}, ${loaders} ${personUnit})`
      )
    );
  } else if (details.workType === 'roofing') {
    parts.push(
      tr(
        lang,
        `Рубероид (${details.rollsCount ?? 0} ${rollUnit}, ${loaders} ${personUnit})`,
        `Ruberoid (${details.rollsCount ?? 0} ${rollUnit}, ${loaders} ${personUnit})`
      )
    );
  } else if (details.workType === 'piano') {
    if (details.pianoEnabled) {
      parts.push(
        tr(
          lang,
          `Пианино (${details.pianoTotalFloors ?? 0} ${floorUnit}, ${loaders} ${personUnit})`,
          `Pianină (${details.pianoTotalFloors ?? 0} ${floorUnit}, ${loaders} ${personUnit})`
        )
      );
    }
    const heavyCount = (details.heavyItems || []).filter((i) => i.price > 0).length;
    if (heavyCount > 0) {
      parts.push(
        tr(
          lang,
          `Тяжести/сборка (${heavyCount})`,
          `Greutăți/asamblare (${heavyCount})`
        )
      );
    }
  }

  if (entry.doubleRateEnabled || details.doubleRateEnabled) {
    parts.push(tr(lang, 'Тариф ×2', 'Tarif ×2'));
  }
  if (entry.suburbEnabled || details.suburbEnabled) {
    parts.push(tr(lang, 'Пригород', 'Suburbie'));
  }
  if (entry.roofAccessEnabled || details.roofAccessEnabled) {
    parts.push(tr(lang, 'Крыша', 'Acoperiș'));
  }

  return parts.length > 0 ? parts.join(' · ') : entry.summary;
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
      ...(state.hourlyIndividualEnabled
        ? {
            hourlyIndividualEnabled: true,
            hourlyMemberDurations: state.hourlyMemberDurations
              .slice(0, state.hourlyLoadersCount)
              .map((d) => ({ hours: d.hours, minutes: d.minutes })),
            hourlyMyMemberIndex: state.hourlyMyMemberIndex,
          }
        : {}),
      walkUpEnabled: state.walkUpEnabled,
      walkUpFloor: state.walkUpFloor,
      walkUpHours: state.walkUpHours,
      walkUpMinutes: state.walkUpMinutes,
      walkUpSynced: state.walkUpSynced,
      ...(state.hourlyHeavyEnabled && state.hourlyHeavySurcharge > 0
        ? {
            hourlyHeavyEnabled: true,
            hourlyHeavySurcharge: Math.round(state.hourlyHeavySurcharge),
            ...(state.hourlyHeavyComment.trim()
              ? { hourlyHeavyComment: state.hourlyHeavyComment.trim().slice(0, 200) }
              : {}),
          }
        : {}),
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
  tariffs: TariffSettings,
  address = '',
  source = ''
): CalculatorState {
  const base = createInitialCalculatorState(tariffs);
  base.hourlyEnabled = details.workType === 'hourly';
  base.materialsEnabled = details.workType === 'materials';
  base.roofingEnabled = details.workType === 'roofing';
  base.heavyEnabled = details.workType === 'piano';
  base.doubleRateEnabled = details.doubleRateEnabled;
  base.suburbEnabled = details.suburbEnabled;
  base.address = address;
  base.source = source;
  base.orderComment = orderComment;

  const loaders = Math.max(1, details.loadersCount || 2);

  if (details.workType === 'hourly') {
    base.hourlyLoadersCount = loaders;
    base.hours = details.hours ?? 1;
    base.minutes = details.minutes ?? 0;
    base.hourlyIndividualEnabled = Boolean(details.hourlyIndividualEnabled);
    if (
      details.hourlyMemberDurations &&
      details.hourlyMemberDurations.length > 0
    ) {
      base.hourlyMemberDurations = Array.from({ length: loaders }, (_, idx) => {
        const d = details.hourlyMemberDurations?.[idx];
        return d
          ? { hours: d.hours ?? 1, minutes: d.minutes ?? 0 }
          : { hours: base.hours, minutes: base.minutes };
      });
    } else {
      base.hourlyMemberDurations = Array.from({ length: loaders }, () => ({
        hours: base.hours,
        minutes: base.minutes,
      }));
    }
    base.hourlyMyMemberIndex = Math.min(
      loaders - 1,
      Math.max(0, details.hourlyMyMemberIndex ?? 0)
    );
    base.walkUpEnabled = Boolean(details.walkUpEnabled);
    base.walkUpFloor = details.walkUpFloor ?? 6;
    base.walkUpHours = details.walkUpHours ?? 1;
    base.walkUpMinutes = details.walkUpMinutes ?? 0;
    base.walkUpSynced = details.walkUpSynced ?? true;
    base.hourlyHeavyEnabled = Boolean(
      details.hourlyHeavyEnabled && (details.hourlyHeavySurcharge ?? 0) > 0
    );
    base.hourlyHeavySurcharge = details.hourlyHeavySurcharge ?? 0;
    base.hourlyHeavyComment = details.hourlyHeavyComment ?? '';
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
  calc: CalculationResult,
  lang: AppLanguage = 'ru'
): Omit<IncomeEntry, 'id' | 'createdAt'> {
  const trimmedTipsComment = calc.combinedTipsComment.trim();
  const trimmedAddress = state.address.trim();
  const trimmedSource = state.source.trim();
  const trimmedOrderComment = state.orderComment.trim();
  const details = extractPrimaryIncomeDetails(state, calc);

  return {
    date: state.selectedDate,
    amount: calc.myShareTotal,
    orderTotal: calc.grandTotal,
    summary: buildOrderSummaryLabel(state, calc, lang),
    ...(calc.tipsTotal > 0 ? { tipsTotal: calc.tipsTotal } : {}),
    ...(calc.tipsPerLoader > 0 ? { tipsPerLoader: calc.tipsPerLoader } : {}),
    ...(trimmedTipsComment ? { tipsComment: trimmedTipsComment } : {}),
    ...(trimmedAddress ? { address: trimmedAddress } : {}),
    ...(trimmedSource ? { source: trimmedSource } : {}),
    ...(trimmedOrderComment ? { orderComment: trimmedOrderComment } : {}),
    loadersCount: calc.activeLoadersCount,
    doubleRateEnabled: calc.multiplierActive && calc.baseWorksTotal > 0,
    suburbEnabled: calc.suburbTotal > 0,
    roofAccessEnabled: calc.roofingAccessTotal > 0,
    ...(details ? { details } : {}),
  };
}
