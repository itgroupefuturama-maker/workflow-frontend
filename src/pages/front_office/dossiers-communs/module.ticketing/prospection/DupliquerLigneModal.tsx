// Dupliquer une ligne de prospection (refonte §1.4) : formulaire pré-rempli avec la ligne d'origine, l'agent
// change ce qu'il veut. Seuls les champs modifiés sont envoyés (les absents sont repris par le serveur).
// - Aller-retour : l'aller et son retour sont copiés (dates / vol / avion du retour modifiables).
// - Package : tout le groupe est copié tel quel (aucun champ modifiable).
// - Copie possible dans un autre dossier (sa prestation ticketing).
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { Copy, Search } from 'lucide-react';
import type { AppDispatch, RootState } from '../../../../../app/store';
import { ModalAdmin } from '../../../../../components/admin';
import { toast } from '../../../../../components/Toast/toast';
import { dupliquerLigne, type DuplicationPayload, type ErreurPackage, type ProspectionLigne } from '../../../../../app/front_office/prospectionsLignesSlice';
import { chercherDossiersCibles, type DossierCible } from '../../../../../app/front_office/prospectionLigneApi';
import ChampsConditions from './ChampsConditions';
import ChampsRetour from './ChampsRetour';
import { conditionsDeLigne, validerConditions, versPayloadConditions, type ConditionsLigne } from './conditionsLigne';
import { saisieRetourVide, validerSaisieRetour, versSaisieLocale, type SaisieRetour } from './retour';
import { validerDatesVol } from './datesVol';
import { useCommissionProposee } from './commissionGrille';
import { OPTIONS_CLASSE_VOL } from '../../../../../app/front_office/classeVol';
import { useTauxParDefaut } from '../../../../../app/front_office/tauxChange/useTauxParDefaut';

const focusCls = 'focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20';
const inputCls = `h-9 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400 disabled:bg-slate-50 ${focusCls}`;
const labelCls = 'mb-1 block text-2xs font-medium uppercase tracking-wide text-slate-500';
const titreCls = 'mb-2 text-xs font-semibold uppercase tracking-wider text-slate-800';

interface SaisieVol {
  numeroVol: string; avion: string; dateHeureDepart: string; dateHeureArrive: string;
  dureeVol: string; dureeEscale: string; aeroportDepart: string; aeroportArrivee: string;
  terminalDepart: string; terminalArrivee: string;
  classe: string; typePassager: string; nombre: string;
  devise: string; tauxEchange: string;
  puBilletCompagnieDevise: string; puServiceCompagnieDevise: string; puPenaliteCompagnieDevise: string; tauxTaxe: string;
}

const s = (v: unknown) => (v === null || v === undefined ? '' : String(v));

const saisieDeLigne = (l: ProspectionLigne): SaisieVol => ({
  numeroVol: s(l.numeroVol), avion: s(l.avion),
  dateHeureDepart: versSaisieLocale(l.dateHeureDepart), dateHeureArrive: versSaisieLocale(l.dateHeureArrive),
  dureeVol: s(l.dureeVol), dureeEscale: s(l.dureeEscale),
  aeroportDepart: s(l.aeroportDepart), aeroportArrivee: s(l.aeroportArrivee),
  terminalDepart: s(l.terminalDepart), terminalArrivee: s(l.terminalArrivee),
  classe: s(l.classe) || 'ECONOMIE', typePassager: s(l.typePassager) || 'ADULTE', nombre: s(l.nombre || 1),
  devise: s(l.devise) || 'EUR', tauxEchange: s(l.tauxEchange),
  puBilletCompagnieDevise: s(l.puBilletCompagnieDevise), puServiceCompagnieDevise: s(l.puServiceCompagnieDevise),
  puPenaliteCompagnieDevise: s(l.puPenaliteCompagnieDevise), tauxTaxe: s(l.tauxTaxe),
});

const CHAMPS_NOMBRE: (keyof SaisieVol)[] = ['nombre', 'tauxEchange', 'puBilletCompagnieDevise', 'puServiceCompagnieDevise', 'puPenaliteCompagnieDevise', 'tauxTaxe'];
const CHAMPS_DATE: (keyof SaisieVol)[] = ['dateHeureDepart', 'dateHeureArrive'];

