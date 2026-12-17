// Dupliquer plusieurs lignes en une fois : choix des lignes, changements communs (décaler les dates, passagers,
// classe), puis retouche ligne par ligne dans un seul tableau. Chaque ligne est copiée avec la route de duplication
// existante (POST /prospections/lignes/:id/dupliquer), une après l'autre ; seuls les champs modifiés sont envoyés.
// - Aller-retour : l'aller et son retour sont copiés ensemble (dates et n° de vol du retour modifiables).
// - Package : non proposé ici (il se duplique en entier depuis sa propre ligne).
// - Compagnie modifiable (pour toutes ou ligne par ligne) : la commission proposée est recalculée par le serveur.
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { ChevronDown, ChevronRight, CopyPlus, Repeat, Search } from 'lucide-react';
import type { AppDispatch, RootState } from '../../../../../app/store';
import { ModalAdmin } from '../../../../../components/admin';
import { toast } from '../../../../../components/Toast/toast';
import { dupliquerLigne, type DuplicationPayload, type ErreurPackage, type ProspectionLigne } from '../../../../../app/front_office/prospectionsLignesSlice';
import { chercherDossiersCibles, type DossierCible } from '../../../../../app/front_office/prospectionLigneApi';
import { OPTIONS_CLASSE_VOL } from '../../../../../app/front_office/classeVol';
import { fetchFournisseurs } from '../../../../../app/back_office/fournisseursSlice';
import { versSaisieLocale } from './retour';
import { controlerDatesVol } from './datesVol';

const focusCls = 'focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20';
const inputCls = `h-9 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400 disabled:bg-slate-50 ${focusCls}`;
const celluleCls = `h-8 rounded-md border border-slate-300 bg-white px-2 text-xs text-slate-900 disabled:bg-slate-50 ${focusCls}`;
const labelCls = 'mb-1 block text-2xs font-medium uppercase tracking-wide text-slate-500';
const titreCls = 'mb-2 text-xs font-semibold uppercase tracking-wider text-slate-800';

interface Saisie {
  fournisseurId: string;
  numeroVol: string; dateHeureDepart: string; dateHeureArrive: string;
  nombre: string; classe: string; typePassager: string;
  puBilletCompagnieDevise: string; puServiceCompagnieDevise: string;
  // Retour (aller-retour seulement)
  retourNumeroVol: string; retourDepart: string; retourArrivee: string;
}

const s = (v: unknown) => (v === null || v === undefined ? '' : String(v));
const nombre = (v: string) => Number(v.replace(/[\s  ]/g, '').replace(',', '.')) || 0;
/** Date locale « AAAA-MM-JJTHH:mm » décalée de n jours (vide reste vide) */
const decaler = (v: string, jours: number) => {
  if (!v || !jours) return v;
  const d = new Date(v);
  if (Number.isNaN(d.getTime())) return v;
  d.setDate(d.getDate() + jours);
  return versSaisieLocale(d.toISOString());
};

const saisieDe = (l: ProspectionLigne, r: ProspectionLigne | null): Saisie => ({
  fournisseurId: s(l.fournisseurId ?? l.fournisseur?.id),
  numeroVol: s(l.numeroVol),
  dateHeureDepart: versSaisieLocale(l.dateHeureDepart), dateHeureArrive: versSaisieLocale(l.dateHeureArrive),
  nombre: s(l.nombre || 1), classe: s(l.classe) || 'ECONOMIE', typePassager: s(l.typePassager) || 'ADULTE',
  puBilletCompagnieDevise: s(l.puBilletCompagnieDevise), puServiceCompagnieDevise: s(l.puServiceCompagnieDevise),
  retourNumeroVol: s(r?.numeroVol), retourDepart: versSaisieLocale(r?.dateHeureDepart), retourArrivee: versSaisieLocale(r?.dateHeureArrive),
});

