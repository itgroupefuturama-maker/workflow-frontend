// Profil des clients : le tableau qui remplace l'Excel (BACKEND_PROFIL_CLIENT_REPONSE.md, lot 2).
// Une ligne par client, une colonne par champ actif (paramétré au back office › Profil client).
// Recherche, filtres combinés (ET) et modification directe d'une cellule (PUT d'une seule valeur).
import { useEffect, useMemo, useRef, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { useNavigate } from 'react-router-dom';
import { FiAlertTriangle, FiArrowLeft, FiFilter, FiInbox, FiLoader, FiPlus, FiSearch, FiX } from 'react-icons/fi';
import type { AppDispatch, RootState } from '../../../../app/store';
import {
  enregistrerProfil, estEnAlerte, LIBELLE_CIBLE, lireTableau, messageErreurProfil, optionsActives,
  cleFiltre, type ChampProfil, type CibleProfil, type DocumentTableau, type FiltreTableau, type LigneTableau,
  type ProgrammeTableau, type TableauProfil,
} from '../../../../app/front_office/profilClient/profilClient';
import { LIBELLE_TYPE_DOC, TYPES_DOC_IDENTITE, type TypeDocIdentite } from '../../../../app/portail_client/clientBeneficiaireInfosSlice';
import { fetchClientFactures } from '../../../../app/back_office/clientFacturesSlice';
import { ouvrirClientPanelSur, ouvrirClientPanelSurBeneficiaire } from '../../../../app/front_office/clientPanelSlice';
import EditeurValeurProfil from '../../../../components/profilClient/EditeurValeurProfil';
import Pagination from '../../../../components/Pagination';
import { useDebouncedValue } from '../../../../hooks/useDebouncedValue';
import { toast } from '../../../../components/Toast/toast';

const CIBLES: CibleProfil[] = ['BENEFICIAIRE', 'FACTURE'];
const NON_RENSEIGNE = '__vide__';

const SPECIAL_CARTE = '__carte__';
const SPECIAL_DOC = '__doc__';

/** Libellé lisible d'un filtre (chip) */
function libelleFiltre(f: FiltreTableau, champs: ChampProfil[], programmes: ProgrammeTableau[]) {
  if ('carteFournisseurId' in f) {
    const p = programmes.find((x) => x.fournisseurId === f.carteFournisseurId);
    return `Carte ${p ? p.programme : 'fidélité'}`;
  }
  if ('documentType' in f) return `Document : ${LIBELLE_TYPE_DOC[f.documentType] ?? f.documentType}`;
  const champ = champs.find((c) => c.id === f.champProfilId);
  if (!champ) return '…';
  const v = f.valeur === null ? 'non renseigné'
    : champ.type === 'OUI_NON' ? (f.valeur === 'true' ? 'Oui' : 'Non')
      : champ.type === 'CHOIX' ? (champ.options ?? []).find((o) => o.id === f.valeur)?.libelle ?? f.valeur
        : `« ${f.valeur} »`;
  return `${champ.libelle} : ${v}`;
}

/* ── Ajout d'un filtre ───────────────────────────────────────────────────── */

function AjoutFiltre({ champs, programmes, avecIdentite, dejaFiltres, onAjouter }: {
  champs: ChampProfil[];
  programmes: ProgrammeTableau[];
  /** Bénéficiaires : filtres « a une carte chez… » et « a un document de type… » */
  avecIdentite: boolean;
  dejaFiltres: Set<string>;
  onAjouter: (f: FiltreTableau) => void;
}) {
  const [ouvert, setOuvert] = useState(false);
  const [champId, setChampId] = useState('');
  const [valeur, setValeur] = useState('');
  const ref = useRef<HTMLDivElement>(null);
  const disponibles = champs.filter((c) => !dejaFiltres.has(`champ:${c.id}`));
  const programmesDispo = programmes.filter((p) => !dejaFiltres.has(`carte:${p.fournisseurId}`));
  const docsDispo = TYPES_DOC_IDENTITE.filter((t) => !dejaFiltres.has(`doc:${t}`));
  const champ = champs.find((c) => c.id === champId);
  const rien = disponibles.length === 0 && (!avecIdentite || (programmesDispo.length === 0 && docsDispo.length === 0));

  useEffect(() => {
    if (!ouvert) return;
    const h = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOuvert(false); };
    document.addEventListener('mousedown', h);
    return () => document.removeEventListener('mousedown', h);
  }, [ouvert]);

  const valider = () => {
    if (!valeur) return;
    if (champId === SPECIAL_CARTE) onAjouter({ carteFournisseurId: valeur });
    else if (champId === SPECIAL_DOC) onAjouter({ documentType: valeur as TypeDocIdentite });
    else if (champ) onAjouter({ champProfilId: champ.id, valeur: valeur === NON_RENSEIGNE ? null : valeur });
    else return;
    setOuvert(false); setChampId(''); setValeur('');
  };
  const selectCls = 'h-8 w-full rounded-md border border-slate-200 px-2 text-xs outline-none focus:border-marine';

  return (
    <div className="relative" ref={ref}>
      <button type="button" onClick={() => setOuvert((o) => !o)} disabled={rien}
        className="inline-flex h-8 items-center gap-1.5 rounded-full border border-dashed border-slate-300 px-3 text-xs font-medium text-slate-600 hover:border-marine hover:text-marine disabled:opacity-40">
        <FiPlus size={12} /> Filtre
      </button>
      {ouvert && (
        <div className="absolute left-0 z-30 mt-1 flex w-64 flex-col gap-2 rounded-lg border border-slate-200 bg-white p-3 shadow-xl">
          <select value={champId} onChange={(e) => { setChampId(e.target.value); setValeur(''); }} className={selectCls} autoFocus>
            <option value="">Choisir un critère…</option>
            {avecIdentite && (
              <optgroup label="Identité et fidélité">
                {programmesDispo.length > 0 && <option value={SPECIAL_CARTE}>A une carte de fidélité…</option>}
                {docsDispo.length > 0 && <option value={SPECIAL_DOC}>A un document…</option>}
              </optgroup>
            )}
            {disponibles.length > 0 && (
              <optgroup label="Profil">
                {disponibles.map((c) => <option key={c.id} value={c.id}>{c.libelle}</option>)}
              </optgroup>
            )}
          </select>
          {champId === SPECIAL_CARTE ? (
            <select value={valeur} onChange={(e) => setValeur(e.target.value)} className={selectCls}>
              <option value="">Choisir un programme…</option>
              {programmesDispo.map((p) => <option key={p.fournisseurId} value={p.fournisseurId}>{p.programme} ({p.compagnie})</option>)}
            </select>
          ) : champId === SPECIAL_DOC ? (
            <select value={valeur} onChange={(e) => setValeur(e.target.value)} className={selectCls}>
              <option value="">Choisir un type…</option>
              {docsDispo.map((t) => <option key={t} value={t}>{LIBELLE_TYPE_DOC[t]}</option>)}
            </select>
          ) : champ && (
            champ.type === 'TEXTE' ? (
              <div className="flex flex-col gap-1">
                <input value={valeur === NON_RENSEIGNE ? '' : valeur} onChange={(e) => setValeur(e.target.value)}
                  onKeyDown={(e) => { if (e.key === 'Enter') valider(); }}
                  placeholder="Texte exact" className={selectCls} />
                <label className="flex items-center gap-1.5 text-2xs text-slate-500">
                  <input type="checkbox" checked={valeur === NON_RENSEIGNE} onChange={(e) => setValeur(e.target.checked ? NON_RENSEIGNE : '')} />
                  Non renseigné
                </label>
              </div>
            ) : (
              <select value={valeur} onChange={(e) => setValeur(e.target.value)} className={selectCls}>
                <option value="">Choisir une valeur…</option>
                {champ.type === 'OUI_NON'
                  ? <><option value="true">Oui</option><option value="false">Non</option></>
                  // Les options retirées restent filtrables, pour retrouver les anciennes valeurs
                  : [...optionsActives(champ), ...(champ.options ?? []).filter((o) => !o.actif)].map((o) => (
                    <option key={o.id} value={o.id}>{o.libelle}{o.actif ? '' : ' (retirée)'}</option>))}
                <option value={NON_RENSEIGNE}>Non renseigné</option>
              </select>
            )
          )}
          <button type="button" onClick={valider} disabled={!champId || !valeur}
            className="h-8 rounded-md bg-marine text-xs font-semibold text-white hover:bg-marine-fonce disabled:opacity-40">
            Appliquer
          </button>
        </div>
      )}
    </div>
  );
}

