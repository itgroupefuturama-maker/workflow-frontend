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
import { dupliquerLigne, type DuplicationPayload, type ErreurPackage, type ProspectionLigne, type RetourPayload } from '../../../../../app/front_office/prospectionsLignesSlice';
import { chercherDossiersCibles, type DossierCible } from '../../../../../app/front_office/prospectionLigneApi';
import ChampsConditions from './ChampsConditions';
import ChampsRetour from './ChampsRetour';
import { conditionsDeLigne, validerConditions, versPayloadConditions, type ConditionsLigne } from './conditionsLigne';
import { saisieRetourVide, validerSaisieRetour, versSaisieLocale, type SaisieRetour } from './retour';
import { validerDatesVol } from './datesVol';
import { conditionsTarifairesDeLigne, versPayloadConditionsTarifaires } from './conditionsTarifaires';
import { useCommissionProposee } from './commissionGrille';
import { OPTIONS_CLASSE_VOL } from '../../../../../app/front_office/classeVol';
import { useTauxParDefaut } from '../../../../../app/front_office/tauxChange/useTauxParDefaut';
import ChampDuree from '../../../../../components/ui/ChampDuree';
import { aUneEscale, ChampAeroportTerminal, ChampChangementAvion, ChampEscale, useAeroportsDeVille } from './AeroportsLigne';

const focusCls = 'focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20';
const inputCls = `h-9 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400 disabled:bg-slate-50 ${focusCls}`;
const labelCls = 'mb-1 block text-2xs font-medium uppercase tracking-wide text-slate-500';
const titreCls = 'mb-2 text-xs font-semibold uppercase tracking-wider text-slate-800';

interface SaisieVol {
  numeroVol: string; avion: string; dateHeureDepart: string; dateHeureArrive: string;
  dureeVol: string; dureeEscale: string; aeroportDepart: string; aeroportArrivee: string;
  terminalDepart: string; terminalArrivee: string;
  aeroportDepartId: string; aeroportArriveeId: string; aeroportEscaleId: string; aeroportEscale: string;
  /** 'true' / 'false' (toutes les saisies sont du texte) */
  changementAvion: string; avionCorrespondance: string; numeroVolCorrespondance: string;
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
  aeroportDepartId: s(l.aeroportDepartId), aeroportArriveeId: s(l.aeroportArriveeId),
  aeroportEscaleId: s(l.aeroportEscaleId), aeroportEscale: s(l.aeroportEscale),
  changementAvion: l.changementAvion ? 'true' : 'false',
  avionCorrespondance: s(l.avionCorrespondance), numeroVolCorrespondance: s(l.numeroVolCorrespondance),
  classe: s(l.classe) || 'ECONOMIE', typePassager: s(l.typePassager) || 'ADULTE', nombre: s(l.nombre || 1),
  devise: s(l.devise) || 'EUR', tauxEchange: s(l.tauxEchange),
  puBilletCompagnieDevise: s(l.puBilletCompagnieDevise), puServiceCompagnieDevise: s(l.puServiceCompagnieDevise),
  puPenaliteCompagnieDevise: s(l.puPenaliteCompagnieDevise), tauxTaxe: s(l.tauxTaxe),
});

const CHAMPS_NOMBRE: (keyof SaisieVol)[] = ['nombre', 'tauxEchange', 'puBilletCompagnieDevise', 'puServiceCompagnieDevise', 'puPenaliteCompagnieDevise', 'tauxTaxe'];
const CHAMPS_DATE: (keyof SaisieVol)[] = ['dateHeureDepart', 'dateHeureArrive'];
/** Aéroports : envoyés par paires (id + texte) plus bas, pas champ par champ */
const CHAMPS_AEROPORT: (keyof SaisieVol)[] = ['aeroportDepartId', 'aeroportDepart', 'aeroportArriveeId', 'aeroportArrivee', 'aeroportEscaleId', 'aeroportEscale',
  'changementAvion', 'avionCorrespondance', 'numeroVolCorrespondance'];
