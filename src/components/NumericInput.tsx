import React, { useEffect, useState } from 'react';

interface NumericInputProps {
  value: number;
  onChange: (next: number) => void;
  min?: number;
  max?: number;
  allowDecimal?: boolean;
  emptyWhenZero?: boolean;
  clearZeroOnFocus?: boolean;
  placeholder?: string;
  className?: string;
  ariaLabel?: string;
  required?: boolean;
}

export const NumericInput: React.FC<NumericInputProps> = ({
  value,
  onChange,
  min = 0,
  max = 999999,
  allowDecimal = false,
  emptyWhenZero = false,
  clearZeroOnFocus = true,
  placeholder,
  className = '',
  ariaLabel,
  required = false,
}) => {
  const formatVal = (v: number) => (emptyWhenZero && v === 0 ? '' : String(v));

  const [isFocused, setIsFocused] = useState(false);
  const [draft, setDraft] = useState<string>(() => formatVal(value));

  useEffect(() => {
    if (!isFocused) {
      setDraft(formatVal(value));
    }
  }, [value, isFocused, emptyWhenZero]);

  const handleFocus = (e: React.FocusEvent<HTMLInputElement>) => {
    setIsFocused(true);
    if (clearZeroOnFocus && value === 0) {
      setDraft('');
    } else if (value !== 0) {
      const target = e.currentTarget;
      requestAnimationFrame(() => {
        target.select();
      });
    }
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    let raw = e.target.value.replace(',', '.');
    if (allowDecimal) {
      raw = raw.replace(/[^0-9.]/g, '');
      const firstDot = raw.indexOf('.');
      if (firstDot !== -1) {
        raw =
          raw.slice(0, firstDot + 1) +
          raw.slice(firstDot + 1).replace(/\./g, '');
      }
    } else {
      raw = raw.replace(/\D/g, '');
    }

    setDraft(raw);

    if (raw === '' || raw === '.') {
      onChange(0);
      return;
    }

    const parsed = allowDecimal ? parseFloat(raw) : parseInt(raw, 10);
    if (!Number.isNaN(parsed)) {
      const capped = Math.min(max, Math.max(0, parsed));
      onChange(capped);
    }
  };

  const handleBlur = () => {
    setIsFocused(false);
    const parsed = allowDecimal ? parseFloat(draft) : parseInt(draft, 10);
    if (draft === '' || Number.isNaN(parsed)) {
      const fallback = min;
      onChange(fallback);
      setDraft(formatVal(fallback));
    } else {
      const clamped = Math.max(min, Math.min(max, parsed));
      onChange(clamped);
      setDraft(formatVal(clamped));
    }
  };

  return (
    <input
      type="text"
      inputMode={allowDecimal ? 'decimal' : 'numeric'}
      value={draft}
      onFocus={handleFocus}
      onChange={handleChange}
      onBlur={handleBlur}
      placeholder={placeholder}
      aria-label={ariaLabel}
      required={required}
      className={className}
    />
  );
};
