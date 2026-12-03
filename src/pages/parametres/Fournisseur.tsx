import { useEffect, useMemo, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { CHOIX_MODELE_EXPORT, fetchFournisseurs, updateFournisseur, type Fournisseur, type ModeleExportEtatVente } from '../../app/back_office/fournisseursSlice';
import { toast } from '../../components/Toast/toast';
import { fetchVisaConsultats, type VisaConsultat } from '../../app/front_office/parametre_visa/visaConsultatSlice';
import type { RootState, AppDispatch } from '../../app/store';
import { FiSearch, FiLoader, FiX, FiEdit2, FiCheck, FiTruck } from 'react-icons/fi';
import { BadgeStatut, MessageAdmin, PageAdmin, TableauAdmin, inputAdmin, type ColonneAdmin } from '../../components/admin';

const useAppDispatch = () => useDispatch<AppDispatch>();

/* ---------------------------------------------------------------------- */
/*  Présentation — consultation ; seul le programme de fidélité est modifiable ici  */
/* ---------------------------------------------------------------------- */

/** Programme de fidélité d'une compagnie (ex. « Skywards ») : modifiable en ligne (profil client lot 4). */
const CelluleProgramme = ({ fournisseur }: { fournisseur: Fournisseur }) => {
  const dispatch = useAppDispatch();
  const [edition, setEdition] = useState(false);
  const [valeur, setValeur] = useState('');
  const [envoi, setEnvoi] = useState(false);

  const ouvrir = () => { setValeur(fournisseur.programmeFidelite ?? ''); setEdition(true); };
  const enregistrer = async () => {
    const nouveau = valeur.trim();
    if (nouveau === (fournisseur.programmeFidelite ?? '')) { setEdition(false); return; }
    setEnvoi(true);
    const res = await dispatch(updateFournisseur({ id: fournisseur.id, programmeFidelite: nouveau || null }));
    setEnvoi(false);
    if (updateFournisseur.fulfilled.match(res)) {
      setEdition(false);
      toast.success(nouveau ? `Programme de ${fournisseur.libelle} : ${nouveau}` : `Programme de ${fournisseur.libelle} effacé`);
    } else {
      toast.error((res.payload as string) || 'Échec de la mise à jour');
    }
  };

  if (!edition) {
    return (
      <div className="group flex items-center gap-1.5">
        {fournisseur.programmeFidelite
          ? <span className="text-tableau font-medium text-slate-700">{fournisseur.programmeFidelite}</span>
          : <span className="text-slate-300">—</span>}
        <button type="button" onClick={ouvrir} title="Modifier le programme de fidélité"
          aria-label={`Modifier le programme de fidélité de ${fournisseur.libelle}`}
          className="rounded p-1 text-slate-400 opacity-0 transition-opacity hover:bg-slate-100 hover:text-slate-700 focus:opacity-100 group-hover:opacity-100">
          <FiEdit2 size={12} />
        </button>
      </div>
    );
  }
  return (
    <form className="flex items-center gap-1" onSubmit={(e) => { e.preventDefault(); enregistrer(); }}>
      <input autoFocus value={valeur} maxLength={100} disabled={envoi} placeholder="ex. Skywards"
        onChange={(e) => setValeur(e.target.value)}
        onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); setEdition(false); } }}
        className="h-7 w-36 rounded-md border border-slate-300 px-2 text-tableau outline-none focus:border-slate-500 focus:ring-2 focus:ring-slate-200" />
      <button type="submit" disabled={envoi} title="Enregistrer"
        className="rounded p-1 text-emerald-600 hover:bg-emerald-50 disabled:opacity-50">
        {envoi ? <FiLoader size={13} className="animate-spin" /> : <FiCheck size={13} />}
      </button>
      <button type="button" disabled={envoi} onClick={() => setEdition(false)} title="Annuler"
        className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700">
        <FiX size={13} />
      </button>
    </form>
  );
};

