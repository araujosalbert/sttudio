import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, Search, User, X } from 'lucide-react';
import { matchesPatientByNameOrCpf } from '../utils/patientSearch.js';

export default function PatientSearchSelect({
  patients = [],
  value = '',
  onChange,
  allowEmpty = true,
  emptyLabel = 'Sem vínculo / digitar manual',
  placeholder = 'Buscar por nome ou CPF...',
  className = '',
  inputSize = 'sm'
}) {
  const containerRef = useRef(null);
  const inputRef = useRef(null);
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState('');

  const selectedPatient = useMemo(
    () => patients.find((p) => p.id === value) || null,
    [patients, value]
  );

  const filteredPatients = useMemo(() => {
    if (!query.trim()) return patients;
    return patients.filter((p) => matchesPatientByNameOrCpf(p, query));
  }, [patients, query]);

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (containerRef.current && !containerRef.current.contains(event.target)) {
        setIsOpen(false);
        setQuery('');
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleSelect = (patientObj) => {
    setIsOpen(false);
    setQuery('');
    if (typeof onChange === 'function') {
      onChange(patientObj ? patientObj.id : '', patientObj || null);
    }
  };

  const displayValue = isOpen ? query : selectedPatient ? selectedPatient.name : '';
  const sizeClasses =
    inputSize === 'md'
      ? 'pl-8 pr-14 py-2.5 text-sm rounded-xl'
      : 'pl-8 pr-12 py-2 text-xs rounded-lg';

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      <div className="relative flex items-center">
        <Search className="w-3.5 h-3.5 text-[var(--ink-muted)] absolute left-2.5 pointer-events-none" />
        <input
          ref={inputRef}
          type="text"
          value={displayValue}
          onFocus={() => {
            setIsOpen(true);
            setQuery('');
          }}
          onChange={(e) => {
            if (!isOpen) setIsOpen(true);
            setQuery(e.target.value);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              setIsOpen(false);
              setQuery('');
              inputRef.current?.blur();
            }
          }}
          placeholder={
            isOpen && selectedPatient
              ? `${selectedPatient.name} (digite nome ou CPF)`
              : placeholder
          }
          className={`w-full border border-[var(--border-control)] bg-white text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] outline-none focus:border-[#722637] transition-colors ${sizeClasses}`}
        />

        <div className="absolute right-1.5 flex items-center gap-0.5">
          {allowEmpty && selectedPatient && (
            <button
              type="button"
              onClick={() => handleSelect(null)}
              className="p-1 rounded text-[var(--ink-muted)] hover:text-[#722637] cursor-pointer"
              title="Limpar paciente selecionado"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              if (isOpen) {
                setIsOpen(false);
                setQuery('');
              } else {
                setIsOpen(true);
                setQuery('');
                inputRef.current?.focus();
              }
            }}
            className="p-1 rounded text-[var(--ink-muted)] hover:text-[var(--ink-primary)] cursor-pointer"
            title="Listar pacientes"
          >
            <ChevronDown className={`w-3.5 h-3.5 transition-transform ${isOpen ? 'rotate-180' : ''}`} />
          </button>
        </div>
      </div>

      {isOpen && (
        <div className="absolute left-0 right-0 mt-1.5 bg-white rounded-xl shadow-xl border border-[var(--border-hairline)] max-h-64 overflow-y-auto z-50 divide-y divide-[var(--border-row)]">
          {allowEmpty && (
            <button
              type="button"
              onClick={() => handleSelect(null)}
              className={`w-full px-3 py-2 text-left text-xs transition-colors cursor-pointer ${
                !value
                  ? 'bg-[#f8eff0] text-[#722637] font-semibold'
                  : 'text-[var(--ink-secondary)] hover:bg-[var(--bg-subtle)]'
              }`}
            >
              {emptyLabel}
            </button>
          )}

          {filteredPatients.length === 0 ? (
            <div className="px-3 py-4 text-center text-xs text-[var(--ink-muted)]">
              Nenhum paciente encontrado para &ldquo;{query.trim()}&rdquo;.
            </div>
          ) : (
            filteredPatients.map((pat) => {
              const isSelected = pat.id === value;
              return (
                <button
                  key={pat.id}
                  type="button"
                  onClick={() => handleSelect(pat)}
                  className={`w-full px-3 py-2 text-left flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-[#f8eff0] text-[#722637]'
                      : 'hover:bg-[var(--bg-subtle)] text-[var(--ink-primary)]'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="text-xs font-semibold truncate flex items-center gap-1.5">
                      <User className="w-3 h-3 shrink-0 opacity-70" />
                      <span className="truncate">{pat.name}</span>
                    </div>
                    <div className="text-[11px] text-[var(--ink-muted)] font-mono-tabular mt-0.5 pl-4">
                      {pat.cpf ? `CPF: ${pat.cpf}` : pat.phone || 'Sem CPF cadastrado'}
                    </div>
                  </div>
                  {isSelected && (
                    <span className="text-[10px] font-bold uppercase tracking-wide px-1.5 py-0.5 rounded bg-white text-[#722637] border border-[#e6cdd0] shrink-0">
                      Atual
                    </span>
                  )}
                </button>
              );
            })
          )}
        </div>
      )}
    </div>
  );
}
