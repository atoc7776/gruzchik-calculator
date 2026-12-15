import { AppLanguage } from '../types/calculator';

export function getCurrency(lang: AppLanguage): string {
  return lang === 'ro' ? 'lei' : 'лей';
}

export const MONTH_NAMES_BY_LANG: Record<AppLanguage, string[]> = {
  ru: [
    'Январь',
    'Февраль',
    'Март',
    'Апрель',
    'Май',
    'Июнь',
    'Июль',
    'Август',
    'Сентябрь',
    'Октябрь',
    'Ноябрь',
    'Декабрь',
  ],
  ro: [
    'Ianuarie',
    'Februarie',
    'Martie',
    'Aprilie',
    'Mai',
    'Iunie',
    'Iulie',
    'August',
    'Septembrie',
    'Octombrie',
    'Noiembrie',
    'Decembrie',
  ],
};

export const MONTH_SHORT_BY_LANG: Record<AppLanguage, string[]> = {
  ru: [
    'Янв',
    'Фев',
    'Мар',
    'Апр',
    'Май',
    'Июн',
    'Июл',
    'Авг',
    'Сен',
    'Окт',
    'Ноя',
    'Дек',
  ],
  ro: [
    'Ian',
    'Feb',
    'Mar',
    'Apr',
    'Mai',
    'Iun',
    'Iul',
    'Aug',
    'Sep',
    'Oct',
    'Noi',
    'Dec',
  ],
};

export const WEEKDAYS_BY_LANG: Record<AppLanguage, string[]> = {
  ru: ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'],
  ro: ['Lu', 'Ma', 'Mi', 'Jo', 'Vi', 'Sâ', 'Du'],
};

export function tr(lang: AppLanguage, ru: string, ro: string): string {
  return lang === 'ro' ? ro : ru;
}