/** Modèle d'export « état de vente » de la compagnie : choisi ici, enregistré aussitôt (PUT partiel). */
const CelluleModeleExport = ({ fournisseur }: { fournisseur: Fournisseur }) => {
  const dispatch = useAppDispatch();
  const [envoi, setEnvoi] = useState(false);
  const valeur = fournisseur.modeleExportEtatVente ?? '';
  const changer = async (v: string) => {
    setEnvoi(true);
    const res = await dispatch(updateFournisseur({ id: fournisseur.id, modeleExportEtatVente: (v || null) as ModeleExportEtatVente | null }));
    setEnvoi(false);
    if (updateFournisseur.fulfilled.match(res)) {
      toast.success(`Export de ${fournisseur.libelle} : ${CHOIX_MODELE_EXPORT.find((c) => c.value === v)?.label ?? 'modèle générique'}`);
    } else {
      toast.error((res.payload as string) || 'Échec de la mise à jour');
    }
  };
  return (
    <div className="flex items-center gap-1.5">
      <select value={valeur === 'GENERIQUE' ? '' : valeur} disabled={envoi} onChange={(e) => changer(e.target.value)}
        aria-label={`Modèle d'export de ${fournisseur.libelle}`}
        className={`h-7 max-w-40 rounded-md border px-1.5 text-tableau outline-none focus:border-marine/50 focus:ring-2 focus:ring-marine/15 ${
          valeur && valeur !== 'GENERIQUE' ? 'border-marine/30 bg-ciel-clair/40 font-medium text-marine' : 'border-slate-200 bg-white text-slate-500'}`}>
        <option value="">Générique</option>
        {CHOIX_MODELE_EXPORT.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
      </select>
      {envoi && <FiLoader size={12} className="animate-spin text-slate-400" />}
    </div>
  );
};

type TabId = 'fournisseurs' | 'consulats';

const puce = (actif: boolean) =>
  `h-8 rounded-full border px-3 text-xs font-medium transition-colors ${
    actif ? 'border-marine bg-marine text-white' : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:text-slate-900'}`;
const fmtDate = (d?: string | null) => (d ? new Date(d).toLocaleDateString('fr-FR') : '—');

/* ---------------------------------------------------------------------- */

const FournisseurPage = () => {
  const dispatch = useAppDispatch();

  const { data: fournisseurs, loading, error: globalError } = useSelector((s: RootState) => s.fournisseurs);
  const visaConsultats = useSelector((s: RootState) => s.visaConsultat);

  const [activeTab, setActiveTab] = useState<TabId>('fournisseurs');
  const [search, setSearch] = useState('');
  const [module, setModule] = useState('');

  useEffect(() => {
    dispatch(fetchFournisseurs());
    dispatch(fetchVisaConsultats());
  }, [dispatch]);

  // Recherche et filtre remis à zéro au changement d'onglet — chaque liste a son propre filtre.
  const switchTab = (tab: TabId) => {
    setActiveTab(tab);
    setSearch('');
    setModule('');
  };

  // Modules présents dans les prestations des fournisseurs (filtre rapide)
  const modules = useMemo(() => {
    const set = new Set<string>();
    fournisseurs.forEach((f) => f.transactions?.forEach((t) => t.module?.nom && set.add(t.module.nom)));
    return [...set].sort((a, b) => a.localeCompare(b, 'fr'));
  }, [fournisseurs]);

  const filteredFournisseurs = useMemo(() => {
    const q = search.trim().toLowerCase();
    return fournisseurs.filter((f) =>
      (!q || f.libelle.toLowerCase().includes(q) || f.code.toLowerCase().includes(q))
      && (!module || f.transactions?.some((t) => t.module?.nom === module)));
  }, [fournisseurs, search, module]);

  const filteredConsultats = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return visaConsultats.data;
    return visaConsultats.data.filter(
      (c) => c.nom.toLowerCase().includes(q) || c.code.toLowerCase().includes(q)
    );
  }, [visaConsultats.data, search]);

  const tabs: { id: TabId; label: string; count: number }[] = [
    { id: 'fournisseurs', label: 'Fournisseurs', count: fournisseurs.length },
    { id: 'consulats', label: 'Consulats visa', count: visaConsultats.data.length },
  ];
  const filtresActifs = !!(search || module);
  const reinitialiser = () => { setSearch(''); setModule(''); };

  const colonnesFournisseurs: ColonneAdmin<Fournisseur>[] = [
    {
      cle: 'fournisseur', titre: 'Fournisseur', className: 'whitespace-nowrap',
      rendu: (fourn) => (
        <div className="leading-tight">
          <p className="font-medium text-slate-900">{fourn.libelle}</p>
          <p className="font-mono text-2xs text-slate-400">{fourn.code}</p>
        </div>
      ),
    },
    {
      cle: 'prestations', titre: 'Prestations',
      rendu: (fourn) => fourn.transactions && fourn.transactions.length > 0 ? (
        <div className="flex flex-wrap gap-1">
          {fourn.transactions.map((t) => (
            <span key={t.id} className="rounded-full bg-slate-100 px-2 py-0.5 text-2xs font-medium text-slate-600 ring-1 ring-slate-200">
              {t.module?.nom || 'Module inconnu'}
            </span>
          ))}
        </div>
      ) : <span className="text-slate-300">—</span>,
    },
    {
      cle: 'programme', titre: 'Programme de fidélité', className: 'whitespace-nowrap',
      // Édition en ligne : on isole les clics pour qu'ils ne déclenchent rien d'autre sur la ligne.
      rendu: (fourn) => <div onClick={(e) => e.stopPropagation()}><CelluleProgramme fournisseur={fourn} /></div>,
    },
    {
      cle: 'modeleExport', titre: "Modèle d'export", className: 'whitespace-nowrap',
      rendu: (fourn) => <div onClick={(e) => e.stopPropagation()}><CelluleModeleExport fournisseur={fourn} /></div>,
    },
    {
      cle: 'date', titre: "Date d'application", className: 'whitespace-nowrap',
      rendu: (fourn) => <span className="text-xs text-slate-500">{fmtDate(fourn.dateApplication)}</span>,
    },
    { cle: 'statut', titre: 'Statut', className: 'w-28', rendu: (fourn) => <BadgeStatut statut={fourn.status} /> },
  ];

  const colonnesConsulats: ColonneAdmin<VisaConsultat>[] = [
    {
      cle: 'consulat', titre: 'Consulat', className: 'whitespace-nowrap',
      rendu: (item) => (
        <div className="leading-tight">
          <p className="font-medium capitalize text-slate-900">{item.nom}</p>
          <p className="font-mono text-2xs text-slate-400">{item.code}</p>
        </div>
      ),
    },
    {
      cle: 'creeLe', titre: 'Créé le', className: 'whitespace-nowrap',
      rendu: (item) => <span className="text-xs text-slate-500">{fmtDate(item.createdAt)}</span>,
    },
  ];

  const etatVide = (label: string, avecReset: boolean) => (
    <span className="flex flex-col items-center gap-3">
      {label}
      {avecReset && (
        <button type="button" onClick={reinitialiser}
          className="rounded-md border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50">
          Réinitialiser les filtres
        </button>
      )}
    </span>
  );

  const filtres = (
    <>
      {/* Recherche (filtrage local partagé par les deux onglets, remis à zéro au changement d'onglet) */}
      <div className="relative w-full sm:w-72">
        <FiSearch size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" aria-hidden="true" />
        <input type="text" value={search} onChange={(e) => setSearch(e.target.value)}
          placeholder={activeTab === 'fournisseurs' ? 'Rechercher un fournisseur (nom ou code)…' : 'Rechercher un consulat (nom ou code)…'}
          aria-label="Rechercher"
          className={`${inputAdmin} pl-9 pr-8`} />
        {search && (
          <button type="button" onClick={() => setSearch('')} aria-label="Effacer la recherche"
            className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-0.5 text-slate-400 hover:text-slate-700">
            <FiX size={13} />
          </button>
        )}
      </div>

      {/* Onglets */}
      <div role="tablist" className="inline-flex rounded-lg bg-slate-100 p-0.5">
        {tabs.map((tab) => {
          const actif = activeTab === tab.id;
          return (
            <button key={tab.id} type="button" role="tab" aria-selected={actif} onClick={() => switchTab(tab.id)}
              className={`flex h-8 items-center gap-1.5 rounded-md px-3 text-xs font-medium transition-colors ${
                actif ? 'bg-white text-marine shadow-sm' : 'text-slate-500 hover:text-slate-800'}`}>
              {tab.label}
              <span className="text-slate-400">{tab.count}</span>
            </button>
          );
        })}
      </div>

      {/* Filtre par module (fournisseurs) */}
      {activeTab === 'fournisseurs' && modules.length > 0 && (
        <>
          <span className="mx-1 h-5 w-px bg-slate-200" aria-hidden="true" />
          <button type="button" onClick={() => setModule('')} className={puce(module === '')}>Tous modules</button>
          {modules.map((m) => (
            <button key={m} type="button" onClick={() => setModule(module === m ? '' : m)} className={puce(module === m)}>{m}</button>
          ))}
        </>
      )}

      {filtresActifs && (
        <button type="button" onClick={reinitialiser}
          className="h-8 rounded-full px-3 text-xs font-medium text-slate-500 hover:bg-slate-100 hover:text-slate-900">
          Réinitialiser
        </button>
      )}
    </>
  );

  return (
    <PageAdmin
      surtitre="Commercial & Facturation"
      titre="Fournisseurs"
      description="Répertoire des prestataires et des consulats visa. Le programme de fidélité des compagnies est modifiable ici."
      icone={<FiTruck size={16} />}
      accent="emeraude"
    >
      <MessageAdmin texte={activeTab === 'fournisseurs' ? globalError : visaConsultats.error} erreur />

      {activeTab === 'fournisseurs' ? (
        <TableauAdmin
          colonnes={colonnesFournisseurs}
          lignes={filteredFournisseurs}
          cleLigne={(f) => f.id}
          chargement={loading && fournisseurs.length === 0}
          filtres={filtres}
          libelleCompte="fournisseur"
          vide={etatVide(filtresActifs ? 'Aucun fournisseur ne correspond à ces filtres.' : 'Aucun fournisseur enregistré.', filtresActifs)}
        />
      ) : (
        <TableauAdmin
          colonnes={colonnesConsulats}
          lignes={filteredConsultats}
          cleLigne={(c) => c.id}
          chargement={visaConsultats.loading && visaConsultats.data.length === 0}
          filtres={filtres}
          libelleCompte="consulat"
          vide={etatVide(search ? 'Aucun consulat ne correspond à cette recherche.' : 'Aucun consulat enregistré.', !!search)}
        />
      )}
    </PageAdmin>
  );
};

export default FournisseurPage;