/** Champs modifiés → corps de la duplication (les absents sont repris par le serveur) */
function corps(avant: Saisie, apres: Saisie, avecRetour: boolean): DuplicationPayload {
  const body: DuplicationPayload = {};
  const iso = (v: string) => (v ? new Date(v).toISOString() : null);
  if (apres.fournisseurId && apres.fournisseurId !== avant.fournisseurId) body.fournisseurId = apres.fournisseurId;
  if (apres.numeroVol !== avant.numeroVol) body.numeroVol = apres.numeroVol.trim();
  if (apres.dateHeureDepart !== avant.dateHeureDepart) body.dateHeureDepart = iso(apres.dateHeureDepart) ?? undefined;
  if (apres.dateHeureArrive !== avant.dateHeureArrive) body.dateHeureArrive = iso(apres.dateHeureArrive);
  if (apres.nombre !== avant.nombre) body.nombre = Math.max(1, Math.floor(nombre(apres.nombre)));
  if (apres.classe !== avant.classe) body.classe = apres.classe;
  if (apres.typePassager !== avant.typePassager) body.typePassager = apres.typePassager;
  if (apres.puBilletCompagnieDevise !== avant.puBilletCompagnieDevise) body.puBilletCompagnieDevise = nombre(apres.puBilletCompagnieDevise);
  if (apres.puServiceCompagnieDevise !== avant.puServiceCompagnieDevise) body.puServiceCompagnieDevise = nombre(apres.puServiceCompagnieDevise);
  if (avecRetour) {
    const r: Record<string, string> = {};
    if (apres.retourNumeroVol !== avant.retourNumeroVol) r.numeroVol = apres.retourNumeroVol.trim();
    if (apres.retourDepart !== avant.retourDepart && apres.retourDepart) r.dateHeureDepart = new Date(apres.retourDepart).toISOString();
    if (apres.retourArrivee !== avant.retourArrivee && apres.retourArrivee) r.dateHeureArrive = new Date(apres.retourArrivee).toISOString();
    if (Object.keys(r).length) body.retour = r;
  }
  return body;
}

