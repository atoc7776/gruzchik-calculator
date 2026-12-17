import React from 'react';
import { Check } from 'lucide-react';
import { AppLanguage } from '../types/calculator';
import { getSourceTagColor } from '../utils/sourceTagColors';

interface SourceInputWithTagsProps {
  lang: AppLanguage;
  value: string;
  onChange: (value: string) => void;
  sourceTags: string[];
  placeholder?: string;
  ariaLabel?: string;
  maxLength?: number;
  inputClassName?: string;
}

export const SourceInputWithTags: React.FC<SourceInputWithTagsProps> = ({
  value,
  onChange,
  sourceTags,
  placeholder,
  ariaLabel,
  maxLength = 100,
  inputClassName,
}) => {
  const normalizedCurrent = value.trim().toLowerCase();

  return (
    <div className="space-y-1.5">
      <input
        type="text"
        maxLength={maxLength}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        aria-label={ariaLabel}
        className={
          inputClassName ||
          'h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:bg-white focus:outline-none'
        }
      />

      {sourceTags.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5">
          {sourceTags.map((tag) => {
            const isActive = normalizedCurrent === tag.trim().toLowerCase();
            const color = getSourceTagColor(tag);
            return (
              <button
                key={tag}
                type="button"
                onClick={() => onChange(isActive ? '' : tag)}
                className={`inline-flex min-h-[30px] items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-bold transition-colors ${
                  isActive ? color.chipActiveClass : color.chipClass
                }`}
              >
                {isActive ? (
                  <Check className="h-3 w-3 shrink-0" />
                ) : (
                  <span
                    className={`h-2 w-2 rounded-full shrink-0 ${color.dotClass}`}
                    aria-hidden="true"
                  />
                )}
                <span>{tag}</span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};
