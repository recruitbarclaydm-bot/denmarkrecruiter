'use client';

import React, { useState, useRef, useEffect } from 'react';
import { COUNTRY_DIAL_CODES, CountryDialCode } from '@/data/countryDialCodes';
import { ChevronDown, Search, Globe, X } from 'lucide-react';

interface CountrySearchSelectProps {
  value: string;
  onChange: (value: string, item?: CountryDialCode) => void;
  mode?: 'country' | 'nationality';
  placeholder?: string;
  disabled?: boolean;
  required?: boolean;
  className?: string;
  variant?: 'default' | 'dark';
}

export const CountrySearchSelect: React.FC<CountrySearchSelectProps> = ({
  value,
  onChange,
  mode = 'country',
  placeholder = 'Search country or nationality...',
  disabled = false,
  className = '',
  variant = 'default',
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState('');
  const containerRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useEffect(() => {
    if (isOpen) {
      setTimeout(() => searchInputRef.current?.focus(), 20);
    } else {
      setQuery('');
    }
  }, [isOpen]);

  const normalizedValue = value.trim().toLowerCase();
  const matched = COUNTRY_DIAL_CODES.find(
    (c) =>
      c.country.toLowerCase() === normalizedValue ||
      c.nationality.toLowerCase() === normalizedValue ||
      c.iso2.toLowerCase() === normalizedValue
  );

  const filtered = COUNTRY_DIAL_CODES.filter((c) => {
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return (
      c.country.toLowerCase().includes(q) ||
      c.nationality.toLowerCase().includes(q) ||
      c.iso2.toLowerCase().includes(q) ||
      c.code.includes(q)
    );
  });

  const displayLabel = matched
    ? mode === 'nationality'
      ? `${matched.flag} ${matched.nationality} (${matched.country})`
      : `${matched.flag} ${matched.country}`
    : value.trim()
    ? value
    : '';

  const triggerBase =
    variant === 'dark'
      ? 'w-full rounded-xl border border-slate-700/80 bg-[#0b1120]/80 px-3 py-2.5 text-xs text-white'
      : 'w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100';

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      <button
        type="button"
        disabled={disabled}
        onClick={() => setIsOpen((prev) => !prev)}
        className={`${triggerBase} flex items-center justify-between gap-2 text-left focus:outline-none focus:ring-2 focus:ring-emerald-600 disabled:opacity-60 disabled:cursor-not-allowed`}
      >
        <span className={`flex items-center gap-2 min-w-0 truncate ${!displayLabel ? 'text-slate-400' : ''}`}>
          {!matched && <Globe className="w-3.5 h-3.5 text-slate-400 shrink-0" />}
          <span className="truncate">{displayLabel || placeholder}</span>
        </span>
        <ChevronDown className={`w-4 h-4 text-slate-400 shrink-0 transition-transform ${isOpen ? 'rotate-180' : ''}`} />
      </button>

      {isOpen && !disabled && (
        <div className="absolute z-50 mt-1.5 w-full min-w-[260px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden">
          <div className="p-2 border-b border-slate-100 dark:border-slate-800 flex items-center gap-2 bg-slate-50 dark:bg-slate-950/60">
            <Search className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            <input
              ref={searchInputRef}
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search ISO country, nationality..."
              className="w-full bg-transparent text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <ul className="max-h-56 overflow-y-auto py-1 text-xs">
            {filtered.length === 0 ? (
              <li className="px-3 py-3 text-center text-slate-400">No matching country found</li>
            ) : (
              filtered.map((item) => {
                const targetVal = mode === 'nationality' ? item.nationality : item.country;
                const isSelected =
                  item.country.toLowerCase() === normalizedValue ||
                  item.nationality.toLowerCase() === normalizedValue;
                return (
                  <li key={item.iso2}>
                    <button
                      type="button"
                      onClick={() => {
                        onChange(targetVal, item);
                        setIsOpen(false);
                      }}
                      className={`w-full px-3 py-2 text-left flex items-center justify-between gap-2 hover:bg-emerald-50 dark:hover:bg-emerald-950/50 transition-colors ${
                        isSelected
                          ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 font-bold'
                          : 'text-slate-700 dark:text-slate-200'
                      }`}
                    >
                      <span className="truncate">
                        {item.flag} {item.country}
                        {mode === 'nationality' && (
                          <span className="text-slate-400 font-normal"> · {item.nationality}</span>
                        )}
                      </span>
                      <span className="text-[10px] font-mono text-slate-400 shrink-0">{item.iso2}</span>
                    </button>
                  </li>
                );
              })
            )}
          </ul>
        </div>
      )}
    </div>
  );
};