export default function DupliquerPlusieursModal({ ouvert, lignes, onFermer }: {
  ouvert: boolean;
  /** Lignes affichées du dossier */
  lignes: ProspectionLigne[];
  onFermer: () => void;
}) {
  const dispatch = useDispatch<AppDispatch>();
  const dossierActifId = useSelector((st: RootState) => st.dossierCommun.currentClientFactureId?.id);
  const { data: fournisseurs, loading: chargementFournisseurs } = useSelector((st: RootState) => st.fournisseurs);
  useEffect(() => {
    if (ouvert && fournisseurs.length === 0 && !chargementFournisseurs) dispatch(fetchFournisseurs());
  }, [ouvert, fournisseurs.length, chargementFournisseurs, dispatch]);

  // Lignes proposées : allers et lignes simples (un retour suit son aller), hors packages et lignes supprimées
  const candidates = useMemo(() => lignes.filter((l) =>
    !l.ligneAllerId && l.typeTrajet !== 'RETOUR' && !l.packageGroupeId && l.status !== 'SUPPRIMER'), [lignes]);
  const retourDe = (l: ProspectionLigne) => (l.ligneRetour ? lignes.find((x) => x.id === l.ligneRetour?.id) ?? null : null);

  const [choisies, setChoisies] = useState<string[]>([]);
  const [saisies, setSaisies] = useState<Record<string, Saisie>>({});
  const [initiales, setInitiales] = useState<Record<string, Saisie>>({});
  const [erreurs, setErreurs] = useState<Record<string, string>>({});
  // Changements communs (repliés par défaut)
  const [communsOuverts, setCommunsOuverts] = useState(false);
  const [jours, setJours] = useState('');
  const [compagnieCommune, setCompagnieCommune] = useState('');
  const [paxCommun, setPaxCommun] = useState('');
  const [classeCommune, setClasseCommune] = useState('');
  const [typeCommun, setTypeCommun] = useState('');
  // Destination
  const [versAutre, setVersAutre] = useState(false);
  const [recherche, setRecherche] = useState('');
  const [resultats, setResultats] = useState<DossierCible[]>([]);
  const [recherchant, setRecherchant] = useState(false);
  const [cible, setCible] = useState<DossierCible | null>(null);
  const [enCours, setEnCours] = useState(false);
  const minuteur = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Ouverture : rien de choisi, saisies reprises des lignes
  useEffect(() => {
    if (!ouvert) return;
    const init: Record<string, Saisie> = {};
    candidates.forEach((l) => { init[l.id] = saisieDe(l, retourDe(l)); });
    setInitiales(init);
    setSaisies(init);
    setChoisies([]);
    setErreurs({});
    setCommunsOuverts(false);
    setJours(''); setCompagnieCommune(''); setPaxCommun(''); setClasseCommune(''); setTypeCommun('');
    setVersAutre(false); setRecherche(''); setResultats([]); setCible(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ouvert]);

  useEffect(() => {
    if (!ouvert || !versAutre) return;
    if (minuteur.current) clearTimeout(minuteur.current);
    minuteur.current = setTimeout(async () => {
      setRecherchant(true);
      try {
        setResultats((await chercherDossiersCibles(recherche.trim())).filter((d) => d.dossierCommunId !== dossierActifId));
      } catch {
        setResultats([]);
      } finally {
        setRecherchant(false);
      }
    }, 350);
    return () => { if (minuteur.current) clearTimeout(minuteur.current); };
  }, [recherche, versAutre, dossierActifId, ouvert]);

  if (!ouvert) return null;

  const basculer = (id: string) => setChoisies((c) => (c.includes(id) ? c.filter((x) => x !== id) : [...c, id]));
  const toutes = choisies.length === candidates.length && candidates.length > 0;
  const majSaisie = (id: string, maj: Partial<Saisie>) => setSaisies((p) => ({ ...p, [id]: { ...p[id], ...maj } }));

  /** Applique les changements communs aux lignes choisies */
  const appliquerCommuns = () => {
    if (!choisies.length) { toast.error('Choisissez d’abord les lignes'); return; }
    const j = Math.trunc(Number(jours.trim() || 0));
    if (jours.trim() && !Number.isFinite(j)) { toast.error('Décalage : nombre de jours (ex. 7 ou -3)'); return; }
    setSaisies((p) => {
      const suivant = { ...p };
      choisies.forEach((id) => {
        const v = suivant[id];
        suivant[id] = {
          ...v,
          ...(j ? {
            dateHeureDepart: decaler(v.dateHeureDepart, j), dateHeureArrive: decaler(v.dateHeureArrive, j),
            retourDepart: decaler(v.retourDepart, j), retourArrivee: decaler(v.retourArrivee, j),
          } : {}),
          ...(compagnieCommune ? { fournisseurId: compagnieCommune } : {}),
          ...(paxCommun.trim() ? { nombre: paxCommun.trim() } : {}),
          ...(classeCommune ? { classe: classeCommune } : {}),
          ...(typeCommun ? { typePassager: typeCommun } : {}),
        };
      });
      return suivant;
    });
    toast.success(`Changements appliqués à ${choisies.length} ligne${choisies.length > 1 ? 's' : ''}`);
  };

  const valider = async (e: FormEvent) => {
    e.preventDefault();
    if (enCours) return;
    if (!choisies.length) { toast.error('Choisissez au moins une ligne'); return; }
    if (versAutre && !cible) { toast.error('Choisissez le dossier de destination'); return; }

    // Contrôle des dates avant tout envoi
    const fautes: Record<string, string> = {};
    choisies.forEach((id) => {
      const v = saisies[id];
      const aller = controlerDatesVol(v.dateHeureDepart, v.dateHeureArrive);
      if (aller.niveau === 'erreur') fautes[id] = aller.message;
      const l = candidates.find((x) => x.id === id);
      if (!fautes[id] && l && retourDe(l)) {
        const r = controlerDatesVol(v.retourDepart, v.retourArrivee);
        if (r.niveau === 'erreur') fautes[id] = `Retour : ${r.message}`;
        else if (v.retourDepart && v.dateHeureArrive && v.retourDepart < v.dateHeureArrive) fautes[id] = "Retour : départ avant l'arrivée de l'aller";
      }
    });
    if (Object.keys(fautes).length) {
      setErreurs(fautes);
      toast.error(`${Object.keys(fautes).length} ligne(s) à corriger (dates)`);
      return;
    }

    setEnCours(true);
    setErreurs({});
    const echecs: Record<string, string> = {};
    let reussies = 0;
    // Une après l'autre : les n° des copies restent dans l'ordre des lignes
    for (const l of candidates.filter((x) => choisies.includes(x.id))) {
      const body = corps(initiales[l.id], saisies[l.id], !!retourDe(l));
      if (versAutre && cible) body.dossierCommunIdCible = cible.dossierCommunId;
      try {
        await dispatch(dupliquerLigne({ id: l.id, body })).unwrap();
        reussies += 1;
      } catch (err) {
        echecs[l.id] = (err as ErreurPackage)?.message || 'Erreur lors de la duplication';
      }
    }
    setEnCours(false);

    const dest = versAutre && cible ? ` dans le dossier ${cible.numero}` : '';
    if (!Object.keys(echecs).length) {
      toast.success(`${reussies} ligne${reussies > 1 ? 's' : ''} dupliquée${reussies > 1 ? 's' : ''}${dest}`, 'Duplication');
      onFermer();
      return;
    }
    // Les lignes copiées sont retirées de la sélection ; celles en échec restent, avec leur message
    setChoisies(Object.keys(echecs));
    setErreurs(echecs);
    if (reussies) toast.warning(`${reussies} copiée(s)${dest}, ${Object.keys(echecs).length} en échec : voir les lignes en rouge`);
    else toast.error('Aucune ligne n’a pu être dupliquée : voir les lignes en rouge', 'Duplication');
  };

  const th = 'px-2 py-2 text-left text-2xs font-semibold uppercase tracking-wide text-slate-500 whitespace-nowrap';

  return (
    <ModalAdmin ouvert onFermer={onFermer} onSubmit={valider} enCours={enCours}
      libelleValider={choisies.length ? `Dupliquer ${choisies.length} ligne${choisies.length > 1 ? 's' : ''}` : 'Dupliquer'}
      titre="Dupliquer plusieurs lignes"
      sousTitre="Choisissez les lignes, appliquez les changements communs, puis retouchez ligne par ligne si besoin"
      icone={<CopyPlus size={16} aria-hidden="true" />} largeur="max-w-7xl">
      <div className="@container space-y-5">

        {/* Destination */}
        <section>
          <h3 className={titreCls}>Destination</h3>
          <div className="flex flex-wrap gap-2">
            {[{ v: false, l: 'Ce dossier' }, { v: true, l: 'Un autre dossier' }].map((o) => (
              <button key={o.l} type="button" onClick={() => { setVersAutre(o.v); setCible(null); }} disabled={enCours}
                className={`rounded-lg border px-3 py-1.5 text-sm font-medium transition-colors ${versAutre === o.v ? 'border-indigo-500 bg-indigo-50 text-indigo-800' : 'border-slate-300 bg-white text-slate-600 hover:bg-slate-50'}`}>
                {o.l}
              </button>
            ))}
          </div>
          {versAutre && (
            <div className="mt-3 space-y-2">
              <div className="relative max-w-xl">
                <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" aria-hidden="true" />
                <input type="search" value={recherche} onChange={(e) => setRecherche(e.target.value)} autoFocus
                  placeholder="N° de dossier, description ou client facturé" className={`${inputCls} pl-9`} />
              </div>
              <div className="max-h-40 max-w-xl overflow-y-auto rounded-lg border border-slate-200">
                {recherchant && resultats.length === 0 ? (
                  <p className="px-3 py-3 text-xs text-slate-400">Recherche…</p>
                ) : resultats.length === 0 ? (
                  <p className="px-3 py-3 text-xs text-slate-400">Aucun dossier (vous devez en être responsable ticketing).</p>
                ) : resultats.map((d) => (
                  <label key={d.dossierCommunId} className={`flex cursor-pointer items-center gap-3 border-b border-slate-100 px-3 py-2 text-sm last:border-0 ${cible?.dossierCommunId === d.dossierCommunId ? 'bg-indigo-50' : 'hover:bg-slate-50'}`}>
                    <input type="radio" name="dossier-cible-multi" checked={cible?.dossierCommunId === d.dossierCommunId} onChange={() => setCible(d)} className="h-4 w-4 text-indigo-600" />
                    <span className="font-semibold text-slate-900">Dossier {d.numero}</span>
                    <span className="font-mono text-xs text-slate-500">{d.numeroDos}</span>
                    <span className="min-w-0 flex-1 truncate text-slate-600">{d.clientFacture?.libelle ?? '—'}{d.description ? ` · ${d.description}` : ''}</span>
                  </label>
                ))}
              </div>
            </div>
          )}
        </section>

        {/* Changements communs */}
        <section className={`rounded-lg border ${communsOuverts ? 'border-indigo-100 bg-indigo-50/40 p-4' : 'border-slate-200 bg-white px-4 py-2.5'}`}>
          <button type="button" onClick={() => setCommunsOuverts((o) => !o)} aria-expanded={communsOuverts}
            className="flex w-full items-center gap-2 text-left">
            {communsOuverts ? <ChevronDown size={15} className="text-slate-500" aria-hidden="true" /> : <ChevronRight size={15} className="text-slate-500" aria-hidden="true" />}
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-800">Changements communs</span>
            <span className="text-xs text-slate-500">· compagnie, dates, passagers, classe pour toutes les lignes cochées</span>
            {!communsOuverts && <span className="ml-auto text-xs font-semibold text-indigo-600">Afficher</span>}
          </button>
          {communsOuverts && (<>
          <div className="mt-3 grid grid-cols-2 items-end gap-x-4 gap-y-3 @3xl:grid-cols-3 @5xl:grid-cols-6">
            <div>
              <label className={labelCls}>Compagnie</label>
              <select value={compagnieCommune} onChange={(e) => setCompagnieCommune(e.target.value)} className={inputCls} disabled={enCours}>
                <option value="">Inchangée</option>
                {fournisseurs.map((f) => <option key={f.id} value={f.id}>{f.code} — {f.libelle}</option>)}
              </select>
            </div>
            <div>
              <label className={labelCls}>Décaler les dates (jours)</label>
              <input type="text" inputMode="numeric" value={jours} onChange={(e) => setJours(e.target.value.replace(/[^\d-]/g, ''))}
                placeholder="ex. 7 ou -3" className={inputCls} disabled={enCours} />
            </div>
            <div>
              <label className={labelCls}>Nb passagers</label>
              <input type="text" inputMode="numeric" value={paxCommun} onChange={(e) => setPaxCommun(e.target.value.replace(/\D/g, ''))}
                placeholder="inchangé" className={inputCls} disabled={enCours} />
            </div>
            <div>
              <label className={labelCls}>Classe</label>
              <select value={classeCommune} onChange={(e) => setClasseCommune(e.target.value)} className={inputCls} disabled={enCours}>
                <option value="">Inchangée</option>
                {OPTIONS_CLASSE_VOL.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
              </select>
            </div>
            <div>
              <label className={labelCls}>Type passager</label>
              <select value={typeCommun} onChange={(e) => setTypeCommun(e.target.value)} className={inputCls} disabled={enCours}>
                <option value="">Inchangé</option>
                <option value="ADULTE">Adulte</option><option value="ENFANT">Enfant</option><option value="BEBE">Bébé</option>
              </select>
            </div>
            <button type="button" onClick={appliquerCommuns} disabled={enCours || !choisies.length}
              className="h-9 whitespace-nowrap rounded-lg bg-indigo-600 px-4 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50">
              {choisies.length ? `Appliquer aux ${choisies.length} ligne${choisies.length > 1 ? 's' : ''}` : 'Cochez des lignes'}
            </button>
          </div>
          <p className="mt-2 text-2xs text-slate-500">Le décalage s'applique aux dates de l'aller et du retour. Nouvelle compagnie : la commission proposée est recalculée par sa grille. Aéroports, escale, services et conditions tarifaires sont repris de chaque ligne.</p>
          </>)}
        </section>

        {/* Lignes */}
        <section>
          <div className="mb-2 flex items-center justify-between gap-3">
            <h3 className={`${titreCls} mb-0`}>Lignes ({choisies.length}/{candidates.length})</h3>
            <button type="button" disabled={enCours || !candidates.length}
              onClick={() => setChoisies(toutes ? [] : candidates.map((l) => l.id))}
              className="text-xs font-semibold text-indigo-600 hover:underline disabled:opacity-50">
              {toutes ? 'Tout décocher' : 'Tout cocher'}
            </button>
          </div>
          {candidates.length === 0 ? (
            <p className="rounded-lg border border-slate-200 px-4 py-6 text-center text-sm text-slate-500">Aucune ligne à dupliquer (les packages se dupliquent depuis leur propre ligne).</p>
          ) : (
            <div className="defilement-visible max-h-[45vh] overflow-auto rounded-lg border border-slate-200">
              <table className="min-w-full divide-y divide-slate-200 text-sm">
                <thead className="sticky top-0 z-10 bg-slate-50">
                  <tr>
                    <th className={`${th} w-8`} />
                    <th className={th}>Ligne</th>
                    <th className={th}>Compagnie</th>
                    <th className={th}>N° vol</th>
                    <th className={th}>Départ</th>
                    <th className={th}>Arrivée</th>
                    <th className={th}>Pax</th>
                    <th className={th}>Classe</th>
                    <th className={th}>Type</th>
                    <th className={th}>PU billet</th>
                    <th className={th}>PU service</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 bg-white">
                  {candidates.map((l) => {
                    const coche = choisies.includes(l.id);
                    const v = saisies[l.id];
                    const r = retourDe(l);
                    if (!v) return null;
                    const dis = enCours || !coche;
                    const err = erreurs[l.id];
                    return [
                      <tr key={l.id} className={err ? 'bg-red-50/60' : coche ? 'bg-indigo-50/30' : ''}>
                        <td className="px-2 py-1.5 align-top">
                          <input type="checkbox" checked={coche} onChange={() => basculer(l.id)} disabled={enCours}
                            aria-label={`Dupliquer ${l.numeroDosRef}`} className="mt-2 h-4 w-4 rounded border-slate-300 text-indigo-600" />
                        </td>
                        <td className="px-2 py-1.5 align-top">
                          <p className="whitespace-nowrap text-xs font-semibold text-slate-900">{l.numeroDosRef}</p>
                          <p className="whitespace-nowrap text-2xs text-slate-500">
                            {l.departVoyage?.ville ?? '—'} → {l.destinationVoyage?.ville ?? '—'}
                          </p>
                          {r && <p className="inline-flex items-center gap-1 text-2xs font-semibold text-sky-700"><Repeat size={10} aria-hidden="true" /> Aller-retour</p>}
                          {err && <p className="mt-0.5 max-w-[220px] text-2xs font-medium text-red-700">{err}</p>}
                        </td>
                        <td className="px-2 py-1.5 align-top">
                          <select value={v.fournisseurId} disabled={dis} onChange={(e) => majSaisie(l.id, { fournisseurId: e.target.value })}
                            className={`${celluleCls} w-44 ${v.fournisseurId !== initiales[l.id]?.fournisseurId ? 'border-indigo-400 bg-indigo-50 font-semibold' : ''}`} aria-label="Compagnie">
                            {!fournisseurs.some((f) => f.id === v.fournisseurId) && <option value={v.fournisseurId}>{l.fournisseur?.libelle ?? '—'}</option>}
                            {fournisseurs.map((f) => <option key={f.id} value={f.id}>{f.code} — {f.libelle}</option>)}
                          </select>
                        </td>
                        <td className="px-2 py-1.5 align-top"><input value={v.numeroVol} disabled={dis} onChange={(e) => majSaisie(l.id, { numeroVol: e.target.value })} className={`${celluleCls} w-24`} aria-label="N° vol" /></td>
                        <td className="px-2 py-1.5 align-top"><input type="datetime-local" value={v.dateHeureDepart} disabled={dis} onChange={(e) => majSaisie(l.id, { dateHeureDepart: e.target.value })} className={`${celluleCls} w-44`} aria-label="Départ" /></td>
                        <td className="px-2 py-1.5 align-top"><input type="datetime-local" value={v.dateHeureArrive} disabled={dis} onChange={(e) => majSaisie(l.id, { dateHeureArrive: e.target.value })} className={`${celluleCls} w-44`} aria-label="Arrivée" /></td>
                        <td className="px-2 py-1.5 align-top"><input inputMode="numeric" value={v.nombre} disabled={dis} onChange={(e) => majSaisie(l.id, { nombre: e.target.value.replace(/\D/g, '') })} className={`${celluleCls} w-14 text-right`} aria-label="Passagers" /></td>
                        <td className="px-2 py-1.5 align-top">
                          <select value={v.classe} disabled={dis} onChange={(e) => majSaisie(l.id, { classe: e.target.value })} className={`${celluleCls} w-28`} aria-label="Classe">
                            {OPTIONS_CLASSE_VOL.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
                          </select>
                        </td>
                        <td className="px-2 py-1.5 align-top">
                          <select value={v.typePassager} disabled={dis} onChange={(e) => majSaisie(l.id, { typePassager: e.target.value })} className={`${celluleCls} w-28`} aria-label="Type passager">
                            <option value="ADULTE">Adulte</option><option value="ENFANT">Enfant</option><option value="BEBE">Bébé</option>
                          </select>
                        </td>
                        <td className="px-2 py-1.5 align-top">
                          <div className="flex items-center gap-1">
                            <input inputMode="decimal" value={v.puBilletCompagnieDevise} disabled={dis} onChange={(e) => majSaisie(l.id, { puBilletCompagnieDevise: e.target.value })} className={`${celluleCls} w-32 text-right`} aria-label="PU billet" />
                            <span className="text-2xs text-slate-400">{l.devise}</span>
                          </div>
                        </td>
                        <td className="px-2 py-1.5 align-top">
                          <input inputMode="decimal" value={v.puServiceCompagnieDevise} disabled={dis} onChange={(e) => majSaisie(l.id, { puServiceCompagnieDevise: e.target.value })} className={`${celluleCls} w-24 text-right`} aria-label="PU service" />
                        </td>
                      </tr>,
                      r && coche && (
                        <tr key={`${l.id}-retour`} className="bg-sky-50/40">
                          <td />
                          <td className="px-2 py-1 text-2xs font-semibold text-sky-800">
                            <span className="inline-flex items-center gap-1"><Repeat size={10} aria-hidden="true" /> Retour {r.numeroDosRef}</span>
                          </td>
                          <td className="px-2 py-1 text-2xs text-slate-400">Celle de l'aller</td>
                          <td className="px-2 py-1"><input value={v.retourNumeroVol} disabled={enCours} onChange={(e) => majSaisie(l.id, { retourNumeroVol: e.target.value })} className={`${celluleCls} w-24`} aria-label="N° vol retour" /></td>
                          <td className="px-2 py-1"><input type="datetime-local" value={v.retourDepart} disabled={enCours} onChange={(e) => majSaisie(l.id, { retourDepart: e.target.value })} className={`${celluleCls} w-44`} aria-label="Départ retour" /></td>
                          <td className="px-2 py-1"><input type="datetime-local" value={v.retourArrivee} disabled={enCours} onChange={(e) => majSaisie(l.id, { retourArrivee: e.target.value })} className={`${celluleCls} w-44`} aria-label="Arrivée retour" /></td>
                          <td colSpan={5} className="px-2 py-1 text-2xs text-slate-400">Classe, passagers et prix : ceux de l'aller</td>
                        </tr>
                      ),
                    ];
                  })}
                </tbody>
              </table>
            </div>
          )}
          <p className="mt-2 text-2xs text-slate-500">
            Pour changer les aéroports, l'escale ou les conditions tarifaires, utilisez « Dupliquer » sur la ligne.
          </p>
        </section>
      </div>
    </ModalAdmin>
  );
}
