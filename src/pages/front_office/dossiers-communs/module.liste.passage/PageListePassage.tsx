// Liste des passagers : billets par date de départ, sur une période (pagination serveur).
// Même présentation que le back office et Miles compagnie (kit src/components/admin).
import React, { useEffect, useState, useMemo } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import type { AppDispatch, RootState } from '../../../../app/store';
import {
  fetchPassagersByDateRange,
  type Passager,
} from '../../../../app/front_office/parametre_liste_passager/passagerListeSlice';
import { fetchPays } from '../../../../app/front_office/parametre_ticketing/paysSlice';
import axiosInstance from '../../../../service/Axios';
import { FiDownload, FiEye, FiX, FiSearch, FiUsers, FiArrowRight } from 'react-icons/fi';
import { usePassagerPdf } from '../module.pdf/pdf.generation/hooks/usePdfGenerator';
import type { PassagerPdfFilters } from '../module.pdf/pdf.generation/generators/passager.generator';
import { useDebouncedValue } from '../../../../hooks/useDebouncedValue';
import Pagination from '../../../../components/Pagination';
import { formatStatut } from '../../../../utils/statut';
import {
  PageAdmin, TableauAdmin, BoutonAdmin, MessageAdmin, inputAdmin, type ColonneAdmin,
} from '../../../../components/admin';

// ─── Dates (heure locale) ─────────────────────────────────────────────────────
// Pas de toISOString() : il passe en UTC et décale d'un jour (Madagascar = UTC+3, avant 3 h du matin).
const iso = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

const ceMois = () => {
  const now = new Date();
  return {
    startDate: iso(new Date(now.getFullYear(), now.getMonth(), 1)),
    endDate: iso(new Date(now.getFullYear(), now.getMonth() + 1, 0)),
  };
};
const aujourdhui = () => { const d = iso(new Date()); return { startDate: d, endDate: d }; };
const demain = () => {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  return { startDate: iso(d), endDate: iso(d) };
};
const cetteSemaine = () => {
  const now = new Date();
  const debut = new Date(now);
  debut.setDate(now.getDate() - ((now.getDay() + 6) % 7)); // lundi (dimanche compris dans la semaine en cours)
  const fin = new Date(debut);
  fin.setDate(debut.getDate() + 6);
  return { startDate: iso(debut), endDate: iso(fin) };
};

const RACCOURCIS = [
  { cle: 'today', libelle: "Aujourd'hui", periode: aujourdhui },
  { cle: 'tomorrow', libelle: 'Demain', periode: demain },
  { cle: 'week', libelle: 'Cette semaine', periode: cetteSemaine },
  { cle: 'month', libelle: 'Ce mois', periode: ceMois },
] as const;

const fmtDate = (d: string) => new Date(d).toLocaleDateString('fr-FR');

const STATUTS: Record<string, string> = {
  PLANIFIE: 'bg-blue-50 text-blue-700 ring-blue-200',
  REPORTE: 'bg-amber-50 text-amber-700 ring-amber-200',
  ANNULE: 'bg-red-50 text-red-600 ring-red-200',
};