export default function DupliquerLigneModal({ ligne, lignes, onFermer }: {
  /** Ligne à dupliquer (un retour duplique son aller) */
  ligne: ProspectionLigne | null;
  /** Lignes affichées : pour retrouver le retour complet d'un aller */
  lignes: ProspectionLigne[];
  onFermer: () => void;
}) {
  const dispatch = useDispatch<AppDispatch>();
  const dossierActifId = useSelector((st: RootState) => st.dossierCommun.currentClientFactureId?.id);

  // Un retour se duplique par son aller
  const aller = useMemo(() => {
    if (!ligne) return null;
    if (ligne.ligneAllerId) return lignes.find((l) => l.id === ligne.ligneAllerId) ?? ligne;
    return ligne;
  }, [ligne, lignes]);
  const retour = useMemo(() => (aller?.ligneRetour ? lignes.find((l) => l.id === aller.ligneRetour?.id) ?? null : null), [aller, lignes]);
  const estPackage = !!aller?.packageGroupeId;

  const initiale = useMemo(() => (aller ? saisieDeLigne(aller) : null), [aller]);
  const conditionsInitiales = useMemo(() => (aller ? conditionsDeLigne(aller) : null), [aller]);
  const retourInitial = useMemo<SaisieRetour>(() => (retour ? {
    dateHeureDepart: versSaisieLocale(retour.dateHeureDepart), dateHeureArrive: versSaisieLocale(retour.dateHeureArrive),
    numeroVol: s(retour.numeroVol), avion: s(retour.avion), dureeVol: s(retour.dureeVol), dureeEscale: s(retour.dureeEscale),
    aeroportDepartId: s(retour.aeroportDepartId), aeroportDepart: s(retour.aeroportDepart), terminalDepart: s(retour.terminalDepart),
    aeroportArriveeId: s(retour.aeroportArriveeId), aeroportArrivee: s(retour.aeroportArrivee), terminalArrivee: s(retour.terminalArrivee),
  } : saisieRetourVide()), [retour]);

  const [vol, setVol] = useState<SaisieVol | null>(null);
  // Devises du paramètre ; changer de devise propose son taux paramétré (2026-12-14_TAUX_CHANGE_PAR_DEFAUT)
  const taux = useTauxParDefaut();
  const [conditions, setConditions] = useState<ConditionsLigne | null>(null);
  // Aperçu de la proposée (le serveur la recalcule à la duplication ; l'appliquée n'est copiée que si elle
  // avait été modifiée à la main : on ne la touche pas ici)
  const apercuProposee = useCommissionProposee({
    typeVol: conditions?.typeVol, typePassager: vol?.typePassager, classe: vol?.classe, credit: conditions?.credit,
    puBilletCompagnieDevise: vol?.puBilletCompagnieDevise, tauxEchange: vol?.tauxEchange,
  }, !!vol && !estPackage);
  const [saisieRetour, setSaisieRetour] = useState<SaisieRetour>(saisieRetourVide());
  const [versAutre, setVersAutre] = useState(false);
  const [recherche, setRecherche] = useState('');
  const [resultats, setResultats] = useState<DossierCible[]>([]);
  const [recherchant, setRecherchant] = useState(false);
  const [cible, setCible] = useState<DossierCible | null>(null);
  const [enCours, setEnCours] = useState(false);
  const minuteur = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    setVol(initiale);
    setConditions(conditionsInitiales);
    setSaisieRetour(retourInitial);
    setVersAutre(false);
    setRecherche('');
    setResultats([]);
    setCible(null);
  }, [initiale, conditionsInitiales, retourInitial]);

  // Recherche des dossiers cibles (n°, description, client facturé)
  useEffect(() => {
    if (!versAutre) return;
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
  }, [recherche, versAutre, dossierActifId]);

  if (!ligne || !aller || !vol || !conditions || !initiale || !conditionsInitiales) return null;

  const setV = (champ: keyof SaisieVol, v: string) => setVol({ ...vol, [champ]: v });

  const valider = async (e: FormEvent) => {
    e.preventDefault();
    if (enCours) return;
    if (versAutre && !cible) { toast.error('Choisissez le dossier de destination'); return; }

    const body: DuplicationPayload = {};
    if (!estPackage) {
      if (!validerConditions(conditions, (m) => toast.error(m))) return;
      if (!validerDatesVol(vol.dateHeureDepart, vol.dateHeureArrive, (m) => toast.error(m))) return;
      if (retour && !validerSaisieRetour(saisieRetour, vol.dateHeureArrive || vol.dateHeureDepart, (m) => toast.error(m))) return;

      // Conditions : envoyées si l'une a changé
      const avant = versPayloadConditions(conditionsInitiales);
      const apres = versPayloadConditions(conditions);
      (Object.keys(apres) as (keyof typeof apres)[]).forEach((k) => {
        if (apres[k] !== avant[k]) Object.assign(body, { [k]: apres[k] });
      });
      // Vol et tarifs : seulement les champs modifiés
      (Object.keys(vol) as (keyof SaisieVol)[]).forEach((k) => {
        if (vol[k] === initiale[k]) return;
        const v = vol[k].trim();
        if (CHAMPS_NOMBRE.includes(k)) Object.assign(body, { [k]: Number(v.replace(',', '.')) || 0 });
        else if (CHAMPS_DATE.includes(k)) Object.assign(body, { [k]: v ? new Date(v).toISOString() : null });
        else Object.assign(body, { [k]: v });
        // Aéroport retapé : il n'est plus celui du paramètre (sinon la copie garderait l'ancien lien)
        if (k === 'aeroportDepart') Object.assign(body, { aeroportDepartId: null });
        if (k === 'aeroportArrivee') Object.assign(body, { aeroportArriveeId: null });
      });
      // Retour : seulement les champs modifiés
      if (retour) {
        const r: Record<string, string> = {};
        (Object.keys(saisieRetour) as (keyof SaisieRetour)[]).forEach((k) => {
          if (saisieRetour[k] === retourInitial[k]) return;
          r[k] = k === 'dateHeureDepart' || k === 'dateHeureArrive' ? new Date(saisieRetour[k]).toISOString() : saisieRetour[k].trim();
          // Aéroport changé : id et texte envoyés ensemble (id vide = saisie libre)
          if (k === 'aeroportDepart' || k === 'aeroportDepartId') { r.aeroportDepart = saisieRetour.aeroportDepart.trim(); r.aeroportDepartId = saisieRetour.aeroportDepartId; }
          if (k === 'aeroportArrivee' || k === 'aeroportArriveeId') { r.aeroportArrivee = saisieRetour.aeroportArrivee.trim(); r.aeroportArriveeId = saisieRetour.aeroportArriveeId; }
        });
        if (Object.keys(r).length) body.retour = r;
      }
    }
    if (versAutre && cible) body.dossierCommunIdCible = cible.dossierCommunId;

    setEnCours(true);
    try {
      await dispatch(dupliquerLigne({ id: aller.id, body })).unwrap();
      toast.success(
        versAutre && cible ? `Copie ajoutée au dossier ${cible.numero} (${cible.numeroDos})` : `${aller.numeroDosRef} dupliquée`,
        estPackage ? 'Package dupliqué' : retour ? 'Aller-retour dupliqué' : 'Ligne dupliquée',
      );
      onFermer();
    } catch (err) {
      toast.error((err as ErreurPackage)?.message || 'Erreur lors de la duplication', 'Duplication impossible');
    } finally {
      setEnCours(false);
    }
  };

  const champ = (libelle: string, k: keyof SaisieVol, props: Partial<React.InputHTMLAttributes<HTMLInputElement>> = {}) => (
    <div>
      <label className={labelCls}>{libelle}</label>
      <input value={vol[k]} onChange={(e) => setV(k, e.target.value)} disabled={enCours} className={`${inputCls} ${props.inputMode === 'decimal' ? 'text-right' : ''}`} {...props} />
    </div>
  );

  return (
    <ModalAdmin ouvert onFermer={onFermer} onSubmit={valider} enCours={enCours} libelleValider="Dupliquer"
      titre={estPackage ? `Dupliquer le package de ${aller.numeroDosRef}` : retour ? `Dupliquer l'aller-retour ${aller.numeroDosRef}` : `Dupliquer ${aller.numeroDosRef}`}
      sousTitre={estPackage
        ? 'Toutes les lignes et articles du package sont copiés tels quels'
        : 'Les champs sont repris de la ligne d’origine : changez ce qui doit l’être'}
      icone={<Copy size={16} aria-hidden="true" />} largeur="max-w-4xl">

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
            <div className="relative">
              <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" aria-hidden="true" />
              <input type="search" value={recherche} onChange={(e) => setRecherche(e.target.value)} autoFocus
                placeholder="N° de dossier, description ou client facturé" className={`${inputCls} pl-9`} />
            </div>
            <div className="max-h-48 overflow-y-auto rounded-lg border border-slate-200">
              {recherchant && resultats.length === 0 ? (
                <p className="px-3 py-3 text-xs text-slate-400">Recherche…</p>
              ) : resultats.length === 0 ? (
                <p className="px-3 py-3 text-xs text-slate-400">Aucun dossier (vous devez en être responsable ticketing).</p>
              ) : resultats.map((d) => (
                <label key={d.dossierCommunId} className={`flex cursor-pointer items-center gap-3 border-b border-slate-100 px-3 py-2 text-sm last:border-0 ${cible?.dossierCommunId === d.dossierCommunId ? 'bg-indigo-50' : 'hover:bg-slate-50'}`}>
                  <input type="radio" name="dossier-cible" checked={cible?.dossierCommunId === d.dossierCommunId} onChange={() => setCible(d)} className="h-4 w-4 text-indigo-600" />
                  <span className="font-semibold text-slate-900">Dossier {d.numero}</span>
                  <span className="font-mono text-xs text-slate-500">{d.numeroDos}</span>
                  <span className="min-w-0 flex-1 truncate text-slate-600">{d.clientFacture?.libelle ?? '—'}{d.description ? ` · ${d.description}` : ''}</span>
                </label>
              ))}
            </div>
          </div>
        )}
      </section>

      {estPackage ? (
        <p className="rounded-lg border border-indigo-100 bg-indigo-50/60 px-4 py-3 text-sm text-indigo-900">
          Le package est copié avec ses prix figés et ses articles. Une fois copié, vous pourrez le retirer s’il ne convient pas.
        </p>
      ) : (<>
        <section>
          <h3 className={titreCls}>Compagnie et commission</h3>
          <ChampsConditions value={conditions} onChange={setConditions} disabled={enCours} proposee={apercuProposee} />
        </section>

        <section>
          <h3 className={titreCls}>Vol et passagers</h3>
          <p className="mb-2 text-xs text-slate-500">
            Trajet repris : {aller.departVoyage?.ville ?? '—'} → {aller.destinationVoyage?.ville ?? '—'}{aller.itineraire ? ` (${aller.itineraire})` : ''}. Services spécifiques repris.
          </p>
          <div className="grid grid-cols-2 gap-x-4 gap-y-3 md:grid-cols-4">
            {champ('N° vol', 'numeroVol')}
            {champ('Avion', 'avion')}
            {champ('Départ', 'dateHeureDepart', { type: 'datetime-local' })}
            {champ('Arrivée', 'dateHeureArrive', { type: 'datetime-local' })}
            {champ('Durée vol', 'dureeVol', { placeholder: '5h40' })}
            {champ('Durée escale', 'dureeEscale', { placeholder: '0h00' })}
            {champ('Aéroport départ', 'aeroportDepart')}
            {champ('Terminal départ', 'terminalDepart', { placeholder: 'Facultatif' })}
            {champ('Aéroport arrivée', 'aeroportArrivee')}
            {champ('Terminal arrivée', 'terminalArrivee', { placeholder: 'Facultatif' })}
            <div>
              <label className={labelCls}>Classe</label>
              <select value={vol.classe} onChange={(e) => setV('classe', e.target.value)} disabled={enCours} className={inputCls}>
                {OPTIONS_CLASSE_VOL.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
              </select>
            </div>
            <div>
              <label className={labelCls}>Type passager</label>
              <select value={vol.typePassager} onChange={(e) => setV('typePassager', e.target.value)} disabled={enCours} className={inputCls}>
                <option value="ADULTE">Adulte</option><option value="ENFANT">Enfant</option><option value="BEBE">Bébé</option>
              </select>
            </div>
            {champ('Nb passagers', 'nombre', { inputMode: 'decimal' })}
          </div>
        </section>

        {retour && (
          <section className="rounded-lg border border-sky-200 bg-sky-50/40 p-4">
            <h3 className={titreCls}>Retour ({retour.numeroDosRef})</h3>
            <ChampsRetour value={saisieRetour} onChange={setSaisieRetour} disabled={enCours}
              finAller={vol.dateHeureArrive || vol.dateHeureDepart || null}
              trajet={{
                villeDepart: aller.destinationVoyage?.ville, villeArrivee: aller.departVoyage?.ville,
                villeDepartId: aller.destinationId, villeArriveeId: aller.departId,
              }} />
          </section>
        )}

        <section>
          <h3 className={titreCls}>Tarifs compagnie (par passager)</h3>
          <div className="grid grid-cols-2 gap-x-4 gap-y-3 md:grid-cols-3 xl:grid-cols-6">
            <div>
              <label className={labelCls}>Devise</label>
              <select value={vol.devise} onChange={(e) => {
                setV('devise', e.target.value);
                const t = taux.parametre(e.target.value);
                if (t) setV('tauxEchange', String(t));
              }} disabled={enCours} className={inputCls}>
                {[...new Set([...taux.codes, vol.devise].filter(Boolean))].map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </div>
            {champ('Taux de change', 'tauxEchange', { inputMode: 'decimal' })}
            {champ('PU billet', 'puBilletCompagnieDevise', { inputMode: 'decimal' })}
            {champ('PU service', 'puServiceCompagnieDevise', { inputMode: 'decimal' })}
            {champ('PU pénalité', 'puPenaliteCompagnieDevise', { inputMode: 'decimal' })}
            {champ('Taux taxe (%)', 'tauxTaxe', { inputMode: 'decimal' })}
          </div>
        </section>
      </>)}
    </ModalAdmin>
  );
}
