import React from 'react';
import { AppLanguage } from '../types/calculator';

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
            return (
              <button
                key={tag}
                type="button"
                onClick={() => onChange(isActive ? '' : tag)}
                className={`min-h-[30px] rounded-lg px-2.5 py-1 text-xs font-semibold border transition-colors ${
                  isActive
                    ? 'border-slate-900 bg-slate-900 text-[#FACC15]'
                    : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                }`}
              >
                {tag}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};