const BadgeStatutPassager = ({ statut }: { statut: string }) => (
  <span className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-2xs font-semibold ring-1 ${STATUTS[statut] ?? 'bg-slate-100 text-slate-600 ring-slate-200'}`}>
    <span className="h-1.5 w-1.5 rounded-full bg-current opacity-80" aria-hidden="true" />
    {formatStatut(statut)}
  </span>
);

const selectFiltre = 'h-9 rounded-lg border border-slate-300 bg-white px-2.5 text-sm text-slate-700 focus:border-marine/50 focus:outline-none focus:ring-2 focus:ring-marine/15';

// ─── Filtres ──────────────────────────────────────────────────────────────────

interface Filters {
  typeVol: string; status: string; villeDepart: string; villeArrivee: string;
}

const emptyFilters: Filters = { typeVol: '', status: '', villeDepart: '', villeArrivee: '' };

const decouperItineraire = (p: Passager) => {
  const [depart = '', arrivee = ''] = p.itineraire?.split('→').map((s) => s.trim()) ?? [];
  return { depart, arrivee };
};

// Filtres additionnels non couverts par le backend (typeVol/villeDepart/villeArrivee) :
// appliqués côté client. `search`/`status` sont eux envoyés au serveur (voir l'effet de chargement),
// ils sont réévalués ici aussi mais restent alors sans effet (déjà garantis par la requête).
const matchesLocalFilters = (p: Passager, filters: Filters, search: string): boolean => {
  const { depart, arrivee } = decouperItineraire(p);
  const q = search.toLowerCase();
  const matchSearch = !q || [p.nom, p.pnr, p.owner, p.numeroVol].some((v) => v?.toLowerCase().includes(q));
  return (
    matchSearch &&
    (!filters.typeVol      || p.typeVol === filters.typeVol) &&
    (!filters.status       || p.status === filters.status) &&
    (!filters.villeDepart  || depart.toLowerCase().includes(filters.villeDepart.toLowerCase())) &&
    (!filters.villeArrivee || arrivee.toLowerCase().includes(filters.villeArrivee.toLowerCase()))
  );
};

// ─── Pastille d'un filtre actif (même rendu que Miles compagnie) ──────────────
const FiltreActif: React.FC<{ label: string; onRemove: () => void }> = ({ label, onRemove }) => (
  <span className="inline-flex items-center gap-1 rounded-full bg-ciel-clair px-2.5 py-0.5 text-xs font-medium text-marine ring-1 ring-ciel/40">
    {label}
    <button type="button" onClick={onRemove} aria-label={`Retirer le filtre ${label}`} className="rounded-full text-marine/60 hover:text-marine">
      <FiX size={11} />
    </button>
  </span>
);

// ─── Component ────────────────────────────────────────────────────────────────

const PageListePassage: React.FC = () => {
  const dispatch = useDispatch<AppDispatch>();

  const {
    passagers = [],
    meta = { total: 0, page: 1, limit: 10, totalPages: 1 },
    loading,
    error,
  } = useSelector((state: RootState) => state.passagerListe);
  const { items: paysList } = useSelector((state: RootState) => state.pays);

  const [startDate, setStartDate] = useState(() => ceMois().startDate);
  const [endDate, setEndDate]     = useState(() => ceMois().endDate);
  const [filters, setFilters]     = useState<Filters>(emptyFilters);
  const [search, setSearch]       = useState('');
  const debouncedSearch = useDebouncedValue(search, 400);
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [exporting, setExporting] = useState(false);

  const allVilles = useMemo(() => {
    const set = new Set<string>();
    paysList.forEach((p) => p.DestinationVoyage?.forEach((d) => set.add(d.ville)));
    return Array.from(set).sort();
  }, [paysList]);

  // Dérivé de la page actuellement chargée uniquement — le backend ne fournit pas
  // (encore) de liste distincte des types de vol sur toute la période paginée.
  const allTypeVols = useMemo(() => {
    const set = new Set(passagers.map((p) => p.typeVol).filter(Boolean));
    return Array.from(set).sort();
  }, [passagers]);

  useEffect(() => { dispatch(fetchPays()); }, [dispatch]);

  // Revenir à la page 1 quand la période, la recherche ou le statut changent
  useEffect(() => {
    setPage(1);
  }, [startDate, endDate, debouncedSearch, filters.status]);

  useEffect(() => {
    if (startDate && endDate) {
      dispatch(fetchPassagersByDateRange({
        startDate,
        endDate,
        page,
        limit,
        search: debouncedSearch || undefined,
        statut: filters.status || undefined,
      }));
    }
  }, [dispatch, startDate, endDate, page, limit, debouncedSearch, filters.status]);

  const raccourciActif = RACCOURCIS.find((r) => {
    const p = r.periode();
    return p.startDate === startDate && p.endDate === endDate;
  })?.cle;

  // Filtres additionnels (typeVol/villeDepart/villeArrivee), non supportés par le
  // backend, appliqués sur la page actuellement chargée uniquement.
  const filtered = useMemo(
    () => passagers.filter((p) => matchesLocalFilters(p, filters, search)),
    [passagers, filters, search]
  );

  const setFilter = (key: keyof Filters, value: string) => setFilters((prev) => ({ ...prev, [key]: value }));
  const clearAllFilters = () => { setFilters(emptyFilters); setSearch(''); };
  const activeFilterCount = Object.values(filters).filter(Boolean).length + (search ? 1 : 0);

  const { generate: generatePdf, preview: previewPdf, loading: pdfLoading } = usePassagerPdf();

  // L'export/aperçu PDF doit couvrir toute la période, pas seulement la page affichée
  // à l'écran : on interroge l'API en mode legacy (sans page/limit → tableau brut,
  // rétrocompatible) puis on applique les mêmes filtres que la vue à l'écran.
  const fetchFullRangeForExport = async (): Promise<Passager[]> => {
    const res = await axiosInstance.get('/billet/search-by-date-range', {
      params: { startDate, endDate },
    });
    if (!res.data.success) return [];
    return res.data.data as Passager[];
  };

  const buildPdfFilters = (): PassagerPdfFilters => ({
    startDate, endDate,
    ...(filters.typeVol      && { typeVol:      filters.typeVol }),
    ...(filters.status       && { status:       filters.status }),
    ...(filters.villeDepart  && { villeDepart:  filters.villeDepart }),
    ...(filters.villeArrivee && { villeArrivee: filters.villeArrivee }),
  });

  const handlePreviewPdf = async () => {
    setExporting(true);
    try {
      const all = await fetchFullRangeForExport();
      previewPdf(all.filter((p) => matchesLocalFilters(p, filters, search)), buildPdfFilters());
    } finally {
      setExporting(false);
    }
  };

  const handleExportPdf = async () => {
    setExporting(true);
    try {
      const all = await fetchFullRangeForExport();
      generatePdf(all.filter((p) => matchesLocalFilters(p, filters, search)), buildPdfFilters(), undefined, `passagers-${startDate}-${endDate}.pdf`);
    } finally {
      setExporting(false);
    }
  };

  // ── Colonnes ──
  const colonnes: ColonneAdmin<Passager>[] = [
    {
      cle: 'depart', titre: 'Départ',
      rendu: (p) => (
        <div className="flex flex-col whitespace-nowrap">
          <span className="font-medium text-slate-800">{fmtDate(p.dateDepart)}</span>
          <span className="text-2xs tabular-nums text-slate-500">
            {p.heureDepart || '—'} <FiArrowRight size={9} className="inline text-slate-300" aria-label="arrivée" /> {p.heureArrive || '—'}
          </span>
        </div>
      ),
    },
    {
      cle: 'passager', titre: 'Passager',
      rendu: (p) => <span className="whitespace-nowrap font-medium text-slate-900">{p.nom}</span>,
    },
    {
      cle: 'pnr', titre: 'PNR',
      rendu: (p) => p.pnr ? (
        <span className="rounded-md bg-ciel-clair px-2 py-0.5 font-mono text-xs font-semibold text-marine ring-1 ring-ciel/40">{p.pnr}</span>
      ) : <span className="text-xs italic text-slate-400">—</span>,
    },
    {
      cle: 'vol', titre: 'Vol',
      rendu: (p) => (
        <div className="flex flex-col whitespace-nowrap">
          <span className="font-mono text-xs font-semibold text-slate-800">{p.numeroVol || '—'}</span>
          {p.typeVol && <span className="text-2xs text-slate-500">{p.typeVol}</span>}
        </div>
      ),
    },
    {
      cle: 'itineraire', titre: 'Itinéraire',
      rendu: (p) => {
        const { depart, arrivee } = decouperItineraire(p);
        return depart && arrivee ? (
          <span className="inline-flex items-center gap-1.5 whitespace-nowrap text-slate-700">
            {depart} <FiArrowRight size={11} className="text-ciel" aria-hidden="true" /> {arrivee}
          </span>
        ) : <span className="text-slate-700">{p.itineraire || '—'}</span>;
      },
    },
    {
      cle: 'owner', titre: 'Owner',
      rendu: (p) => <span className="whitespace-nowrap text-slate-600">{p.owner || '—'}</span>,
    },
    {
      cle: 'statut', titre: 'Statut',
      rendu: (p) => <BadgeStatutPassager statut={p.status} />,
    },
  ];

  // ── Filtres de la barre d'outils ──
  const filtresBarre = (
    <>
      <div className="relative w-full sm:w-60">
        <FiSearch size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" aria-hidden="true" />
        <input type="search" value={search} onChange={(e) => setSearch(e.target.value)}
          placeholder="Passager, PNR, vol, owner…" aria-label="Rechercher"
          className={`${inputAdmin} pl-9 pr-8 [&::-webkit-search-cancel-button]:hidden`} />
        {search && (
          <button type="button" onClick={() => setSearch('')} aria-label="Effacer la recherche"
            className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-0.5 text-slate-400 hover:text-slate-700"><FiX size={13} /></button>
        )}
      </div>
      <select value={filters.villeDepart} onChange={(e) => setFilter('villeDepart', e.target.value)} aria-label="Ville de départ" className={`${selectFiltre} max-w-40`}>
        <option value="">Tous les départs</option>
        {allVilles.map((v) => <option key={v} value={v}>{v}</option>)}
      </select>
      <select value={filters.villeArrivee} onChange={(e) => setFilter('villeArrivee', e.target.value)} aria-label="Ville d'arrivée" className={`${selectFiltre} max-w-40`}>
        <option value="">Toutes les arrivées</option>
        {allVilles.map((v) => <option key={v} value={v}>{v}</option>)}
      </select>
      <select value={filters.status} onChange={(e) => setFilter('status', e.target.value)} aria-label="Statut" className={selectFiltre}>
        <option value="">Tous les statuts</option>
        <option value="PLANIFIE">Planifié</option>
        <option value="REPORTE">Reporté</option>
        <option value="ANNULE">Annulé</option>
      </select>
      <select value={filters.typeVol} onChange={(e) => setFilter('typeVol', e.target.value)} aria-label="Type de vol" className={selectFiltre}>
        <option value="">Tous les types</option>
        {allTypeVols.map((t) => <option key={t} value={t}>{t}</option>)}
      </select>
    </>
  );

  const occupe = pdfLoading || exporting;

  return (
    <PageAdmin
      surtitre="Dossiers communs"
      titre="Liste des passagers"
      description="Passagers des billets par date de départ, sur la période choisie."
      icone={<FiUsers size={16} />}
      accent="ciel"
      retour="/"
      actions={(
        <>
          <BoutonAdmin variante="secondaire" icone={<FiEye size={14} />} onClick={handlePreviewPdf}
            disabled={occupe || meta.total === 0} title="Aperçu PDF de toute la période (pas seulement la page affichée)">
            {exporting && !pdfLoading ? 'Chargement…' : 'Aperçu'}
          </BoutonAdmin>
          <BoutonAdmin icone={<FiDownload size={14} />} onClick={handleExportPdf}
            disabled={occupe || meta.total === 0} title="Exporter en PDF toute la période (pas seulement la page affichée)">
            {occupe ? 'Génération…' : 'Exporter PDF'}
          </BoutonAdmin>
        </>
      )}
    >
      <div className="flex flex-col gap-3">
        {/* ── Période ── */}
        <div className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
          <div className="flex items-center gap-2">
            <label className="flex items-center gap-2">
              <span className="text-2xs font-medium uppercase tracking-wide text-slate-500">Du</span>
              <input type="date" value={startDate} max={endDate || undefined} onChange={(e) => setStartDate(e.target.value)} className={`${inputAdmin} w-auto`} />
            </label>
            <label className="flex items-center gap-2">
              <span className="text-2xs font-medium uppercase tracking-wide text-slate-500">au</span>
              <input type="date" value={endDate} min={startDate || undefined} onChange={(e) => setEndDate(e.target.value)} className={`${inputAdmin} w-auto`} />
            </label>
          </div>
          <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1" role="group" aria-label="Raccourcis de période">
            {RACCOURCIS.map((r) => {
              const actif = raccourciActif === r.cle;
              return (
                <button key={r.cle} type="button" aria-pressed={actif}
                  onClick={() => { const p = r.periode(); setStartDate(p.startDate); setEndDate(p.endDate); }}
                  className={`rounded-md px-3 py-1 text-xs font-medium transition-colors ${
                    actif ? 'bg-white text-marine shadow-sm ring-1 ring-slate-200' : 'text-slate-600 hover:text-slate-900'
                  }`}>
                  {r.libelle}
                </button>
              );
            })}
          </div>
        </div>

        {/* ── Filtres actifs ── */}
        {activeFilterCount > 0 && (
          <div className="flex flex-wrap items-center gap-1.5">
            {filters.villeDepart  && <FiltreActif label={`Départ : ${filters.villeDepart}`}   onRemove={() => setFilter('villeDepart', '')} />}
            {filters.villeArrivee && <FiltreActif label={`Arrivée : ${filters.villeArrivee}`} onRemove={() => setFilter('villeArrivee', '')} />}
            {filters.status       && <FiltreActif label={formatStatut(filters.status)}         onRemove={() => setFilter('status', '')} />}
            {filters.typeVol      && <FiltreActif label={`Type : ${filters.typeVol}`}          onRemove={() => setFilter('typeVol', '')} />}
            {search               && <FiltreActif label={`« ${search} »`}                      onRemove={() => setSearch('')} />}
            <button type="button" onClick={clearAllFilters}
              className="ml-1 inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-red-600">
              <FiX size={11} /> Tout effacer
            </button>
            {filtered.length !== passagers.length && (
              <span className="ml-auto text-2xs text-slate-400">
                {filtered.length} sur {passagers.length} affichés sur cette page
              </span>
            )}
          </div>
        )}

        <MessageAdmin texte={error} erreur />

        <TableauAdmin
          colonnes={colonnes}
          lignes={filtered}
          cleLigne={(p) => `${p.pnr}-${p.nom}-${p.numeroVol}-${p.dateDepart}`}
          chargement={loading}
          filtres={filtresBarre}
          totalServeur={meta.total}
          libelleCompte="passager"
          vide={passagers.length === 0 ? 'Aucun passager pour cette période.' : 'Aucun passager pour ces filtres sur cette page.'}
        />

        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
          <Pagination
            meta={meta}
            onPageChange={setPage}
            onLimitChange={(l) => { setLimit(l); setPage(1); }}
            itemLabel="passager"
          />
        </div>
      </div>
    </PageAdmin>
  );
};

export default PageListePassage;