/* ── Colonnes fixes (lecture seule) ──────────────────────────────────────── */

const SIX_MOIS_MS = 182 * 24 * 3600 * 1000;
// Colonnes fixes en bleu ciel très clair : lecture seule, saisies ailleurs (fiche bénéficiaire, module Miles)
const thFixe = 'border-b border-slate-200 bg-ciel-clair px-3 py-2.5 text-left text-2xs font-semibold text-marine whitespace-nowrap';
const tdFixe = 'px-1.5 py-1 whitespace-nowrap bg-ciel-clair/30';

/** Passeport : rouge si expiré, orange s'il expire dans moins de 6 mois */
function CelluleDocument({ doc, maintenant, controleValidite }: { doc: DocumentTableau | null | undefined; maintenant: number; controleValidite?: boolean }) {
  if (!doc) return <span className="px-1.5 text-xs text-slate-300">—</span>;
  const fin = doc.dateValidite ? new Date(doc.dateValidite).getTime() : null;
  const expire = controleValidite && fin !== null && fin < maintenant;
  const bientot = controleValidite && fin !== null && !expire && fin - maintenant < SIX_MOIS_MS;
  const date = doc.dateValidite ? new Date(doc.dateValidite).toLocaleDateString('fr-FR') : null;
  return (
    <div className="px-1.5 leading-tight" title={date ? `Valide jusqu'au ${date}` : undefined}>
      <span className="block font-mono text-xs text-slate-800">{doc.reference}</span>
      {date && (
        <span className={`text-2xs ${expire ? 'font-semibold text-red-600' : bientot ? 'font-semibold text-amber-600' : 'text-slate-400'}`}>
          {expire ? `Expiré le ${date}` : `→ ${date}`}
        </span>
      )}
    </div>
  );
}

