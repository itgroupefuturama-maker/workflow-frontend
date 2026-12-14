// Sélecteur de client facturé avec recherche (création de dossier, choix du vrai client d'un dossier temporaire).
import { useEffect, useMemo, useRef, useState } from "react";
import { FiCheck, FiChevronDown, FiSearch, FiX } from "react-icons/fi";

const inputClass =
  "w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500 transition";

export interface ClientOption {
  id: string;
  code: string;
  libelle: string;
  statut?: string;
}

export default function ClientFactureSelect({
  clients,
  value,
  onChange,
}: {
  clients: ClientOption[];
  value: string | null;
  onChange: (id: string | null) => void;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const ref = useRef<HTMLDivElement>(null);

  const selected = clients.find((c) => c.id === value) ?? null;

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return clients;
    return clients.filter(
      (c) => c.libelle?.toLowerCase().includes(q) || c.code?.toLowerCase().includes(q)
    );
  }, [clients, query]);

  useEffect(() => {
    const onClickOutside = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onClickOutside);
    return () => document.removeEventListener("mousedown", onClickOutside);
  }, []);

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        id="client-facture"
        onClick={() => setOpen((o) => !o)}
        className={`${inputClass} flex items-center justify-between text-left`}
      >
        {selected ? (
          <span className="flex items-center gap-2 min-w-0">
            <span className="font-medium truncate">{selected.libelle}</span>
            {selected.code && <span className="text-xs text-slate-400 shrink-0">{selected.code}</span>}
          </span>
        ) : (
          <span className="text-slate-400">Sélectionner un client facturé…</span>
        )}
        <span className="flex items-center gap-1 shrink-0 ml-2">
          {selected && (
            <span
              role="button"
              tabIndex={-1}
              onClick={(e) => {
                e.stopPropagation();
                onChange(null);
              }}
              className="p-0.5 rounded text-slate-400 hover:text-slate-700 hover:bg-slate-100"
              aria-label="Effacer"
            >
              <FiX size={14} />
            </span>
          )}
          <FiChevronDown className={`text-slate-400 transition-transform ${open ? "rotate-180" : ""}`} />
        </span>
      </button>

      {open && (
        <div className="absolute z-20 mt-1 w-full bg-white border border-slate-200 rounded-lg shadow-lg overflow-hidden">
          <div className="p-2 border-b border-slate-100">
            <div className="relative">
              <FiSearch className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" size={14} />
              <input
                autoFocus
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Rechercher par nom ou code…"
                className="w-full pl-8 pr-3 py-1.5 text-sm border border-slate-200 rounded-md focus:outline-none focus:border-indigo-500"
              />
            </div>
          </div>
          <ul className="max-h-64 overflow-y-auto py-1">
            {filtered.length === 0 && (
              <li className="px-3 py-3 text-sm text-slate-400 text-center">Aucun client trouvé</li>
            )}
            {filtered.map((c) => {
              const isSelected = c.id === value;
              return (
                <li key={c.id}>
                  <button
                    type="button"
                    onClick={() => {
                      onChange(c.id);
                      setOpen(false);
                      setQuery("");
                    }}
                    className={`w-full flex items-center justify-between px-3 py-2 text-sm text-left transition-colors ${
                      isSelected ? "bg-indigo-50 text-indigo-700" : "text-slate-700 hover:bg-slate-50"
                    }`}
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <span className="font-medium truncate">{c.libelle}</span>
                      {c.code && <span className="text-xs text-slate-400 shrink-0">{c.code}</span>}
                      {c.statut === "INACTIF" && (
                        <span className="text-2xs uppercase font-semibold text-slate-500 bg-slate-100 px-1.5 py-0.5 rounded">
                          Inactif
                        </span>
                      )}
                    </span>
                    {isSelected && <FiCheck size={14} className="shrink-0" />}
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}
