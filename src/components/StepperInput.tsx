import React from 'react';
import { Minus, Plus } from 'lucide-react';
import { NumericInput } from './NumericInput';
import type { AppLanguage } from '../types/calculator';
import { tr } from '../utils/i18n';

interface StepperInputProps {
  label?: string;
  value: number;
  onChange: (next: number) => void;
  min?: number;
  max?: number;
  step?: number;
  suffix?: string;
  compact?: boolean;
  lang?: AppLanguage;
}

export const StepperInput: React.FC<StepperInputProps> = ({
  label,
  value,
  onChange,
  min = 0,
  max = 99999,
  step = 1,
  suffix,
  compact = false,
  lang,
}) => {
  const effectiveLang: AppLanguage =
    lang ??
    (typeof document !== 'undefined' && document.documentElement.lang === 'ro'
      ? 'ro'
      : 'ru');

  const handleDecrement = () => {
    const next = Math.max(min, value - step);
    onChange(next);
  };

  const handleIncrement = () => {
    const next = Math.min(max, value + step);
    onChange(next);
  };

  const btnSize = compact ? 'h-11 w-11' : 'h-12 w-12';

  return (
    <div className="flex flex-col gap-1.5">
      {label && (
        <span className="text-xs font-semibold text-slate-600">{label}</span>
      )}
      <div className="inline-flex items-center rounded-xl border border-slate-200 bg-slate-50 p-1">
        <button
          type="button"
          onClick={handleDecrement}
          disabled={value <= min}
          aria-label={
            label
              ? `${tr(effectiveLang, 'Уменьшить', 'Micșorează')} ${label}`
              : tr(effectiveLang, 'Уменьшить', 'Micșorează')
          }
          className={`${btnSize} flex shrink-0 items-center justify-center rounded-lg bg-white text-slate-900 shadow-xs border border-slate-200 transition-transform duration-100 active:scale-95 disabled:opacity-35 disabled:active:scale-100 hover:bg-slate-100`}
        >
          <Minus className="h-5 w-5 stroke-[2.5]" />
        </button>

        <div className="flex flex-1 items-center justify-center gap-1 px-2 min-w-[56px]">
          <NumericInput
            value={value}
            onChange={onChange}
            min={min}
            max={max}
            placeholder={String(min)}
            ariaLabel={label || tr(effectiveLang, 'Значение', 'Valoare')}
            className="w-14 bg-transparent text-center font-mono text-lg font-bold text-slate-900 tabular-nums placeholder:text-slate-400 focus:outline-none"
          />
          {suffix && (
            <span className="text-xs font-semibold text-slate-500 whitespace-nowrap">
              {suffix}
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={handleIncrement}
          disabled={value >= max}
          aria-label={
            label
              ? `${tr(effectiveLang, 'Увеличить', 'Mărește')} ${label}`
              : tr(effectiveLang, 'Увеличить', 'Mărește')
          }
          className={`${btnSize} flex shrink-0 items-center justify-center rounded-lg bg-slate-900 text-white shadow-xs transition-transform duration-100 active:scale-95 disabled:opacity-35 disabled:active:scale-100 hover:bg-slate-800`}
        >
          <Plus className="h-5 w-5 stroke-[2.5]" />
        </button>
      </div>
    </div>
  );
};