/* ── Cellule modifiable ──────────────────────────────────────────────────── */

function Cellule({ champ, ligne, cible, onMaj }: {
  champ: ChampProfil; ligne: LigneTableau; cible: CibleProfil; onMaj: (l: LigneTableau) => void;
}) {
  const valeur = ligne.valeurs[champ.id] ?? '';
  const libelle = ligne.libelles[champ.id];
  const [edition, setEdition] = useState(false);
  const [brouillon, setBrouillon] = useState(valeur);
  const [envoi, setEnvoi] = useState(false);

  const enregistrer = async (nv: string) => {
    const propre = nv.trim();
    if (propre === valeur) { setEdition(false); return; }
    setEnvoi(true);
    try {
      const res = await enregistrerProfil(cible, ligne.client.id, [{ champProfilId: champ.id, valeur: propre || null }]);
      // Le PUT renvoie tout le profil du client : on reconstruit la ligne
      const valeurs: Record<string, string> = {};
      const libelles: Record<string, string> = {};
      res.forEach((v) => { if (v.valeur != null) { valeurs[v.champ.id] = v.valeur; libelles[v.champ.id] = v.valeurLibelle ?? v.valeur; } });
      onMaj({ ...ligne, valeurs, libelles });
      setEdition(false);
    } catch (e) {
      toast.error(messageErreurProfil(e, 'Enregistrement impossible'));
    } finally {
      setEnvoi(false);
    }
  };

  if (edition) {
    return (
      <div className="flex items-center gap-1"
        onBlur={(e) => {
          if (e.currentTarget.contains(e.relatedTarget as Node)) return;   // focus resté dans la cellule
          if (champ.type === 'TEXTE') enregistrer(brouillon);
          else if (!envoi) setEdition(false);
        }}>
        <EditeurValeurProfil
          champ={champ}
          valeur={brouillon}
          compact
          autoFocus
          disabled={envoi}
          onChange={(nv) => { setBrouillon(nv); if (champ.type !== 'TEXTE') enregistrer(nv); }}
          onKeyDown={(e) => {
            if (e.key === 'Escape') { e.stopPropagation(); setEdition(false); setBrouillon(valeur); }
            if (e.key === 'Enter' && champ.type === 'TEXTE') enregistrer(brouillon);
          }}
        />
        {envoi && <FiLoader className="shrink-0 animate-spin text-slate-400" size={12} />}
      </div>
    );
  }

  const alerte = estEnAlerte(champ, valeur || null);
  return (
    <button type="button" onClick={() => { setBrouillon(valeur); setEdition(true); }}
      title={`Modifier « ${champ.libelle} »`}
      className={`block w-full min-w-16 truncate rounded px-1.5 py-1 text-left text-xs transition-colors hover:bg-ciel-clair hover:ring-1 hover:ring-ciel/40 ${
        alerte ? 'font-semibold text-amber-700' : libelle ? 'text-slate-800' : 'text-slate-300'}`}>
      {alerte && <FiAlertTriangle size={11} className="mr-1 inline -mt-0.5" />}
      {libelle ?? '—'}
    </button>
  );
}

