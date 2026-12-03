import React, { useEffect, useMemo, useState } from 'react';
import {
  FiArrowLeft, FiFileText, FiAlertCircle,
  FiSearch, FiX, FiChevronLeft, FiChevronRight, FiChevronDown, FiEyeOff,
} from 'react-icons/fi';
import { useNavigate } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import type { AppDispatch, RootState } from '../../../../app/store';
import { fetchControles } from '../../../../app/front_office/parametre_controle/controleSlice';
import EnTeteControle from '../../../../components/ui/EnTeteControle';
import { beneficiairesDeLigne, libellePartenaire, numerosBilletDeLigne, STATUT_FC, TYPE_PARTENAIRE, TYPE_PJ } from '../../../../utils/controleAffichage';
import { API_URL } from '../../../../service/env';

// ── Helpers ───────────────────────────────────────────────────────────────────
const formatDate = (iso: string) => {
  if (!iso || iso.startsWith('1970')) return '—';
  return new Date(iso).toLocaleString('fr-FR', {
    day: '2-digit', month: '2-digit', year: 'numeric',
    hour: '2-digit', minute: '2-digit',
  });
};
const formatAriary = (n: number) =>
  n === 0 ? '—' : n.toLocaleString('fr-FR') + ' Ar';
const formatDevise = (n: number, devise: string) =>
  n === 0 ? '—' : n.toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' ' + devise;

