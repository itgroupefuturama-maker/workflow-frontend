// Miles compagnie : comptes fidélité des bénéficiaires par compagnie (identifiant, carte, solde, expiration).
// Même présentation que le back office (kit src/components/admin) : en-tête, tableau, modales.
import React, { useEffect, useMemo, useState } from 'react';
import type { AppDispatch, RootState } from '../../../../app/store';
import { useDispatch, useSelector } from 'react-redux';
import { fetchFournisseurs } from '../../../../app/back_office/fournisseursSlice';
import { fetchClientBeneficiaires } from '../../../../app/back_office/clientBeneficiairesSlice';
import {
  addMilesCompagnie, createCompagnieClient,
  fetchCompagnieClients, updateMilesCompagnie,
  type CompagnieClient,
} from '../../../../app/front_office/parametre_miles_compagnie/compagnieClientsSlice';
import {
  FiPlus, FiCreditCard, FiAward, FiEdit2, FiSearch, FiX, FiClock, FiSliders,
} from 'react-icons/fi';
import type { FormState } from './components/ModalCreateCompagnie';
import ModalCreateCompagnie from './components/ModalCreateCompagnie';
import ModalAddMiles from './components/ModalAddMiles';
import ModalUpdateMiles from './components/ModalUpdateMiles';
import ModalSearchBenef from './components/ModalSearchBenef';
import MotDePasseMasque from './components/MotDePasseMasque';
import { useDebouncedValue } from '../../../../hooks/useDebouncedValue';
import Pagination from '../../../../components/Pagination';
import {
  PageAdmin, TableauAdmin, ModalAdmin, BoutonAdmin, inputAdmin, type ColonneAdmin,
} from '../../../../components/admin';

const useAppDispatch = () => useDispatch<AppDispatch>();

const emptyForm: FormState = {
  identifiant: '', motDePasse: '', numeroCarte: '',
  clientBeneficiaireId: '', fournisseurId: '', miles: 0, dateExpiration: '',
};

interface CCFilters {
  client: string;
  fournisseur: string;
  milesMin: string;
  milesMax: string;
  expirationFrom: string;
  expirationTo: string;
  hasExpired: '' | 'expired' | 'active';
}

const emptyCCFilters: CCFilters = {
  client: '', fournisseur: '',
  milesMin: '', milesMax: '',
  expirationFrom: '', expirationTo: '',
  hasExpired: '',
};

const fmtDate = (iso: string) => new Date(iso).toLocaleDateString('fr-FR');
const debutJour = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d; };

const selectFiltre = 'h-9 rounded-lg border border-slate-300 bg-white px-2.5 text-sm text-slate-700 focus:border-marine/50 focus:outline-none focus:ring-2 focus:ring-marine/15';

// ─── Pastille d'un filtre actif ───────────────────────────────────────────────
const FiltreActif: React.FC<{ label: string; onRemove: () => void }> = ({ label, onRemove }) => (
  <span className="inline-flex items-center gap-1 rounded-full bg-ciel-clair px-2.5 py-0.5 text-xs font-medium text-marine ring-1 ring-ciel/40">
    {label}
    <button type="button" onClick={onRemove} aria-label={`Retirer le filtre ${label}`} className="rounded-full text-marine/60 hover:text-marine">
      <FiX size={11} />
    </button>
  </span>
);

// ─── Champ de la zone « Plus de filtres » ────────────────────────────────────
const ChampFiltre: React.FC<{ label: string; children: React.ReactNode }> = ({ label, children }) => (
  <label className="flex flex-col gap-1">
    <span className="text-2xs font-medium uppercase tracking-wide text-slate-500">{label}</span>
    {children}
  </label>
);