/* ── Page ────────────────────────────────────────────────────────────────── */

/** `integre` : affichée comme onglet de PageClientsProfilsNotes (titre et retour fournis par la page à onglets) */
export default function PageProfilClients({ integre = false }: { integre?: boolean }) {
  const navigate = useNavigate();
  const dispatch = useDispatch<AppDispatch>();
  const clientsFactures = useSelector((s: RootState) => s.clientFactures.data);

  const [cible, setCible] = useState<CibleProfil>('BENEFICIAIRE');
  const [search, setSearch] = useState('');
  const recherche = useDebouncedValue(search.trim(), 400);
  const [clientFactureId, setClientFactureId] = useState('');
  const [filtres, setFiltres] = useState<FiltreTableau[]>([]);
  const [limit, setLimit] = useState(50);

  // La page revient à 1 dès qu'un critère change : elle est rangée sous la clé des critères
  const criteres = JSON.stringify([cible, recherche, clientFactureId, filtres, limit]);
  const [pageEtat, setPageEtat] = useState({ criteres, page: 1 });
  const page = pageEtat.criteres === criteres ? pageEtat.page : 1;
  const setPage = (p: number) => setPageEtat({ criteres, page: p });

  // Résultat rangé sous la clé de sa requête : « chargement » = la clé affichée n'est pas la clé demandée.
  // Le dernier tableau reste affiché (grisé) pendant un rechargement de la même cible.
  const requete = JSON.stringify({ cible, page, limit, recherche, clientFactureId, filtres });
  const [resultat, setResultat] = useState<{ cle: string; cible: CibleProfil; tableau: TableauProfil | null; erreur: string | null } | null>(null);

  useEffect(() => {
    let annule = false;
    const p = JSON.parse(requete) as { cible: CibleProfil; page: number; limit: number; recherche: string; clientFactureId: string; filtres: FiltreTableau[] };
    lireTableau(p.cible, { page: p.page, limit: p.limit, search: p.recherche, clientFactureId: p.clientFactureId, filtres: p.filtres })
      .then((t) => { if (!annule) setResultat({ cle: requete, cible: p.cible, tableau: t, erreur: null }); })
      .catch((e) => { if (!annule) setResultat({ cle: requete, cible: p.cible, tableau: null, erreur: messageErreurProfil(e, 'Tableau indisponible') }); });
    return () => { annule = true; };
  }, [requete]);

  useEffect(() => { if (clientsFactures.length === 0) dispatch(fetchClientFactures()); }, [dispatch, clientsFactures.length]);

  const memeCible = resultat?.cible === cible ? resultat : null;
  const tableau = memeCible?.tableau ?? null;
  const erreur = resultat?.cle === requete ? resultat.erreur : null;
  const chargement = resultat?.cle !== requete;
  const champs = tableau?.champs ?? [];
  // Référence pour la validité des passeports (fixée à l'ouverture de la page)
  const [maintenant] = useState(() => Date.now());
  // Colonnes fixes (bénéficiaires) : nationalités, passeport, OCI, une colonne par programme de fidélité
  const estBenef = cible === 'BENEFICIAIRE';
  const programmes = useMemo(() => (estBenef ? tableau?.programmes ?? [] : []), [estBenef, tableau]);
  const idsProgrammes = useMemo(() => new Set(programmes.map((p) => p.fournisseurId)), [programmes]);
  const avecAutresCartes = estBenef && (tableau?.lignes ?? []).some((l) => (l.cartes ?? []).some((c) => !idsProgrammes.has(c.fournisseurId)));
  const nbFixes = estBenef ? 3 + programmes.length + (avecAutresCartes ? 1 : 0) : 0;

  const changerCible = (c: CibleProfil) => {
    if (c === cible) return;
    setCible(c); setFiltres([]); setClientFactureId('');
  };

  const majLigne = (l: LigneTableau) =>
    setResultat((r) => r && r.tableau
      ? { ...r, tableau: { ...r.tableau, lignes: r.tableau.lignes.map((x) => (x.client.id === l.client.id ? l : x)) } }
      : r);

  const ouvrirFiche = (id: string) =>
    dispatch(cible === 'BENEFICIAIRE' ? ouvrirClientPanelSurBeneficiaire(id) : ouvrirClientPanelSur(id));

  const dejaFiltres = useMemo(() => new Set(filtres.map(cleFiltre)), [filtres]);
  const nbCriteres = filtres.length + (clientFactureId ? 1 : 0) + (search ? 1 : 0);
  const lignes = tableau?.lignes ?? [];

  return (
    <div className="flex h-full flex-col overflow-hidden bg-slate-50 text-sm text-slate-900">
      {/* ── En-tête ── */}
      <header className="shrink-0 border-b border-slate-200 bg-white px-6 py-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          {integre ? (
            <p className="text-xs text-slate-500">Cliquez sur une cellule de profil pour la modifier.</p>
          ) : <div className="flex items-center gap-4">
            <button type="button" onClick={() => navigate(-1)} title="Retour" className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-900">
              <FiArrowLeft size={18} />
            </button>
            <div>
              <h1 className="text-lg font-semibold tracking-tight">Profil des clients</h1>
              <p className="text-xs text-slate-500">Identité, cartes de fidélité, traits et habitudes de chaque client. Cliquez sur une cellule de profil pour la modifier.</p>
            </div>
          </div>}
          <div className="relative min-w-[260px] max-w-md flex-1">
            <FiSearch size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input value={search} onChange={(e) => setSearch(e.target.value)}
              placeholder={cible === 'BENEFICIAIRE' ? 'Nom, code, n° de passeport ou de carte…' : 'Code ou libellé du client…'}
              className="h-10 w-full rounded-lg border border-slate-200 bg-slate-50 pl-9 pr-9 text-sm outline-none focus:bg-white focus:ring-2 focus:ring-ciel/25" />
            {search && (
              <button type="button" onClick={() => setSearch('')} title="Effacer" className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"><FiX size={14} /></button>
            )}
          </div>
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg bg-slate-100 p-0.5">
            {CIBLES.map((c) => (
              <button key={c} type="button" onClick={() => changerCible(c)}
                className={`h-7 rounded-md px-3 text-xs font-medium transition-colors ${cible === c ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-800'}`}>
                {LIBELLE_CIBLE[c]}
              </button>
            ))}
          </div>
          <span className="mx-1 h-5 w-px bg-slate-200" aria-hidden="true" />
          <FiFilter size={13} className="text-slate-400" aria-hidden="true" />
          {cible === 'BENEFICIAIRE' && (
            <select value={clientFactureId} onChange={(e) => setClientFactureId(e.target.value)} aria-label="Client facturé"
              className={`h-8 max-w-56 rounded-full border px-3 text-xs outline-none ${clientFactureId ? 'border-marine bg-marine/5 font-medium text-marine' : 'border-slate-200 text-slate-600'}`}>
              <option value="">Tous les clients facturés</option>
              {clientsFactures.map((c) => <option key={c.id} value={c.id}>{c.code} — {c.libelle}</option>)}
            </select>
          )}
          {filtres.map((f) => (
            <span key={cleFiltre(f)} className="inline-flex h-8 items-center gap-1.5 rounded-full border border-marine bg-marine/5 pl-3 pr-1.5 text-xs font-medium text-marine">
              {libelleFiltre(f, champs, programmes)}
              <button type="button" onClick={() => setFiltres((l) => l.filter((x) => cleFiltre(x) !== cleFiltre(f)))}
                aria-label="Retirer le filtre" className="rounded-full p-0.5 hover:bg-marine/10"><FiX size={12} /></button>
            </span>
          ))}
          <AjoutFiltre champs={champs} programmes={programmes} avecIdentite={estBenef} dejaFiltres={dejaFiltres}
            onAjouter={(f) => setFiltres((l) => [...l, f])} />
          {nbCriteres > 0 && (
            <button type="button" onClick={() => { setFiltres([]); setClientFactureId(''); setSearch(''); }}
              className="h-8 rounded-full px-3 text-xs font-medium text-slate-500 hover:bg-slate-100 hover:text-slate-900">
              Réinitialiser
            </button>
          )}
          {chargement && tableau && <FiLoader className="animate-spin text-slate-400" size={13} />}
        </div>
      </header>

      {/* ── Tableau ── */}
      <main className="flex min-h-0 flex-1 flex-col p-6">
        <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-lg border border-slate-200 bg-white shadow-sm">
          <div className="min-h-0 flex-1 overflow-auto">
            <table className="w-full border-separate border-spacing-0 text-sm">
              <thead className="sticky top-0 z-20">
                <tr>
                  <th className="sticky left-0 z-10 border-b border-r border-slate-200 bg-slate-50 px-4 py-2.5 text-left text-2xs font-semibold text-slate-500">
                    Client
                  </th>
                  {estBenef && (
                    <>
                      <th className={thFixe}>Nationalité(s)</th>
                      <th className={thFixe}>Passeport</th>
                      <th className={thFixe}>OCI</th>
                      {programmes.map((p) => (
                        <th key={p.fournisseurId} className={thFixe} title={p.compagnie}>{p.programme}</th>
                      ))}
                      {avecAutresCartes && <th className={thFixe} title="Cartes d'une compagnie sans programme renseigné">Autres cartes</th>}
                    </>
                  )}
                  {champs.map((c, i) => (
                    <th key={c.id} className={`min-w-32 border-b border-slate-200 bg-slate-50 px-3 py-2.5 text-left text-2xs font-semibold text-slate-500 whitespace-nowrap ${i === 0 && nbFixes ? 'border-l' : ''}`}>
                      {c.libelle}
                      {c.alerte && <FiAlertTriangle size={10} className="ml-1 inline -mt-0.5 text-amber-500" aria-label="mis en évidence" />}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {!tableau || lignes.length === 0 || (champs.length === 0 && !estBenef && !chargement) ? (
                  <tr>
                    <td colSpan={champs.length + nbFixes + 1} className="py-16 text-center text-slate-400">
                      {!tableau && !erreur ? <FiLoader className="mx-auto mb-2 animate-spin" size={20} /> : <FiInbox size={26} className="mx-auto mb-3 opacity-40" />}
                      <p className="text-tableau">
                        {erreur ?? (!tableau ? 'Chargement…'
                          : champs.length === 0 && !estBenef ? 'Aucune colonne paramétrée. Un administrateur peut en créer dans le back office › Profil client.'
                            : nbCriteres > 0 ? 'Aucun client ne correspond à ces critères.' : 'Aucun client.')}
                      </p>
                    </td>
                  </tr>
                ) : lignes.map((l) => (
                  <tr key={l.client.id} className="group [&>td]:border-b [&>td]:border-slate-100">
                    <td className="sticky left-0 z-10 border-r border-slate-100 bg-white px-4 py-1.5 group-hover:bg-slate-50">
                      <button type="button" onClick={() => ouvrirFiche(l.client.id)} title="Ouvrir la fiche client" className="block max-w-56 text-left">
                        <span className="block truncate text-tableau font-semibold text-slate-900 hover:text-marine hover:underline">{l.client.libelle}</span>
                        <span className="font-mono text-2xs text-slate-400">{l.client.code}</span>
                      </button>
                    </td>
                    {estBenef && (
                      <>
                        <td className={tdFixe}>
                          {l.identite?.nationalitePrincipale || l.identite?.nationaliteSecondaire ? (
                            <span className="px-1.5 text-xs text-slate-800">
                              {[l.identite.nationalitePrincipale, l.identite.nationaliteSecondaire].filter(Boolean).join(' / ')}
                            </span>
                          ) : <span className="px-1.5 text-xs text-slate-300">—</span>}
                        </td>
                        <td className={tdFixe}><CelluleDocument doc={l.identite?.passeport} maintenant={maintenant} controleValidite /></td>
                        <td className={tdFixe}><CelluleDocument doc={l.identite?.oci} maintenant={maintenant} /></td>
                        {programmes.map((p) => {
                          const numeros = (l.cartes ?? []).filter((c) => c.fournisseurId === p.fournisseurId).map((c) => c.numeroCarte || '(sans n°)');
                          return (
                            <td key={p.fournisseurId} className={tdFixe}>
                              {numeros.length
                                ? <span className="px-1.5 font-mono text-xs text-slate-800">{numeros.join(', ')}</span>
                                : <span className="px-1.5 text-xs text-slate-300">—</span>}
                            </td>
                          );
                        })}
                        {avecAutresCartes && (
                          <td className={tdFixe}>
                            {(() => {
                              const autres = (l.cartes ?? []).filter((c) => !idsProgrammes.has(c.fournisseurId));
                              return autres.length
                                ? <span className="px-1.5 font-mono text-xs text-slate-800" title="Compagnie sans programme renseigné (back office › Fournisseurs)">
                                    {autres.map((c) => c.numeroCarte || '(sans n°)').join(', ')}
                                  </span>
                                : <span className="px-1.5 text-xs text-slate-300">—</span>;
                            })()}
                          </td>
                        )}
                      </>
                    )}
                    {champs.map((c, i) => (
                      <td key={c.id} className={`px-2 py-1 group-hover:bg-slate-50/60 ${i === 0 && nbFixes ? 'border-l border-slate-200' : ''}`}>
                        <Cellule champ={c} ligne={l} cible={cible} onMaj={majLigne} />
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {tableau && tableau.meta.total > 0 && (
            <Pagination meta={tableau.meta} onPageChange={setPage} onLimitChange={setLimit} limitOptions={[25, 50, 100]} itemLabel="client" />
          )}
        </div>
      </main>
    </div>
  );
}