const Badge = ({ label, color }: { label: string; color: string }) => {
  const styles: Record<string, string> = {
    indigo: 'bg-indigo-50 text-indigo-700 ring-indigo-200',
    amber:  'bg-amber-50 text-amber-700 ring-amber-200',
    gray:   'bg-slate-100 text-slate-600 ring-slate-200',
    green:  'bg-emerald-50 text-emerald-700 ring-emerald-200',
    red:    'bg-red-50 text-red-700 ring-red-200',
  };
  return (
    <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-2xs font-medium ring-1 ring-inset ${styles[color] ?? styles.gray}`}>
      {label}
    </span>
  );
};

const Td = ({ children, right = false, mono = false, muted = false, first = false }: {
  children: React.ReactNode; right?: boolean; mono?: boolean; muted?: boolean; first?: boolean;
}) => (
  <td className={[
    'px-3 py-2.5 text-tableau whitespace-nowrap align-middle',
    right ? 'text-right tabular-nums' : '',
    mono  ? 'font-mono text-xs' : '',
    muted ? 'text-slate-500' : 'text-slate-700',
    first ? 'border-l border-slate-100' : '',
  ].join(' ')}>
    {children}
  </td>
);

// ── Groupes de colonnes (affichables / masquables) ───────────────────────────
type GroupeId = 'transaction' | 'dossier' | 'taxe' | 'bc' | 'facture' | 'quantite' | 'suivi' | 'pj';

const GROUPES: { id: GroupeId; label: string; couleur: string; colonnes: string[]; fixe?: boolean }[] = [
  { id: 'transaction', label: 'Transaction', couleur: '#64748b', fixe: true,
    colonnes: ['Date transaction', 'Type', 'Statut transaction', 'Catégorie Prestation'] },
  { id: 'dossier', label: 'Dossier', couleur: '#0f766e',
    colonnes: ['Bénéficiaire', 'N° Billet', 'N° Dos. commun', 'N° Dos. prestation', 'Origine ligne', 'Prestation', 'Commentaire', 'Partenaire', 'Prestataire'] },
  { id: 'taxe', label: 'Taxe', couleur: '#9333ea',
    colonnes: ['Taux Taxe', 'M Taxe Devise', 'M Taxe Ariary'] },
  { id: 'bc', label: 'Bon de commande', couleur: '#4f46e5',
    colonnes: ['Com PU Devise', 'Com CU Devise', 'Com Devise', 'Com Taux change', 'Com PU Ariary', 'Com CU Ariary', 'Com M Devise', 'Com C Devise', 'Com M Ariary', 'Com C Ariary'] },
  { id: 'facture', label: 'Facture', couleur: '#d97706',
    colonnes: ['Fac PU Devise', 'Fac CU Devise', 'Fac Devise', 'Fac Taux change', 'Fac PU Ariary', 'Fac CU Ariary', 'Fac M Devise', 'Fac C Devise', 'Fac M Ariary', 'Fac C Ariary'] },
  { id: 'quantite', label: 'Quantité', couleur: '#475569', colonnes: ['Durée', 'Quantité'] },
  { id: 'suivi', label: 'Suivi BC / FC / règlement', couleur: '#0369a1',
    colonnes: ['Date BC', 'Réf. BC', 'Statut BC', 'Date FC', 'Réf. FC', 'Statut FC', 'Date règlement', 'Réf. règlement'] },
  { id: 'pj', label: 'Pièces jointes', couleur: '#334155', colonnes: ['Pièces jointes'] },
];

const CLE_MASQUES = 'controle.groupesMasques';
const lireMasques = (): GroupeId[] => {
  try {
    const v = JSON.parse(localStorage.getItem(CLE_MASQUES) || '[]');
    return Array.isArray(v) ? v.filter((x) => GROUPES.some((g) => g.id === x && !g.fixe)) : [];
  } catch { return []; }
};

const ctrlCls = 'h-8 w-8 flex items-center justify-center rounded-md border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 disabled:opacity-40 disabled:hover:bg-white transition-colors';

// ── Types filtres ─────────────────────────────────────────────────────────────
type SearchField = 'numDos' | 'prestation';
type FilterKey   = 'transaction' | 'dateTransaction' | 'partenaire' | 'module' | 'prestataire';

const SEARCH_OPTIONS: { value: SearchField; label: string }[] = [
  { value: 'numDos',     label: 'N° Dossier' },
  { value: 'prestation', label: 'Prestation'  },
];

const DATE_OPTIONS = [
  { value: '',          label: 'Toutes les dates' },
  { value: 'today',     label: "Aujourd'hui"       },
  { value: 'thisWeek',  label: 'Cette semaine'     },
  { value: 'thisMonth', label: 'Ce mois'           },
];

const LIMIT_OPTIONS = [10, 25, 50, 100];

const matchDate = (iso: string, filter: string) => {
  if (!filter) return true;
  const d = new Date(iso);
  const now = new Date();
  if (filter === 'today')     return d.toDateString() === now.toDateString();
  if (filter === 'thisWeek')  {
    const start = new Date(now);
    start.setDate(now.getDate() - now.getDay());
    start.setHours(0, 0, 0, 0);
    return d >= start;
  }
  if (filter === 'thisMonth') return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear();
  return true;
};

// ── Composant ─────────────────────────────────────────────────────────────────
const PageControle = () => {
  const navigate = useNavigate();
  const dispatch = useDispatch<AppDispatch>();

  const { list, meta: rawMeta, loading, error } = useSelector((state: RootState) => state.controle);
  const meta = rawMeta ?? { total: 0, page: 1, limit: 10, totalPages: 1 };

  const [page,  setPage]  = useState(1);
  const [limit, setLimit] = useState(10);

  const [searchField, setSearchField] = useState<SearchField>('numDos');
  const [searchValue, setSearchValue] = useState('');
  const [filters, setFilters] = useState<Record<FilterKey, string>>({
    transaction: '', dateTransaction: '', partenaire: '', module: '', prestataire: '',
  });
  const [openFilter, setOpenFilter] = useState<FilterKey | 'colonnes' | null>(null);
  const [masques, setMasquesState] = useState<GroupeId[]>(lireMasques);

  const basculerGroupe = (id: GroupeId) => {
    const next = masques.includes(id) ? masques.filter((m) => m !== id) : [...masques, id];
    setMasquesState(next);
    try { localStorage.setItem(CLE_MASQUES, JSON.stringify(next)); } catch { /* ignore */ }
  };
  const groupesVisibles = GROUPES.filter((g) => !masques.includes(g.id));
  const nbColonnes = groupesVisibles.reduce((n, g) => n + g.colonnes.length, 0);

  useEffect(() => {
    dispatch(fetchControles({ page, limit }));
  }, [dispatch, page, limit]);

  const handleLimitChange = (newLimit: number) => {
    setLimit(newLimit);
    setPage(1);
  };

  const filterOptions = useMemo(() => ({
    transaction: [...new Set(list.map(i => i.transaction))].filter(Boolean),
    partenaire:  [...new Set(list.map(i => libellePartenaire(i)).filter(Boolean))].sort() as string[],
    module:      [...new Set(list.map(i => i.module?.nom).filter(Boolean))]          as string[],
    prestataire: [...new Set(list.map(i => `${i.user?.nom ?? ''} ${i.user?.prenom ?? ''}`.trim()).filter(Boolean))] as string[],
  }), [list]);

  const setFilter = (key: FilterKey, value: string) => {
    setFilters(prev => ({ ...prev, [key]: prev[key] === value ? '' : value }));
    setOpenFilter(null);
  };

  const clearAll = () => {
    setSearchValue('');
    setFilters({ transaction: '', dateTransaction: '', partenaire: '', module: '', prestataire: '' });
  };

  const activeCount = Object.values(filters).filter(Boolean).length + (searchValue ? 1 : 0);

  // Filtrage côté client (sur la page courante uniquement)
  const filtered = useMemo(() => {
    return list.filter(item => {
      if (searchValue.trim()) {
        const q = searchValue.trim().toLowerCase();
        if (searchField === 'numDos') {
          if (!item.numDosCommun?.toLowerCase().includes(q) && !item.numDosPrestation?.toLowerCase().includes(q)) return false;
        } else {
          if (!item.prestation?.toLowerCase().includes(q)) return false;
        }
      }
      if (filters.transaction    && item.transaction !== filters.transaction) return false;
      if (filters.dateTransaction && !matchDate(item.dateTransaction, filters.dateTransaction)) return false;
      if (filters.partenaire     && libellePartenaire(item) !== filters.partenaire) return false;
      if (filters.module         && item.module?.nom !== filters.module) return false;
      if (filters.prestataire) {
        const full = `${item.user?.nom ?? ''} ${item.user?.prenom ?? ''}`.trim();
        if (full !== filters.prestataire) return false;
      }
      return true;
    });
  }, [list, searchValue, searchField, filters]);

  const resume = useMemo(() => ({
    vente: filtered.filter((i) => i.transaction === 'VENTE').length,
    achat: filtered.filter((i) => i.transaction !== 'VENTE').length,
  }), [filtered]);

  const FILTER_BUTTONS: { key: FilterKey; label: string; options: { value: string; label: string }[] }[] = [
    { key: 'transaction',     label: 'Type',        options: filterOptions.transaction.map(v => ({ value: v, label: v })) },
    { key: 'dateTransaction', label: 'Date',        options: DATE_OPTIONS.slice(1) },
    { key: 'partenaire',      label: 'Partenaire',  options: filterOptions.partenaire.map(v => ({ value: v, label: v })) },
    { key: 'module',          label: 'Module',      options: filterOptions.module.map(v => ({ value: v, label: v })) },
    { key: 'prestataire',     label: 'Prestataire', options: filterOptions.prestataire.map(v => ({ value: v, label: v })) },
  ];
  const libelleFiltre = (key: FilterKey, v: string) =>
    key === 'dateTransaction' ? (DATE_OPTIONS.find((d) => d.value === v)?.label ?? v) : v;

  // ── Cellules par groupe (fonctions de rendu, pas de composants) ─────────────
  const cellules = (item: (typeof list)[number]): Record<GroupeId, React.ReactNode> => ({
    transaction: (
      <>
        <Td muted>{formatDate(item.dateTransaction)}</Td>
        <td className="px-3 py-2.5 align-middle whitespace-nowrap">
          <Badge label={item.transaction === 'VENTE' ? 'Vente' : item.transaction === 'ACHAT' ? 'Achat' : item.transaction} color={item.transaction === 'VENTE' ? 'indigo' : 'amber'} />
        </td>
        <td className="px-3 py-2.5 align-middle whitespace-nowrap">
          <Badge label={item.statutTransaction == 'ANNULER' ? 'Annulée' : item.statutTransaction == 'MODIFIER' ? 'Modifiée' : item.statutTransaction} color={item.statutTransaction == 'ANNULER' ? 'red' : 'gray'} />
        </td>
        <td className="px-3 py-2.5 align-middle whitespace-nowrap">
          <span className="text-xs font-medium uppercase tracking-wide text-slate-600">{item.module.nom}</span>
        </td>
      </>
    ),
    dossier: (
      <>
        <Td first>{beneficiairesDeLigne(item, list) || <span className="text-slate-300">—</span>}</Td>
        <Td mono muted>{numerosBilletDeLigne(item, list) || '—'}</Td>
        <Td mono>{item.numDosCommun}</Td>
        <Td mono>{item.numDosPrestation}</Td>
        <Td mono muted>{item.origineLigne}</Td>
        <Td>{item.prestation}</Td>
        <td className="max-w-[220px] truncate px-3 py-2.5 align-middle text-tableau text-slate-500" title={item.commentaire || ''}>{item.commentaire || '—'}</td>
        <Td>
          {libellePartenaire(item) || '—'}
          {item.partenaire?.type && (
            <span className="ml-1.5 text-2xs uppercase tracking-wide text-slate-400">{TYPE_PARTENAIRE[item.partenaire.type] ?? item.partenaire.type}</span>
          )}
        </Td>
        <Td muted>{item.user?.nom} {item.user?.prenom}</Td>
      </>
    ),
    taxe: (
      <>
        <Td right first>{formatDevise(item.tauxTaxe, '%')}</Td>
        <Td right>{formatDevise(item.montantTaxeDevise, item.cmDevise)}</Td>
        <Td right>{formatAriary(item.montantTaxeAriary)}</Td>
      </>
    ),
    bc: (
      <>
        <Td right first>{formatDevise(item.cmPuDevise, item.cmDevise)}</Td>
        <Td right>{formatDevise(item.cmCuDevise, item.cmDevise)}</Td>
        <Td muted>{item.cmDevise}</Td>
        <Td right>{item.cmTauxChange.toLocaleString('fr-FR')}</Td>
        <Td right>{formatAriary(item.cmPuAriary)}</Td>
        <Td right>{formatAriary(item.cmCuAriary)}</Td>
        <Td right><span className="font-semibold text-slate-900">{formatDevise(item.cmMDevise, item.cmDevise)}</span></Td>
        <Td right>{item.cmCDevise.toLocaleString('fr-FR', { maximumFractionDigits: 4 })}</Td>
        <Td right><span className="font-semibold text-slate-900">{formatAriary(item.cmMAriary)}</span></Td>
        <Td right>{item.cmCAriary.toLocaleString('fr-FR', { maximumFractionDigits: 4 })}</Td>
      </>
    ),
    facture: (
      <>
        <Td right first>{formatDevise(item.fcPuDevise, item.fcDevise)}</Td>
        <Td right>{formatDevise(item.fcCuDevise, item.fcDevise)}</Td>
        <Td muted>{item.fcDevise}</Td>
        <Td right>{item.fcTauxChange === 0 ? '—' : item.fcTauxChange.toLocaleString('fr-FR')}</Td>
        <Td right>{formatAriary(item.fcPuAriary)}</Td>
        <Td right>{formatAriary(item.fcCuAriary)}</Td>
        <Td right><span className="font-semibold text-slate-900">{formatDevise(item.fcMDevise, item.fcDevise)}</span></Td>
        <Td right>{item.fcCDevise.toLocaleString('fr-FR', { maximumFractionDigits: 4 })}</Td>
        <Td right><span className="font-semibold text-slate-900">{formatAriary(item.fcMAriary)}</span></Td>
        <Td right>{item.fcCAriary.toLocaleString('fr-FR', { maximumFractionDigits: 4 })}</Td>
      </>
    ),
    quantite: (
      <>
        <Td first>{item.duree}</Td>
        <Td right>{item.quantite}</Td>
      </>
    ),
    suivi: (
      <>
        <Td muted first>{formatDate(item.dateBC)}</Td>
        <Td mono>{item.refBC || '—'}</Td>
        <td className="px-3 py-2.5 align-middle whitespace-nowrap">{item.statusBC ? <Badge label={item.statusBC} color="gray" /> : <span className="text-slate-300">—</span>}</td>
        <Td muted>{formatDate(item.dateFc)}</Td>
        <Td mono>{item.refFc || '—'}</Td>
        <td className="px-3 py-2.5 align-middle whitespace-nowrap">
          {item.statutPaiementFc
            ? <Badge label={STATUT_FC[item.statutPaiementFc]?.label ?? item.statutPaiementFc} color={STATUT_FC[item.statutPaiementFc]?.color ?? 'gray'} />
            : item.statusFc
              ? <Badge label={item.statusFc} color="gray" />
              : <span className="text-slate-300">—</span>}
        </td>
        <Td muted>{formatDate(item.dateReglement)}</Td>
        <Td mono>{item.refReglement || '—'}</Td>
      </>
    ),
    pj: (
      <td className="border-l border-slate-100 px-3 py-2.5 align-middle">
        {item.pjControle.length === 0 ? (
          <span className="text-xs text-slate-400">Aucune</span>
        ) : (
          <div className="flex flex-col gap-1">
            {item.pjControle.map(pj => (
              <a key={pj.id} href={`${API_URL}/${pj.url}`} target="_blank" rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 whitespace-nowrap text-xs font-medium text-slate-700 hover:text-slate-950 hover:underline">
                <FiFileText size={12} className="text-slate-400" /> {TYPE_PJ[pj.type] ?? pj.type}
                {/\.pdf$/i.test(pj.url) && <span className="text-2xs font-semibold text-red-600">PDF</span>}
              </a>
            ))}
          </div>
        )}
      </td>
    ),
  });

  // Numéros de pages affichés
  const pages = Array.from({ length: meta.totalPages }, (_, i) => i + 1)
    .filter(p => p === 1 || p === meta.totalPages || Math.abs(p - page) <= 1)
    .reduce<(number | '...')[]>((acc, p, idx, arr) => {
      if (idx > 0 && p - (arr[idx - 1] as number) > 1) acc.push('...');
      acc.push(p);
      return acc;
    }, []);

  return (
    <div onClick={() => setOpenFilter(null)} className="flex h-full flex-col overflow-hidden bg-slate-50 font-sans text-sm text-slate-900">

      {/* ── En-tête ── */}
      <header className="shrink-0 border-b border-slate-200 bg-white px-6 py-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <button type="button" onClick={() => navigate(-1)} title="Retour"
              className="rounded-lg p-2 text-slate-400 transition-all hover:bg-slate-100 hover:text-slate-900">
              <FiArrowLeft size={18} />
            </button>
            <div>
              <h1 className="text-lg font-semibold tracking-tight text-slate-900">Contrôle</h1>
              <p className="text-xs text-slate-500">Audit des ventes et achats : bons de commande, factures et règlements.</p>
            </div>
          </div>

          <div className="flex min-w-[320px] max-w-xl flex-1 items-center rounded-lg border border-slate-200 bg-slate-50 focus-within:bg-white focus-within:ring-2 focus-within:ring-slate-200">
            <select value={searchField} onChange={e => setSearchField(e.target.value as SearchField)}
              className="h-10 cursor-pointer rounded-l-lg border-r border-slate-200 bg-transparent pl-3 pr-2 text-xs font-medium text-slate-600 focus:outline-none">
              {SEARCH_OPTIONS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
            <div className="relative flex-1">
              <FiSearch size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input type="text" value={searchValue} onChange={e => setSearchValue(e.target.value)}
                placeholder={searchField === 'numDos' ? 'Rechercher un N° de dossier…' : 'Rechercher une prestation…'}
                className="h-10 w-full bg-transparent pl-9 pr-9 text-sm outline-none" />
              {searchValue && (
                <button type="button" onClick={() => setSearchValue('')} title="Effacer"
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700">
                  <FiX size={14} />
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Filtres */}
        <div className="mt-3 flex flex-wrap items-center gap-2">
          {FILTER_BUTTONS.map(fb => {
            const active = filters[fb.key];
            const isOpen = openFilter === fb.key;
            return (
              <div key={fb.key} className="relative" onClick={e => e.stopPropagation()}>
                <button type="button" onClick={() => setOpenFilter(isOpen ? null : fb.key)}
                  className={[
                    'flex h-8 items-center gap-1.5 rounded-full border px-3 text-xs font-medium transition-colors',
                    active ? 'border-slate-900 bg-slate-900 text-white' : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:text-slate-900',
                  ].join(' ')}>
                  {fb.label}
                  {active && <span className="max-w-[120px] truncate font-normal text-white/80">: {libelleFiltre(fb.key, active)}</span>}
                  <FiChevronDown size={12} className="opacity-60" />
                </button>
                {isOpen && (
                  <div className="absolute left-0 top-full z-30 mt-1 max-h-72 min-w-[180px] overflow-y-auto rounded-lg border border-slate-200 bg-white py-1 shadow-lg">
                    {fb.options.length === 0 ? (
                      <p className="px-3 py-2 text-xs italic text-slate-400">Aucune option</p>
                    ) : fb.options.map(opt => (
                      <button key={opt.value} type="button" onClick={() => setFilter(fb.key, opt.value)}
                        className={[
                          'flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-xs transition-colors hover:bg-slate-50',
                          filters[fb.key] === opt.value ? 'font-semibold text-slate-900' : 'text-slate-600',
                        ].join(' ')}>
                        {opt.label}
                        {filters[fb.key] === opt.value && <span>✓</span>}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            );
          })}

          {activeCount > 0 && (
            <button type="button" onClick={clearAll}
              className="h-8 rounded-full px-3 text-xs font-medium text-slate-500 hover:bg-slate-100 hover:text-slate-900">
              Réinitialiser ({activeCount})
            </button>
          )}

          <div className="ml-auto flex items-center gap-3">
            {!loading && !error && (
              <p className="text-xs text-slate-500">
                <span className="font-semibold text-slate-900">{filtered.length}</span> ligne{filtered.length > 1 ? 's' : ''} affichée{filtered.length > 1 ? 's' : ''}
                <span className="mx-1.5 text-slate-300">·</span>
                <span className="text-indigo-700">{resume.vente} vente{resume.vente > 1 ? 's' : ''}</span>
                <span className="mx-1.5 text-slate-300">·</span>
                <span className="text-amber-700">{resume.achat} achat{resume.achat > 1 ? 's' : ''}</span>
                <span className="mx-1.5 text-slate-300">·</span>
                {meta.total} au total
              </p>
            )}
            <div className="relative" onClick={e => e.stopPropagation()}>
              <button type="button" onClick={() => setOpenFilter(openFilter === 'colonnes' ? null : 'colonnes')}
                className="flex h-8 items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 text-xs font-medium text-slate-600 hover:bg-slate-50">
                <FiEyeOff size={13} /> Colonnes{masques.length > 0 && <span className="text-slate-400">({masques.length} masqué{masques.length > 1 ? 's' : ''})</span>}
              </button>
              {openFilter === 'colonnes' && (
                <div className="absolute right-0 top-full z-30 mt-1 w-64 rounded-lg border border-slate-200 bg-white py-1 shadow-lg">
                  <p className="px-3 pb-1 pt-2 text-2xs font-semibold uppercase tracking-wide text-slate-400">Groupes affichés</p>
                  {GROUPES.map((g) => (
                    <label key={g.id} className={`flex items-center gap-2.5 px-3 py-2 text-xs ${g.fixe ? 'text-slate-400' : 'cursor-pointer text-slate-700 hover:bg-slate-50'}`}>
                      <input type="checkbox" checked={!masques.includes(g.id)} disabled={g.fixe}
                        onChange={() => basculerGroupe(g.id)} className="accent-slate-900" />
                      <span className="h-2 w-2 rounded-full" style={{ background: g.couleur }} />
                      <span className="flex-1">{g.label}</span>
                      <span className="text-slate-400">{g.colonnes.length}</span>
                    </label>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </header>

      {/* ── Contenu ── */}
      <main className="flex min-h-0 flex-1 flex-col p-6">
        {loading && (
          <div className="flex flex-1 items-center justify-center text-slate-400">
            <svg className="mr-3 h-5 w-5 animate-spin text-slate-500" viewBox="0 0 24 24" fill="none">
              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8z" />
            </svg>
            Chargement des contrôles…
          </div>
        )}

        {error && (
          <div className="flex items-center gap-3 rounded-lg border border-red-100 bg-red-50 px-4 py-3 text-tableau text-red-700">
            <FiAlertCircle size={18} /> <span>{error}</span>
          </div>
        )}

        {!loading && !error && (
          <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-lg border border-slate-200 bg-white shadow-sm">
            <div className="min-h-0 flex-1 overflow-auto">
              <table className="w-full border-separate border-spacing-0 text-sm">
                <thead className="sticky top-0 z-20">
                  <tr>
                    {groupesVisibles.map((g, i) => (
                      <th key={g.id} colSpan={g.colonnes.length}
                        className={`border-b border-slate-200 bg-white px-3 pb-1.5 pt-2.5 text-left text-2xs font-semibold uppercase tracking-wide ${i > 0 ? 'border-l border-l-slate-100' : ''}`}
                        style={{ color: g.couleur }}>
                        <span className="inline-flex items-center gap-1.5">
                          <span className="h-1.5 w-1.5 rounded-full" style={{ background: g.couleur }} />
                          {g.label}
                          {!g.fixe && (
                            <button type="button" onClick={(e) => { e.stopPropagation(); basculerGroupe(g.id); }} title={`Masquer « ${g.label} »`}
                              className="ml-1 rounded p-0.5 text-slate-300 hover:bg-slate-100 hover:text-slate-600">
                              <FiEyeOff size={11} />
                            </button>
                          )}
                        </span>
                      </th>
                    ))}
                  </tr>
                  <tr>
                    {groupesVisibles.map((g, gi) => g.colonnes.map((col, ci) => (
                      <th key={col}
                        className={`border-b border-slate-200 bg-slate-50 px-3 py-2.5 text-left align-bottom text-2xs font-semibold text-slate-500 ${gi > 0 && ci === 0 ? 'border-l border-l-slate-200' : ''}`}>
                        <EnTeteControle col={col} />
                      </th>
                    )))}
                  </tr>
                </thead>
                <tbody>
                  {filtered.length === 0 ? (
                    <tr>
                      <td colSpan={nbColonnes} className="py-16 text-center text-slate-400">
                        <FiFileText size={28} className="mx-auto mb-3 opacity-40" />
                        <p className="text-tableau">{list.length === 0 ? 'Aucune donnée disponible' : 'Aucun résultat pour ces filtres'}</p>
                        {list.length > 0 && activeCount > 0 && (
                          <button type="button" onClick={clearAll}
                            className="mt-3 rounded-md border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50">
                            Réinitialiser les filtres
                          </button>
                        )}
                      </td>
                    </tr>
                  ) : filtered.map(item => {
                    const c = cellules(item);
                    return (
                      <tr key={item.id} className="transition-colors hover:bg-slate-50 [&>td]:border-b [&>td]:border-slate-100">
                        {groupesVisibles.map((g) => <React.Fragment key={g.id}>{c[g.id]}</React.Fragment>)}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* ── Pagination ── */}
            <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-white px-4 py-3 text-xs text-slate-500">
              <div className="flex items-center gap-4">
                <span>
                  Page <span className="font-semibold text-slate-900">{meta.page}</span> sur{' '}
                  <span className="font-semibold text-slate-900">{meta.totalPages}</span>
                  <span className="mx-1.5 text-slate-300">·</span>
                  {meta.total} entrée{meta.total > 1 ? 's' : ''}
                </span>
                <label className="flex items-center gap-1.5">
                  <span className="text-slate-400">Lignes par page</span>
                  <select value={limit} onChange={e => handleLimitChange(Number(e.target.value))}
                    className="h-8 cursor-pointer rounded-md border border-slate-200 bg-white px-2 text-xs focus:outline-none focus:ring-2 focus:ring-slate-200">
                    {LIMIT_OPTIONS.map(l => <option key={l} value={l}>{l}</option>)}
                  </select>
                </label>
              </div>

              <div className="flex items-center gap-1">
                <button type="button" onClick={() => setPage(1)} disabled={page === 1} className={ctrlCls} title="Première page">«</button>
                <button type="button" onClick={() => setPage(p => Math.max(1, p - 1))} disabled={page === 1} className={ctrlCls} title="Page précédente">
                  <FiChevronLeft size={14} />
                </button>
                {pages.map((p, idx) =>
                  p === '...' ? (
                    <span key={`ellipsis-${idx}`} className="flex h-8 w-8 items-center justify-center text-slate-400">…</span>
                  ) : (
                    <button key={p} type="button" onClick={() => setPage(p)}
                      className={page === p
                        ? 'flex h-8 min-w-8 items-center justify-center rounded-md bg-slate-900 px-2 text-xs font-medium text-white'
                        : 'flex h-8 min-w-8 items-center justify-center rounded-md px-2 text-xs font-medium text-slate-600 hover:bg-slate-100'}>
                      {p}
                    </button>
                  )
                )}
                <button type="button" onClick={() => setPage(p => Math.min(meta.totalPages, p + 1))} disabled={page === meta.totalPages} className={ctrlCls} title="Page suivante">
                  <FiChevronRight size={14} />
                </button>
                <button type="button" onClick={() => setPage(meta.totalPages)} disabled={page === meta.totalPages} className={ctrlCls} title="Dernière page">»</button>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
};

export default PageControle;