// ─── Component ────────────────────────────────────────────────────────────────
const PageMilesCompagnie = () => {
  const dispatch = useAppDispatch();

  const { data: fournisseurs, loading: loadingFourn } = useSelector((s: RootState) => s.fournisseurs);
  const { data: beneficiaires, loading: loadingBenef } = useSelector((s: RootState) => s.clientBeneficiaires);
  const {
    items: compagnieClients = [],
    meta = { total: 0, page: 1, limit: 10, totalPages: 1 },
    loading: loadingCC,
  } = useSelector((s: RootState) => s.compagnieClients);

  const [showHistorique, setShowHistorique] = useState<CompagnieClient | null>(null);

  const [showCreate, setShowCreate]           = useState(false);
  const [form, setForm]                       = useState<FormState>(emptyForm);
  const [formError, setFormError]             = useState<string | null>(null);
  const [showAddMiles, setShowAddMiles]       = useState(false);
  const [showUpdateMiles, setShowUpdateMiles] = useState(false);
  const [selectedCC, setSelectedCC]           = useState<CompagnieClient | null>(null);
  const [milesForm, setMilesForm]             = useState({ miles: 0, dateExpiration: '' });
  const [updateMilesValue, setUpdateMilesValue] = useState(0);
  const [milesError, setMilesError]           = useState<string | null>(null);
  const [showSearch, setShowSearch]           = useState(false);
  const [plusDeFiltres, setPlusDeFiltres]     = useState(false);
  const [ccFilters, setCCFilters]             = useState<CCFilters>(emptyCCFilters);
  const [search, setSearch]                   = useState('');
  const debouncedSearch = useDebouncedValue(search, 400);
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);

  const setFilter = (key: keyof CCFilters, value: string) =>
    setCCFilters((prev) => ({ ...prev, [key]: value }));

  const clearAllFilters = () => { setCCFilters(emptyCCFilters); setSearch(''); };

  const activeCount = Object.values(ccFilters).filter(Boolean).length + (search ? 1 : 0);
  const avancesActifs = [ccFilters.milesMin, ccFilters.milesMax, ccFilters.expirationFrom, ccFilters.expirationTo].filter(Boolean).length;

  // Options de filtre construites à partir des listes complètes (bénéficiaires/fournisseurs),
  // pas de la page courante de compagnieClients — sinon elles seraient tronquées par la pagination.
  const clientOptions = useMemo(
    () => beneficiaires.map((b) => ({ id: b.id, label: b.libelle })),
    [beneficiaires]
  );

  const fournisseurOptions = useMemo(
    () => fournisseurs.map((f) => ({ id: f.id, label: f.libelle })),
    [fournisseurs]
  );

  // Filtres additionnels (client/fournisseur/miles/expiration) : le backend de
  // `/compagnie-clients` n'expose pour l'instant que `search` (identifiant/n° carte/
  // nom client/nom fournisseur), pas ces filtres dédiés. Ils restent donc appliqués
  // côté client, uniquement sur la page actuellement chargée.
  const filteredCC = useMemo(() => {
    const today = debutJour();
    return compagnieClients.filter((cc) => {
      const totalMiles = cc.milesCompagnie.reduce((s, m) => s + m.miles, 0);
      const expDate = cc.milesCompagnie[0]?.dateExpiration ? new Date(cc.milesCompagnie[0].dateExpiration) : null;

      if (ccFilters.client      && cc.clientBeneficiaire.id !== ccFilters.client) return false;
      if (ccFilters.fournisseur && cc.fournisseur.id !== ccFilters.fournisseur)   return false;
      if (ccFilters.milesMin    && totalMiles < Number(ccFilters.milesMin))        return false;
      if (ccFilters.milesMax    && totalMiles > Number(ccFilters.milesMax))        return false;
      if (ccFilters.expirationFrom && expDate && expDate < new Date(ccFilters.expirationFrom)) return false;
      if (ccFilters.expirationTo   && expDate && expDate > new Date(ccFilters.expirationTo))   return false;
      if (ccFilters.hasExpired === 'expired' && (!expDate || expDate >= today)) return false;
      if (ccFilters.hasExpired === 'active'  && expDate && expDate < today)     return false;   // sans date = jamais expiré
      return true;
    });
  }, [compagnieClients, ccFilters]);

  useEffect(() => {
    dispatch(fetchFournisseurs());
    dispatch(fetchClientBeneficiaires());
  }, [dispatch]);

  // Revenir à la page 1 quand la recherche change
  useEffect(() => {
    setPage(1);
  }, [debouncedSearch]);

  const loadList = () => {
    dispatch(fetchCompagnieClients({
      page,
      limit,
      search: debouncedSearch || undefined,
    }));
  };

  useEffect(() => {
    loadList();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dispatch, page, limit, debouncedSearch]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    const { name, value } = e.target;
    setForm((prev) => ({ ...prev, [name]: value }));
  };

  const handleSubmitCreate = async (e: React.FormEvent) => {
    e.preventDefault(); setFormError(null);
    if (!form.clientBeneficiaireId || !form.fournisseurId) {
      setFormError('Veuillez sélectionner un client bénéficiaire et un fournisseur.'); return;
    }
    const result = await dispatch(createCompagnieClient({
      identifiant: form.identifiant, motDePasse: form.motDePasse, numeroCarte: form.numeroCarte,
      clientBeneficiaireId: form.clientBeneficiaireId, fournisseurId: form.fournisseurId,
      miles: form.miles > 0 ? [{ miles: Number(form.miles), dateExpiration: new Date(form.dateExpiration).toISOString() }] : [],
    }));
    if (createCompagnieClient.fulfilled.match(result)) { setForm(emptyForm); setShowCreate(false); loadList(); }
    else setFormError(result.payload as string);
  };

  const handleOpenAddMiles = (cc: CompagnieClient) => {
    setSelectedCC(cc); setMilesForm({ miles: 0, dateExpiration: '' });
    setMilesError(null); setShowAddMiles(true);
  };

  const handleSubmitAddMiles = async (e: React.FormEvent) => {
    e.preventDefault(); if (!selectedCC) return;
    const result = await dispatch(addMilesCompagnie({
      miles: Number(milesForm.miles),
      dateExpiration: new Date(milesForm.dateExpiration).toISOString(),
      compagnieClientId: selectedCC.id,
    }));
    if (addMilesCompagnie.fulfilled.match(result)) { setShowAddMiles(false); setSelectedCC(null); loadList(); }
    else setMilesError(result.payload as string);
  };

  const handleOpenUpdateMiles = (cc: CompagnieClient) => {
    setSelectedCC(cc);
    setUpdateMilesValue(cc.milesCompagnie.reduce((s, m) => s + m.miles, 0));
    setMilesError(null); setShowUpdateMiles(true);
  };

  const handleSubmitUpdateMiles = async (e: React.FormEvent) => {
    e.preventDefault(); if (!selectedCC || selectedCC.milesCompagnie.length === 0) return;
    const milesId = selectedCC.milesCompagnie[0].id;
    const result = await dispatch(updateMilesCompagnie({ id: milesId, miles: updateMilesValue }));
    if (updateMilesCompagnie.fulfilled.match(result)) { setShowUpdateMiles(false); setSelectedCC(null); loadList(); }
    else setMilesError(result.payload as string);
  };

  // ── Colonnes du tableau ──
  const colonnes: ColonneAdmin<CompagnieClient>[] = [
    {
      cle: 'beneficiaire', titre: 'Bénéficiaire',
      rendu: (cc) => (
        <div className="flex items-center gap-2.5">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-linear-to-br from-marine to-marine-clair text-2xs font-semibold text-white">
            {cc.clientBeneficiaire.libelle.trim().split(/\s+/).slice(0, 2).map((m) => m[0]).join('').toUpperCase()}
          </span>
          <div className="min-w-0">
            <p className="truncate font-medium text-slate-900">{cc.clientBeneficiaire.libelle}</p>
            <p className="font-mono text-2xs text-slate-400">{cc.clientBeneficiaire.code}</p>
          </div>
        </div>
      ),
    },
    {
      cle: 'compagnie', titre: 'Compagnie',
      rendu: (cc) => (
        <div className="min-w-0">
          <p className="font-medium uppercase text-slate-800">{cc.fournisseur.libelle}</p>
          <p className="text-2xs text-slate-400">
            <span className="font-mono">{cc.fournisseur.code}</span>
            {cc.fournisseur.programmeFidelite && <span className="ml-1.5 font-medium text-marine">· {cc.fournisseur.programmeFidelite}</span>}
          </p>
        </div>
      ),
    },
    {
      cle: 'compte', titre: 'Compte fidélité',
      rendu: (cc) => (
        <div className="flex flex-col gap-1">
          <span className="font-medium text-slate-800">{cc.identifiant}</span>
          <span className="inline-flex w-fit items-center gap-1.5 font-mono text-2xs text-slate-500">
            <FiCreditCard size={11} className="text-ciel" /> {cc.numeroCarte}
          </span>
        </div>
      ),
    },
    {
      cle: 'mdp', titre: 'Mot de passe',
      rendu: (cc) => <MotDePasseMasque compagnieClientId={cc.id} />,
    },
    {
      cle: 'miles', titre: 'Miles', align: 'droite',
      rendu: (cc) => cc.milesCompagnie.length > 0 ? (
        <div className="group/miles inline-flex items-center justify-end gap-1">
          <button type="button" onClick={() => handleOpenUpdateMiles(cc)} title="Modifier le solde" aria-label="Modifier le solde"
            className="rounded-md p-1 text-slate-300 opacity-0 transition-opacity hover:bg-slate-100 hover:text-marine focus:opacity-100 group-hover/miles:opacity-100">
            <FiEdit2 size={12} />
          </button>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold tabular-nums text-emerald-700 ring-1 ring-emerald-100">
            <FiAward size={11} /> {cc.milesCompagnie[0].miles.toLocaleString('fr-FR')}
          </span>
        </div>
      ) : <span className="text-xs italic text-slate-400">Aucun</span>,
    },
    {
      cle: 'expiration', titre: 'Expiration',
      rendu: (cc) => {
        const m = cc.milesCompagnie[0];
        if (!m) return <span className="text-xs italic text-slate-400">—</span>;
        const expire = m.dateExpiration ? new Date(m.dateExpiration) < debutJour() : false;
        return (
          <div className="flex flex-col gap-0.5">
            {m.dateExpiration ? (
              <span className={`inline-flex w-fit items-center gap-1.5 text-xs ${expire ? 'font-medium text-red-600' : 'text-slate-700'}`}>
                <span className={`h-1.5 w-1.5 rounded-full ${expire ? 'bg-red-500' : 'bg-emerald-500'}`} aria-hidden="true" />
                {fmtDate(m.dateExpiration)}{expire && ' · expiré'}
              </span>
            ) : <span className="text-xs italic text-slate-400">Sans expiration</span>}
            {cc.milesCompagnie.length > 1 && (
              <button type="button" onClick={() => setShowHistorique(cc)}
                className="inline-flex w-fit items-center gap-1 text-2xs font-medium text-marine hover:underline">
                <FiClock size={10} /> Historique ({cc.milesCompagnie.length})
              </button>
            )}
          </div>
        );
      },
    },
    {
      cle: 'actions', titre: '', align: 'droite', className: 'w-px',
      rendu: (cc) => (
        <button type="button" onClick={() => handleOpenAddMiles(cc)}
          className="inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-medium text-slate-700 transition-colors hover:border-marine/40 hover:bg-ciel-clair/50 hover:text-marine">
          <FiPlus size={12} /> Miles
        </button>
      ),
    },
  ];

  // ── Filtres de la barre d'outils ──
  const filtres = (
    <>
      <div className="relative w-full sm:w-64">
        <FiSearch size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" aria-hidden="true" />
        <input type="search" value={search} onChange={(e) => setSearch(e.target.value)}
          placeholder="Identifiant, carte, client, compagnie…" aria-label="Rechercher"
          className={`${inputAdmin} pl-9 pr-8 [&::-webkit-search-cancel-button]:hidden`} />
        {search && (
          <button type="button" onClick={() => setSearch('')} aria-label="Effacer la recherche"
            className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-0.5 text-slate-400 hover:text-slate-700"><FiX size={13} /></button>
        )}
      </div>
      <select value={ccFilters.client} onChange={(e) => setFilter('client', e.target.value)} aria-label="Bénéficiaire" className={`${selectFiltre} max-w-48`}>
        <option value="">Tous les bénéficiaires</option>
        {clientOptions.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
      </select>
      <select value={ccFilters.fournisseur} onChange={(e) => setFilter('fournisseur', e.target.value)} aria-label="Compagnie" className={`${selectFiltre} max-w-44`}>
        <option value="">Toutes les compagnies</option>
        {fournisseurOptions.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
      </select>
      <select value={ccFilters.hasExpired} onChange={(e) => setFilter('hasExpired', e.target.value)} aria-label="Validité" className={selectFiltre}>
        <option value="">Toute validité</option>
        <option value="active">Actifs</option>
        <option value="expired">Expirés</option>
      </select>
      <button type="button" onClick={() => setPlusDeFiltres((v) => !v)} aria-expanded={plusDeFiltres}
        className={`inline-flex h-9 items-center gap-1.5 rounded-lg border px-3 text-sm font-medium transition-colors ${
          plusDeFiltres || avancesActifs > 0 ? 'border-marine/30 bg-ciel-clair/60 text-marine' : 'border-slate-300 bg-white text-slate-600 hover:bg-slate-50'
        }`}>
        <FiSliders size={13} /> Plus de filtres
        {avancesActifs > 0 && <span className="rounded-full bg-marine px-1.5 text-2xs font-semibold text-white">{avancesActifs}</span>}
      </button>
    </>
  );

  return (
    <PageAdmin
      surtitre="Dossiers communs"
      titre="Miles compagnie"
      description="Comptes fidélité des bénéficiaires par compagnie : identifiants, cartes et soldes de miles."
      icone={<FiAward size={16} />}
      accent="emeraude"
      retour="/"
      actions={(
        <>
          <BoutonAdmin variante="secondaire" icone={<FiSearch size={14} />} onClick={() => setShowSearch(true)}>
            Consulter les miles d'un client
          </BoutonAdmin>
          <BoutonAdmin icone={<FiPlus size={14} />} onClick={() => setShowCreate(true)}>
            Nouveau compte
          </BoutonAdmin>
        </>
      )}
    >
      <div className="flex flex-col gap-3">
        {plusDeFiltres && (
          <div className="grid grid-cols-2 gap-3 rounded-xl border border-slate-200 bg-white p-3 shadow-sm sm:grid-cols-4">
            <ChampFiltre label="Miles min">
              <input type="number" min={0} placeholder="ex. 1 000" value={ccFilters.milesMin}
                onChange={(e) => setFilter('milesMin', e.target.value)} className={inputAdmin} />
            </ChampFiltre>
            <ChampFiltre label="Miles max">
              <input type="number" min={0} placeholder="ex. 50 000" value={ccFilters.milesMax}
                onChange={(e) => setFilter('milesMax', e.target.value)} className={inputAdmin} />
            </ChampFiltre>
            <ChampFiltre label="Expiration du">
              <input type="date" value={ccFilters.expirationFrom}
                onChange={(e) => setFilter('expirationFrom', e.target.value)} className={inputAdmin} />
            </ChampFiltre>
            <ChampFiltre label="Expiration au">
              <input type="date" value={ccFilters.expirationTo}
                onChange={(e) => setFilter('expirationTo', e.target.value)} className={inputAdmin} />
            </ChampFiltre>
          </div>
        )}

        {activeCount > 0 && (
          <div className="flex flex-wrap items-center gap-1.5">
            {ccFilters.client && (
              <FiltreActif label={clientOptions.find((o) => o.id === ccFilters.client)?.label ?? ''} onRemove={() => setFilter('client', '')} />
            )}
            {ccFilters.fournisseur && (
              <FiltreActif label={fournisseurOptions.find((o) => o.id === ccFilters.fournisseur)?.label ?? ''} onRemove={() => setFilter('fournisseur', '')} />
            )}
            {ccFilters.hasExpired && (
              <FiltreActif label={ccFilters.hasExpired === 'expired' ? 'Expirés' : 'Actifs'} onRemove={() => setFilter('hasExpired', '')} />
            )}
            {ccFilters.milesMin && (
              <FiltreActif label={`Miles ≥ ${Number(ccFilters.milesMin).toLocaleString('fr-FR')}`} onRemove={() => setFilter('milesMin', '')} />
            )}
            {ccFilters.milesMax && (
              <FiltreActif label={`Miles ≤ ${Number(ccFilters.milesMax).toLocaleString('fr-FR')}`} onRemove={() => setFilter('milesMax', '')} />
            )}
            {ccFilters.expirationFrom && (
              <FiltreActif label={`Exp. après le ${fmtDate(ccFilters.expirationFrom)}`} onRemove={() => setFilter('expirationFrom', '')} />
            )}
            {ccFilters.expirationTo && (
              <FiltreActif label={`Exp. avant le ${fmtDate(ccFilters.expirationTo)}`} onRemove={() => setFilter('expirationTo', '')} />
            )}
            {search && <FiltreActif label={`« ${search} »`} onRemove={() => setSearch('')} />}
            <button type="button" onClick={clearAllFilters}
              className="ml-1 inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-red-600">
              <FiX size={11} /> Tout effacer
            </button>
            {filteredCC.length !== compagnieClients.length && (
              <span className="ml-auto text-2xs text-slate-400">
                {filteredCC.length} sur {compagnieClients.length} affichés sur cette page
              </span>
            )}
          </div>
        )}

        <TableauAdmin
          colonnes={colonnes}
          lignes={filteredCC}
          cleLigne={(cc) => cc.id}
          chargement={loadingCC || loadingBenef || loadingFourn}
          filtres={filtres}
          totalServeur={meta.total}
          libelleCompte="compte"
          vide={compagnieClients.length === 0 ? 'Aucun compte miles enregistré.' : 'Aucun résultat pour ces filtres.'}
        />

        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
          <Pagination
            meta={meta}
            onPageChange={setPage}
            onLimitChange={(l) => { setLimit(l); setPage(1); }}
            itemLabel="compte"
          />
        </div>
      </div>

      {/* MODALS */}
      {showCreate && (
        <ModalCreateCompagnie
          form={form} formError={formError} loading={loadingCC}
          fournisseurs={fournisseurs} beneficiaires={beneficiaires}
          onChange={handleChange} onSubmit={handleSubmitCreate}
          onClose={() => { setShowCreate(false); setForm(emptyForm); setFormError(null); }}
        />
      )}
      {showAddMiles && selectedCC && (
        <ModalAddMiles
          selectedCC={selectedCC} milesForm={milesForm}
          milesError={milesError} loading={loadingCC}
          onChange={(field, value) => setMilesForm((prev) => ({ ...prev, [field]: value }))}
          onSubmit={handleSubmitAddMiles}
          onClose={() => { setShowAddMiles(false); setSelectedCC(null); setMilesError(null); }}
        />
      )}
      {showUpdateMiles && selectedCC && (
        <ModalUpdateMiles
          selectedCC={selectedCC} miles={updateMilesValue}
          error={milesError} loading={loadingCC}
          onChange={setUpdateMilesValue}
          onSubmit={handleSubmitUpdateMiles}
          onClose={() => { setShowUpdateMiles(false); setSelectedCC(null); setMilesError(null); }}
        />
      )}
      {showSearch && (
        <ModalSearchBenef
          beneficiaires={beneficiaires}
          onClose={() => setShowSearch(false)}
        />
      )}

      <ModalAdmin
        ouvert={!!showHistorique}
        titre="Historique des miles"
        sousTitre={showHistorique ? `${showHistorique.clientBeneficiaire.libelle} — ${showHistorique.fournisseur.libelle}` : undefined}
        icone={<FiClock size={15} />}
        onFermer={() => setShowHistorique(null)}
        pied={<BoutonAdmin variante="secondaire" onClick={() => setShowHistorique(null)}>Fermer</BoutonAdmin>}
      >
        <ul className="flex flex-col divide-y divide-slate-100 rounded-lg border border-slate-200">
          {showHistorique?.milesCompagnie.map((m, index) => (
            <li key={m.id} className="flex items-center gap-3 px-3 py-2.5">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600 ring-1 ring-emerald-100">
                <FiAward size={14} />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold tabular-nums text-slate-900">{m.miles.toLocaleString('fr-FR')} miles</p>
                <p className="text-2xs text-slate-500">
                  {m.dateExpiration ? `Expire le ${fmtDate(m.dateExpiration)}` : 'Sans expiration'}
                </p>
              </div>
              {index === 0 && (
                <span className="rounded-full bg-ciel-clair px-2 py-0.5 text-2xs font-semibold text-marine ring-1 ring-ciel/40">Dernier</span>
              )}
            </li>
          ))}
        </ul>
      </ModalAdmin>
    </PageAdmin>
  );
};

export default PageMilesCompagnie;