/** Nombre saisi : espaces de milliers et virgule acceptés */
const nombre = (v: string) => Number(v.replace(/[\s\u00a0\u202f]/g, '').replace(',', '.')) || 0;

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
    avionCorrespondance: s(retour.avionCorrespondance), numeroVolCorrespondance: s(retour.numeroVolCorrespondance),
    // Envoyés seulement s'ils changent : sinon le serveur garde ceux du retour copié (ou suit le nouvel aller)
    classe: s(retour.classe), typePassager: s(retour.typePassager),
  } : saisieRetourVide()), [retour]);

  const [vol, setVol] = useState<SaisieVol | null>(null);
  // Aéroports des villes du trajet (le trajet n'est pas modifiable à la duplication)
  const aeroportsDepart = useAeroportsDeVille(aller?.departId);
  const aeroportsArrivee = useAeroportsDeVille(aller?.destinationId);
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

  // Mise à jour fonctionnelle : plusieurs champs peuvent changer dans le même événement (devise + taux)
  const setV = (champ: keyof SaisieVol, v: string) => {
    // Classe / passager : le retour suit l'aller tant qu'il avait la même valeur (même règle que le serveur)
    if ((champ === 'classe' || champ === 'typePassager') && vol && saisieRetour[champ] === vol[champ]) {
      setSaisieRetour((r) => ({ ...r, [champ]: v }));
    }
    setVol((p) => (p ? { ...p, [champ]: v } : p));
  };
  const setPlusieurs = (maj: Partial<SaisieVol>) => setVol((p) => (p ? { ...p, ...maj } : p));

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
        if (vol[k] === initiale[k] || CHAMPS_AEROPORT.includes(k)) return;
        const v = vol[k].trim();
        if (CHAMPS_NOMBRE.includes(k)) Object.assign(body, { [k]: nombre(v) });
        else if (CHAMPS_DATE.includes(k)) Object.assign(body, { [k]: v ? new Date(v).toISOString() : null });
        else Object.assign(body, { [k]: v });
      });
      // Aéroports (départ, arrivée, escale) : id du paramètre et texte envoyés ensemble s'ils ont changé
      // (id vide = saisie libre ; escale vide = vol direct)
      ([['aeroportDepartId', 'aeroportDepart'], ['aeroportArriveeId', 'aeroportArrivee'], ['aeroportEscaleId', 'aeroportEscale']] as const)
        .forEach(([kId, kTexte]) => {
          if (vol[kId] === initiale[kId] && vol[kTexte] === initiale[kTexte]) return;
          Object.assign(body, { [kId]: vol[kId] || null, [kTexte]: vol[kTexte].trim() || null });
        });
      // Changement d'avion : seulement avec une escale (sans escale, le serveur le met à false)
      if (aUneEscale(vol) && (['changementAvion', 'avionCorrespondance', 'numeroVolCorrespondance'] as const).some((k) => vol[k] !== initiale[k])) {
        const chgt = vol.changementAvion === 'true';
        Object.assign(body, {
          changementAvion: chgt,
          avionCorrespondance: chgt ? vol.avionCorrespondance.trim() || null : null,
          numeroVolCorrespondance: chgt ? vol.numeroVolCorrespondance.trim() || null : null,
        });
      }
      // Retour : seulement les champs modifiés
      if (retour) {
        const r: Record<string, unknown> = {};
        (Object.keys(saisieRetour) as (keyof SaisieRetour)[]).forEach((k) => {
          if (k === 'services' || k === 'conditions') return; // envoyés à part, s'ils sont propres au retour
          if (saisieRetour[k] === retourInitial[k]) return;
          r[k] = k === 'dateHeureDepart' || k === 'dateHeureArrive' ? new Date(saisieRetour[k]).toISOString() : saisieRetour[k].trim();
          // Aéroport changé : id et texte envoyés ensemble (id vide = saisie libre)
          if (k === 'aeroportDepart' || k === 'aeroportDepartId') { r.aeroportDepart = saisieRetour.aeroportDepart.trim(); r.aeroportDepartId = saisieRetour.aeroportDepartId; }
          if (k === 'aeroportArrivee' || k === 'aeroportArriveeId') { r.aeroportArrivee = saisieRetour.aeroportArrivee.trim(); r.aeroportArriveeId = saisieRetour.aeroportArriveeId; }
        });
        // Services / conditions propres au retour (2026-12-17_SERVICES_CONDITIONS_DU_RETOUR_REPONSE)
        if (saisieRetour.services) r.services = saisieRetour.services.filter((x) => x.valeur !== '');
        if (saisieRetour.conditions) Object.assign(r, versPayloadConditionsTarifaires(saisieRetour.conditions));
        if (Object.keys(r).length) body.retour = r as Partial<RetourPayload>;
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
      icone={<Copy size={16} aria-hidden="true" />} largeur="max-w-6xl">
      {/* Mise en page selon la largeur de la fenêtre (container queries), pas celle de l'écran */}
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
          <p className="mb-3 text-xs text-slate-500">
            Trajet repris : <span className="font-medium text-slate-700">{aller.departVoyage?.ville ?? '—'} → {aller.destinationVoyage?.ville ?? '—'}</span>{aller.itineraire ? ` (${aller.itineraire})` : ''}. Services spécifiques et conditions tarifaires repris.
          </p>
          <div className="grid grid-cols-1 gap-x-4 gap-y-3 @sm:grid-cols-2 @3xl:grid-cols-4">
            {champ('N° vol', 'numeroVol')}
            {champ('Avion', 'avion')}
            {champ('Départ', 'dateHeureDepart', { type: 'datetime-local' })}
            {champ('Arrivée', 'dateHeureArrive', { type: 'datetime-local' })}

            <div>
              <label className={labelCls}>Aéroport départ · terminal</label>
              <ChampAeroportTerminal options={aeroportsDepart} inputCls={inputCls} placeholder="TNR"
                villeId={aller.departId ?? null} villeNom={aller.departVoyage?.ville}
                id={vol.aeroportDepartId} texte={vol.aeroportDepart} terminal={vol.terminalDepart}
                onChange={(a) => setPlusieurs({ aeroportDepartId: a.id, aeroportDepart: a.texte, terminalDepart: a.terminal })} />
            </div>
            <div>
              <label className={labelCls}>Aéroport arrivée · terminal</label>
              <ChampAeroportTerminal options={aeroportsArrivee} inputCls={inputCls} placeholder="CDG"
                villeId={aller.destinationId ?? null} villeNom={aller.destinationVoyage?.ville}
                id={vol.aeroportArriveeId} texte={vol.aeroportArrivee} terminal={vol.terminalArrivee}
                onChange={(a) => setPlusieurs({ aeroportArriveeId: a.id, aeroportArrivee: a.texte, terminalArrivee: a.terminal })} />
            </div>
            <div>
              <label className={labelCls}>Escale</label>
              <ChampEscale id={vol.aeroportEscaleId} texte={vol.aeroportEscale} inputCls={inputCls}
                onChange={(a) => setPlusieurs({ aeroportEscaleId: a.id, aeroportEscale: a.texte, ...(a.id || a.texte ? {} : { dureeEscale: '' }) })} />
              <ChampChangementAvion escale={aUneEscale(vol)} changementAvion={vol.changementAvion === 'true'} disabled={enCours}
                avionCorrespondance={vol.avionCorrespondance} numeroVolCorrespondance={vol.numeroVolCorrespondance} inputCls={inputCls}
                onChange={(v) => setPlusieurs({
                  ...(v.changementAvion !== undefined ? { changementAvion: v.changementAvion ? 'true' : 'false' } : {}),
                  ...(v.avionCorrespondance !== undefined ? { avionCorrespondance: v.avionCorrespondance } : {}),
                  ...(v.numeroVolCorrespondance !== undefined ? { numeroVolCorrespondance: v.numeroVolCorrespondance } : {}),
                })} />
              {retour && <p className="mt-1 text-2xs text-slate-400">Le retour garde la même escale{vol.changementAvion === 'true' && aUneEscale(vol) ? ' et le changement d\'avion' : ''}</p>}
            </div>
            <div>
              <label className={labelCls}>Durée escale</label>
              <ChampDuree valeur={vol.dureeEscale} onChange={(v) => setV('dureeEscale', v)} disabled={enCours || (!vol.aeroportEscaleId && !vol.aeroportEscale)} />
            </div>

            <div>
              <label className={labelCls}>Durée vol</label>
              <ChampDuree valeur={vol.dureeVol} onChange={(v) => setV('dureeVol', v)} disabled={enCours} />
            </div>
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
              changementAvion={aUneEscale(vol) && vol.changementAvion === 'true'}
              classeAller={vol.classe} typePassagerAller={vol.typePassager}
              servicesAller={(retour?.serviceProspectionLigne ?? []).map((s) => ({ serviceSpecifiqueId: s.serviceSpecifiqueId, valeur: s.valeur }))}
              conditionsAller={retour ? conditionsTarifairesDeLigne(retour) : undefined}
              finAller={vol.dateHeureArrive || vol.dateHeureDepart || null}
              trajet={{
                villeDepart: aller.destinationVoyage?.ville, villeArrivee: aller.departVoyage?.ville,
                villeDepartId: aller.destinationId, villeArriveeId: aller.departId,
              }} />
          </section>
        )}

        <section>
          <h3 className={titreCls}>Tarifs compagnie (par passager)</h3>
          <div className="grid grid-cols-2 gap-x-4 gap-y-3 @2xl:grid-cols-3 @4xl:grid-cols-6">
            <div>
              <label className={labelCls}>Devise</label>
              <select value={vol.devise} onChange={(e) => {
                const t = taux.parametre(e.target.value);
                setPlusieurs({ devise: e.target.value, ...(t ? { tauxEchange: String(t) } : {}) });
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
      </div>
    </ModalAdmin>
  );
}
