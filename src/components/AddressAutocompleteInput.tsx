import React, { useEffect, useMemo, useRef, useState } from 'react';
import { MapPin, X } from 'lucide-react';
import { AppLanguage } from '../types/calculator';
import { filterAddressSuggestions } from '../utils/addressSuggestions';
import { tr } from '../utils/i18n';

interface AddressAutocompleteInputProps {
  lang: AppLanguage;
  value: string;
  onChange: (value: string) => void;
  suggestions: string[];
  onDeleteSuggestion: (address: string) => void;
  onCommitAddress?: (address: string) => void;
  placeholder?: string;
  ariaLabel?: string;
  maxLength?: number;
  inputClassName?: string;
}

export const AddressAutocompleteInput: React.FC<
  AddressAutocompleteInputProps
> = ({
  lang,
  value,
  onChange,
  suggestions,
  onDeleteSuggestion,
  onCommitAddress,
  placeholder,
  ariaLabel,
  maxLength = 300,
  inputClassName,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const filtered = useMemo(
    () => filterAddressSuggestions(suggestions, value, 20),
    [suggestions, value]
  );

  useEffect(() => {
    if (!isOpen) return;
    const handlePointerDown = (event: PointerEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setIsOpen(false);
      }
    };
    document.addEventListener('pointerdown', handlePointerDown);
    return () => document.removeEventListener('pointerdown', handlePointerDown);
  }, [isOpen]);

  const showDropdown = isOpen && filtered.length > 0;

  return (
    <div ref={containerRef} className="relative">
      <input
        type="text"
        maxLength={maxLength}
        value={value}
        onFocus={() => setIsOpen(true)}
        onBlur={(e) => {
          const nextFocus = e.relatedTarget as Node | null;
          if (nextFocus && containerRef.current?.contains(nextFocus)) {
            return;
          }
          const trimmed = value.trim();
          if (trimmed.length >= 3 && onCommitAddress) {
            onCommitAddress(trimmed);
          }
        }}
        onChange={(e) => {
          onChange(e.target.value);
          setIsOpen(true);
        }}
        placeholder={placeholder}
        aria-label={ariaLabel}
        autoComplete="off"
        className={
          inputClassName ||
          'h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:bg-white focus:outline-none'
        }
      />

      {showDropdown && (
        <div
          role="listbox"
          aria-label={tr(lang, 'Сохранённые адреса', 'Adrese salvate')}
          className="absolute left-0 right-0 top-full z-40 mt-1 max-h-56 overflow-y-auto rounded-xl border border-slate-200 bg-white py-1 shadow-xl"
        >
          {filtered.map((item) => (
            <div
              key={item}
              className="flex items-center justify-between gap-1 px-1.5 py-0.5 hover:bg-slate-50"
            >
              <button
                type="button"
                role="option"
                aria-selected={false}
                onClick={() => {
                  onChange(item);
                  setIsOpen(false);
                }}
                className="flex min-h-[38px] flex-1 items-center gap-2 rounded-lg px-2 py-1.5 text-left text-xs font-medium text-slate-800 hover:text-slate-950 min-w-0"
              >
                <MapPin className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                <span className="truncate">{item}</span>
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onDeleteSuggestion(item);
                }}
                aria-label={tr(
                  lang,
                  `Удалить подсказку ${item}`,
                  `Șterge sugestia ${item}`
                )}
                title={tr(
                  lang,
                  'Убрать из подсказок',
                  'Elimină din sugestii'
                )}
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-400 hover:bg-red-50 hover:text-red-600"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
