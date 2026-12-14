import { useState, useEffect, type ReactNode } from 'react';
import { messageErreurApi } from '../../../../../components/modals/commissionEntete';
import { controlerDatesVol, minArrivee, validerDatesVol } from './datesVol';
import { FiX, FiSave } from 'react-icons/fi';
import { toast } from '../../../../../components/Toast/toast';
import Button from '../../../../../components/ui/Button';
import { useEscapeKey } from '../../../../../hooks/useEscapeKey';
import { useItineraireCascade } from '../../../../../hooks/useItineraireCascade';
import ItineraireCascadeFields from '../../../../../components/ItineraireCascadeFields';
import ChampsRetour from './ChampsRetour';
import { saisieRetourVide, useDureesRetourSuiventAller, validerSaisieRetour, versPayloadRetour, type SaisieRetour } from './retour';

import { fmtAriary, fmtDevise, fmtNombre } from '../../../../../utils/format';
import { calculerPrixLigne } from './calculPrixLigne';
import { Plane } from 'lucide-react';
import { ligneBloqueeParCredit, type CreditEtat } from '../../../../../components/clientPanel/credit/credit';
import { ApercuCreditLigne } from '../../../../../components/clientPanel/credit/IndicateursCredit';
import ChampsConditions from './ChampsConditions';
import { commissionApercu, conditionsVides, validerConditions, type ConditionsLigne } from './conditionsLigne';
import { aeroportsVides, ChampAeroportTerminal, ChampEscale, defautsItineraire } from './AeroportsLigne';
import { useAppliqueeSuitProposee, useCommissionProposee } from './commissionGrille';
import { OPTIONS_CLASSE_VOL } from '../../../../../app/front_office/classeVol';
import { useTauxParDefaut } from '../../../../../app/front_office/tauxChange/useTauxParDefaut';
import AideTauxParDefaut from '../../../../../components/tauxChange/AideTauxParDefaut';
interface AddProspectionLigneModalProps {
  isOpen: boolean;
  onClose: () => void;
  servicesDisponibles: any[];
  onSave: (payload: any) => Promise<void>;
  /** Compagnie, type de vol, crédit, commissions pré-remplis (refonte : plus d'en-tête) */
  conditionsInitiales?: ConditionsLigne;
  /** Crédit Odoo du client : aperçu « crédit après cette ligne » */
  credit?: CreditEtat;
}

export default function AddProspectionLigneModal({
  isOpen,
  onClose,
  servicesDisponibles,
  onSave,
  conditionsInitiales,
  credit,
}: AddProspectionLigneModalProps) {
  const [isSaving, setIsSaving] = useState(false);
  const [serviceValues, setServiceValues] = useState<{ serviceSpecifiqueId: string; valeur: string }[]>([]);
  const cascade = useItineraireCascade();
  // Taux proposé : paramètre « Devises et taux » de la devise, modifiable (2026-12-14_TAUX_CHANGE_PAR_DEFAUT)
  const tauxDefaut = useTauxParDefaut();

  // Case « avec retour » : l'aller et son retour sont créés ensemble (prix de l'aller = prix aller-retour)
  const [avecRetour, setAvecRetour] = useState(false);
  const [saisieRetour, setSaisieRetour] = useState<SaisieRetour>(saisieRetourVide());
  const [conditions, setConditions] = useState<ConditionsLigne>(conditionsInitiales ?? conditionsVides());

  const [form, setForm] = useState({
    nombre: 1,
    numeroVol: '',
    avion: '',
    itineraire: '',
    departId: '',
    destinationId: '',
    classe: 'ECONOMIE',
    typePassager: 'ADULTE',
    dateHeureDepart: '',
    dateHeureArrive: '',
    dureeVol: '',
    dureeEscale: '',
    puBilletCompagnieDevise: 0,
    puServiceCompagnieDevise: 0,
    puPenaliteCompagnieDevise: 0,
    devise: 'EUR',
    tauxEchange: tauxDefaut.propose('EUR'),
    montantBilletCompagnieDevise: 0,
    montantServiceCompagnieDevise: 0,
    montantPenaliteCompagnieDevise: 0,
    montantBilletClientDevise: 0,
    montantServiceClientDevise: 0,
    montantPenaliteClientDevise: 0,
    modeSaisieTaxe: 'POURCENTAGE' as 'POURCENTAGE' | 'MONTANT',
    tauxTaxe: 0,
    montantTaxeDevise: 0,
    montantTaxeAriary: 0,
    ...aeroportsVides(),
    modePaiement: 'COMPTANT' as 'COMPTANT' | 'CREDIT' | 'CHEQUE' | 'VIREMENT',
  });

  // Commission proposée par la grille dès que le prix est saisi ; l'appliquée la suit tant qu'elle n'est pas changée
  const apercuProposee = useCommissionProposee({
    typeVol: conditions.typeVol, typePassager: form.typePassager, classe: form.classe, credit: conditions.credit,
    puBilletCompagnieDevise: form.puBilletCompagnieDevise, tauxEchange: form.tauxEchange,
  }, isOpen);
  useAppliqueeSuitProposee(apercuProposee, conditions, (maj) => setConditions((c) => maj(c)));
  // Retour : durée de vol et d'escale reprises de l'aller (modifiables)
  useDureesRetourSuiventAller(form, avecRetour ? saisieRetour : null, (maj) => setSaisieRetour((r) => maj(r)));

  // Init services
  useEffect(() => {
    setServiceValues(servicesDisponibles.map((s) => ({ serviceSpecifiqueId: s.id, valeur: '' })));
  }, [servicesDisponibles]);

  // Reset form à l'ouverture
  useEffect(() => {
    if (isOpen) {
      setForm({
        nombre: 1,
        numeroVol: '',
        avion: '',
        itineraire: '',
        departId: '',
        destinationId: '',
        classe: 'ECONOMIE',
        typePassager: 'ADULTE',
        dateHeureDepart: '',
        dateHeureArrive: '',
        dureeVol: '',
        dureeEscale: '',
        puBilletCompagnieDevise: 0,
        puServiceCompagnieDevise: 0,
        puPenaliteCompagnieDevise: 0,
        devise: 'EUR',
        tauxEchange: tauxDefaut.propose('EUR'),
        montantBilletCompagnieDevise: 0,
        montantServiceCompagnieDevise: 0,
        montantPenaliteCompagnieDevise: 0,
        montantBilletClientDevise: 0,
        montantServiceClientDevise: 0,
        montantPenaliteClientDevise: 0,
        modeSaisieTaxe: 'POURCENTAGE',
        tauxTaxe: 0,
        montantTaxeDevise: 0,
        montantTaxeAriary: 0,
        ...aeroportsVides(),
        modePaiement: 'COMPTANT',
      });
      setServiceValues(servicesDisponibles.map((s) => ({ serviceSpecifiqueId: s.id, valeur: '' })));
      setIsSaving(false);
      setAvecRetour(false);
      setSaisieRetour(saisieRetourVide());
      setConditions(conditionsInitiales ?? conditionsVides());
      cascade.reset();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  // Synchronise departId/destinationId/itineraire depuis la cascade (source de vérité du trajet).
  useEffect(() => {
    setForm((prev) => ({
      ...prev,
      departId: cascade.villeDepartId,
      destinationId: cascade.selectedItineraire?.villeArriveeId ?? '',
      itineraire: cascade.selectedItineraire?.libelle ?? '',
    }));
  }, [cascade.villeDepartId, cascade.selectedItineraire]);

  // Itinéraire choisi : aéroports (pré-sélectionnés s'il n'y en a qu'un), terminal, durée de vol, escale
  useEffect(() => {
    setForm((prev) => ({ ...prev, ...defautsItineraire(cascade.itineraireDetail) }));
  }, [cascade.itineraireDetail]);

  // Calcul durée vol auto
  // useEffect(() => {
  //   const duree = calculerDureeVol(form.dateHeureDepart, form.dateHeureArrive);
  //   if (duree) setForm((prev) => ({ ...prev, dureeVol: duree }));
  // }, [form.dateHeureDepart, form.dateHeureArrive]);

  // Après les useEffect existants, ajouter :

  // Calculs Ariary & commissions (dérivés, pas dans le form)
  // Après les useEffect, remplacer les calculs dérivés par :
  // ─── Calcul unique (aperçu pendant la saisie) — voir calculPrixLigne.ts ───
  const commissionPct = commissionApercu(conditions);
  const {
    taux, mtBilletCieDevise, mtServiceCieDevise, mtPenaliteCieDevise, mtPenaliteClientDevise, puBilletCieAriary: puBilletAriary,
    puServiceCieAriary: puServiceAriary, mtBilletCieAriary, mtServiceCieAriary,
    mtPenaliteCieAriary, tauxTaxe, montantTaxeDevise, montantTaxeAriary,
    facteur, mtBilletClientDevise, mtServiceClientDevise, mtBilletClientAriary,
    mtServiceClientAriary, mtPenaliteClientAriary, commissionEnDevise, commissionEnAriary,
  } = calculerPrixLigne({
    nombre: form.nombre || 1,
    tauxEchange: form.tauxEchange || 0,
    commissionPct,
    puBilletCieDevise: form.puBilletCompagnieDevise,
    puServiceCieDevise: form.puServiceCompagnieDevise,
    puPenaliteCieDevise: form.puPenaliteCompagnieDevise,
    modeSaisieTaxe: form.modeSaisieTaxe,
    tauxTaxe: form.tauxTaxe,
    montantTaxeBilletUnitaireDevise: form.montantTaxeDevise,
  });

  // Limite de crédit : si, avec cette ligne, le client dépasse sa limite, on prévient l'agent
  // sans bloquer l'enregistrement. Le blocage se fait à la transformation du devis (Devis.tsx).
  const montantClientTTC = mtBilletClientAriary + mtServiceClientAriary + mtPenaliteClientAriary;
  const depasseCredit = !!credit && ligneBloqueeParCredit(credit.credit, montantClientTTC);

  const set = (field: string, value: any) => setForm((prev) => ({ ...prev, [field]: value }));
  const ctrlDates = controlerDatesVol(form.dateHeureDepart, form.dateHeureArrive);

  const handleSubmit = async () => {
    if (!form.departId || !form.destinationId) {
      toast.error('Veuillez sélectionner un itinéraire complet (départ → arrivée)');
      return;
    }
    if (!form.numeroVol.trim() || !form.dateHeureDepart) {
      toast.error('Veuillez remplir : numéro vol et date de départ');
      return;
    }
    if (!validerDatesVol(form.dateHeureDepart, form.dateHeureArrive, (m) => toast.error(m))) return;
    if (!form.avion?.trim()) {
      toast.error('Veuillez renseigner l\'avion');
      return;
    }
    if (!form.aeroportDepart?.trim() || !form.aeroportArrivee?.trim()) {
      toast.error('Veuillez renseigner les aéroports de départ et d\'arrivée');
      return;
    }
    if (!form.classe || !form.typePassager) {
      toast.error('Veuillez sélectionner une classe et un type de passager');
      return;
    }
    if (!Number(form.puBilletCompagnieDevise) || Number(form.puBilletCompagnieDevise) <= 0) {
      toast.error('Veuillez renseigner le PU Billet Compagnie');
      return;
    }
    if (!Number(form.tauxEchange) || Number(form.tauxEchange) <= 0) {
      toast.error('Veuillez renseigner le taux de change');
      return;
    }
    if (avecRetour && !validerSaisieRetour(saisieRetour, form.dateHeureArrive || form.dateHeureDepart, (m) => toast.error(m))) return;
    if (!validerConditions(conditions, (m) => toast.error(m))) return;
    if (depasseCredit) {
      toast.error('Avec cette ligne, le client dépasserait sa limite de crédit.', 'Limite de crédit dépassée');
    }

    setIsSaving(true);
    try {
      await onSave({
        ...form,
        conditions,
        dateHeureDepart: new Date(form.dateHeureDepart).toISOString(),
        dateHeureArrive: form.dateHeureArrive ? new Date(form.dateHeureArrive).toISOString() : null,
        // Le backend exige du texte (400 avec null) : '' si non renseigné.
        dureeVol:    form.dureeVol || '',
        dureeEscale: form.dureeEscale || '',
        avion:       form.avion || null,
        tauxTaxe,
        // Montant saisi pour 1 billet (mode « Saisir prix ») : buildPayload recalcule la taxe totale
        montantTaxeDevise: form.montantTaxeDevise,
        montantTaxeAriary,
        services:    serviceValues,   // ← on passe directement, buildPayload s'occupe du mapping
        ...(avecRetour ? { avecRetour: true, retour: versPayloadRetour(saisieRetour) } : {}),
      });
      onClose();
    } catch (err: any) {
      toast.error(messageErreurApi(err, 'Erreur inconnue'), 'Erreur');
    } finally {
      setIsSaving(false);
    }
  };



  useEscapeKey(isOpen && !isSaving, onClose);

  if (!isOpen) return null;

  const focusCls = 'focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20';
  const inputCls = `h-9 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400 ${focusCls}`;
  const readonlyCls = 'h-9 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 text-sm text-slate-500 cursor-not-allowed';
  const numberCls = `${inputCls} text-right tabular-nums`;
  const labelCls = 'mb-1 block text-2xs font-medium uppercase tracking-wide text-slate-500';
  const aideCls = 'mt-1 text-2xs text-slate-400 tabular-nums';
  const dureeCls = `h-9 w-11 rounded-lg border border-slate-300 bg-white px-2 text-right text-sm tabular-nums text-slate-900 ${focusCls}`;
  const thCls = 'px-3 py-2 text-2xs font-semibold uppercase tracking-wider text-slate-400 whitespace-nowrap';
  const tdNum = 'px-3 py-2 text-right whitespace-nowrap tabular-nums';
  const requis = <span className="text-red-500">*</span>;

  // Format "XhYY" (ex: "2h40") ↔ { h, m }
  const parseDuree = (str: string) => {
    const match = String(str || '').match(/(\d+)\s*h\s*(\d*)/i);
    return { h: match ? Number(match[1]) || 0 : 0, m: match ? Number(match[2]) || 0 : 0 };
  };
  const formatDuree = (h: number, m: number) => `${Math.min(99, Math.max(0, Math.floor(h || 0)))}h${String(Math.min(59, Math.max(0, Math.floor(m || 0)))).padStart(2, '0')}`;
  // Garde uniquement les chiffres saisis et borne la valeur (heures 0–99, minutes 0–59)
  const toDureeInt = (raw: string, max: number) => {
    const digits = raw.replace(/\D/g, '').slice(0, 2);
    return digits === '' ? 0 : Math.min(max, parseInt(digits, 10));
  };

  const titreSection = (titre: string, aide?: ReactNode) => (
    <div className="mb-3 flex flex-wrap items-baseline gap-x-3 gap-y-1">
      <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-800">{titre}</h3>
      {aide && <p className="text-xs text-slate-400">{aide}</p>}
    </div>
  );

  const champDuree = (field: 'dureeVol' | 'dureeEscale', label: string) => (
    <div>
      <label className={labelCls}>{label}</label>
      <div className="flex items-center gap-1 text-xs text-slate-400">
        <input type="text" inputMode="numeric" maxLength={2} value={parseDuree(form[field]).h} placeholder="0" aria-label={`${label} heures`}
          onChange={(e) => set(field, formatDuree(toDureeInt(e.target.value, 99), parseDuree(form[field]).m))} className={dureeCls} />
        h
        <input type="text" inputMode="numeric" maxLength={2} value={parseDuree(form[field]).m} placeholder="0" aria-label={`${label} minutes`}
          onChange={(e) => set(field, formatDuree(parseDuree(form[field]).h, toDureeInt(e.target.value, 59)))} className={dureeCls} />
        min
      </div>
    </div>
  );

  const villeDepart = cascade.villeDepartOptions.find((v) => v.id === cascade.villeDepartId)?.ville;
  const villeArrivee = cascade.selectedItineraire?.villeArrivee.ville;
  const avecPenalite = mtPenaliteCieDevise !== 0 || mtPenaliteClientDevise !== 0;
  const totalClientDevise = mtBilletClientDevise + mtServiceClientDevise + mtPenaliteClientDevise;

  // Détail des montants : compagnie (achat) → client (vente TTC)
  const lignesMontants = [
    { label: 'Billet', cieDevise: mtBilletCieDevise, cieAr: mtBilletCieAriary, clientDevise: mtBilletClientDevise, clientAr: mtBilletClientAriary },
    { label: 'Service', cieDevise: mtServiceCieDevise, cieAr: mtServiceCieAriary, clientDevise: mtServiceClientDevise, clientAr: mtServiceClientAriary },
    ...(avecPenalite ? [{ label: 'Pénalité', cieDevise: mtPenaliteCieDevise, cieAr: mtPenaliteCieAriary, clientDevise: mtPenaliteClientDevise, clientAr: mtPenaliteClientAriary }] : []),
  ];

  return (
    <div className="fixed inset-0 z-9999 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-[2px]">
      <div role="dialog" aria-modal="true" aria-labelledby="titre-nouvelle-ligne"
        className="flex max-h-[94vh] w-full max-w-7xl flex-col overflow-hidden rounded-xl bg-white shadow-2xl ring-1 ring-slate-900/5">

        {/* ── En-tête ── */}
        <header className="relative flex shrink-0 items-center gap-3 overflow-hidden bg-linear-to-r from-marine-fonce via-marine to-marine-clair px-6 py-3.5">
          <span className="pointer-events-none absolute -right-10 -top-16 h-40 w-40 rounded-full bg-ciel/25 blur-2xl" aria-hidden="true" />
          <span className="pointer-events-none absolute inset-x-0 bottom-0 h-0.5 bg-linear-to-r from-ciel via-ciel/60 to-transparent" aria-hidden="true" />
          <span className="relative flex h-8 w-8 items-center justify-center rounded-lg bg-white/10 text-ciel ring-1 ring-white/20">
            <Plane size={16} aria-hidden="true" />
          </span>
          <div className="relative leading-tight">
            <h2 id="titre-nouvelle-ligne" className="text-sm font-semibold text-white">Nouvelle ligne de prospection</h2>
            <p className="text-2xs text-ciel-clair/80">
              {conditions.commissionAppliquer.trim() ? `Commission appliquée : ${fmtNombre(commissionPct)} %` : 'Commission calculée dès que le prix est saisi'}
            </p>
          </div>
          <button onClick={onClose} disabled={isSaving} aria-label="Fermer"
            className="relative ml-auto rounded-lg p-1.5 text-white/60 hover:bg-white/10 hover:text-white">
            <FiX size={18} />
          </button>
        </header>

        <div className="flex-1 overflow-y-auto">
          {/* ── Compagnie et commission (refonte : sur la ligne) ── */}
          <section className="px-6 py-4">
            {titreSection('Compagnie')}
            <div className="xl:max-w-4xl">
              <ChampsConditions value={conditions} onChange={setConditions} disabled={isSaving} partie="conditions" />
            </div>
          </section>

          {/* ── Vol et passagers ── */}
          <section className="border-t border-slate-200 px-6 py-5">
            {titreSection('Vol et passagers')}
            <div className="grid grid-cols-2 gap-x-4 gap-y-3 md:grid-cols-3 xl:grid-cols-6">
              <ItineraireCascadeFields cascade={cascade} selectClassName={inputCls} readonlyClassName={readonlyCls}
                labelClassName={labelCls} itineraireWrapperClassName="md:col-span-2 xl:col-span-2" />

              <div>
                <label className={labelCls}>Aéroport départ · terminal {requis}</label>
                <ChampAeroportTerminal key={`dep-${cascade.itineraireId}`} options={cascade.itineraireDetail?.aeroportsDepart ?? []}
                  id={form.aeroportDepartId} texte={form.aeroportDepart} terminal={form.terminalDepart} inputCls={inputCls} placeholder="TNR"
                  onChange={(v) => setForm((f) => ({ ...f, aeroportDepartId: v.id, aeroportDepart: v.texte, terminalDepart: v.terminal }))} />
              </div>
              <div>
                <label className={labelCls}>Aéroport arrivée · terminal {requis}</label>
                <ChampAeroportTerminal key={`arr-${cascade.itineraireId}`} options={cascade.itineraireDetail?.aeroportsArrivee ?? []}
                  id={form.aeroportArriveeId} texte={form.aeroportArrivee} terminal={form.terminalArrivee} inputCls={inputCls} placeholder="CDG"
                  onChange={(v) => setForm((f) => ({ ...f, aeroportArriveeId: v.id, aeroportArrivee: v.texte, terminalArrivee: v.terminal }))} />
              </div>

              {/* Repris de l'itinéraire : modifiables */}
              {champDuree('dureeVol', 'Durée vol')}
              <div>
                <label className={labelCls}>Escale</label>
                <ChampEscale id={form.aeroportEscaleId} texte={form.aeroportEscale} inputCls={inputCls}
                  onChange={(v) => setForm((f) => ({ ...f, aeroportEscaleId: v.id, aeroportEscale: v.texte, ...(v.id ? {} : { dureeEscale: '' }) }))} />
              </div>
              {champDuree('dureeEscale', 'Durée escale')}

              <div>
                <label className={labelCls}>N° vol {requis}</label>
                <input type="text" value={form.numeroVol} onChange={(e) => set('numeroVol', e.target.value)} placeholder="MD-003" className={inputCls} />
              </div>
              <div>
                <label className={labelCls}>Avion {requis}</label>
                <input type="text" value={form.avion} onChange={(e) => set('avion', e.target.value)} placeholder="Boeing 737" className={inputCls} />
              </div>
              <div>
                <label className={labelCls} title={villeDepart ? `Départ de ${villeDepart}` : undefined}>
                  Départ{villeDepart && <span className="normal-case tracking-normal text-slate-400"> · {villeDepart}</span>} {requis}
                </label>
                <input type="datetime-local" value={form.dateHeureDepart} onChange={(e) => set('dateHeureDepart', e.target.value)} className={inputCls} />
              </div>
              <div>
                <label className={labelCls} title={villeArrivee ? `Arrivée à ${villeArrivee}` : undefined}>
                  Arrivée{villeArrivee && <span className="normal-case tracking-normal text-slate-400"> · {villeArrivee}</span>} {requis}
                </label>
                <input type="datetime-local" value={form.dateHeureArrive} min={minArrivee(form.dateHeureDepart)}
                  onChange={(e) => set('dateHeureArrive', e.target.value)}
                  className={`${inputCls} ${ctrlDates.niveau === 'erreur' ? 'border-red-400 ring-2 ring-red-500/15' : ctrlDates.niveau === 'alerte' ? 'border-amber-400 ring-2 ring-amber-500/15' : ''}`} />
                {ctrlDates.niveau !== 'ok' && (
                  <p className={`mt-1 text-2xs ${ctrlDates.niveau === 'erreur' ? 'text-red-600' : 'text-amber-700'}`}>{ctrlDates.message}</p>
                )}
              </div>

              <div>
                <label className={labelCls}>Nb passagers</label>
                <input type="number" min="1" value={form.nombre} onChange={(e) => set('nombre', Number(e.target.value))} className={numberCls} />
              </div>
              <div>
                <label className={labelCls}>Classe</label>
                <select value={form.classe} onChange={(e) => set('classe', e.target.value)} className={inputCls}>
                  {OPTIONS_CLASSE_VOL.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
                </select>
              </div>
              <div>
                <label className={labelCls}>Type passager</label>
                <select value={form.typePassager} onChange={(e) => set('typePassager', e.target.value)} className={inputCls}>
                  <option value="ADULTE">Adulte</option>
                  <option value="ENFANT">Enfant</option>
                  <option value="BEBE">Bébé</option>
                </select>
              </div>
            </div>
          </section>

          {/* ── Retour ── */}
          <section className="border-t border-slate-200 px-6 py-5">
            <label className="flex cursor-pointer items-center gap-2">
              <input type="checkbox" checked={avecRetour} onChange={(e) => setAvecRetour(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-indigo-600" />
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-800">Avec retour</span>
              <span className="text-xs text-slate-400">Le prix saisi ci-dessous couvre l'aller-retour</span>
            </label>
            {avecRetour && (
              <div className="mt-3">
                <ChampsRetour value={saisieRetour} onChange={setSaisieRetour} disabled={isSaving}
                  finAller={form.dateHeureArrive || form.dateHeureDepart || null}
                  trajet={{ villeDepart: villeArrivee, villeArrivee: villeDepart, villeDepartId: form.destinationId, villeArriveeId: form.departId }} />
              </div>
            )}
          </section>

          {/* ── Tarifs ── */}
          <section className="border-t border-slate-200 px-6 py-5">
            {titreSection('Tarifs', <>Prix d'achat compagnie, par passager · vente client = achat × {fmtNombre(facteur)} + taxe</>)}
            <div className="grid grid-cols-2 gap-x-4 gap-y-3 md:grid-cols-3 xl:grid-cols-6">
              <div>
                <label className={labelCls}>Devise</label>
                <select value={form.devise} onChange={(e) => {
                  // Nouvelle devise : son taux paramétré est proposé (l'ancien ne vaut plus rien)
                  const t = tauxDefaut.parametre(e.target.value);
                  setForm((prev) => ({ ...prev, devise: e.target.value, ...(t ? { tauxEchange: t } : {}) }));
                }} className={inputCls}>
                  {tauxDefaut.codes.map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
              </div>
              <div>
                <label className={labelCls}>Taux de change {requis}</label>
                <input type="number" value={form.tauxEchange} onChange={(e) => set('tauxEchange', Number(e.target.value))} className={numberCls} />
                <AideTauxParDefaut devise={form.devise} taux={form.tauxEchange} onReprendre={(t) => set('tauxEchange', t)} />
              </div>
              <div>
                <label className={labelCls}>PU billet Cie {requis}</label>
                <input type="number" step="0.01" value={form.puBilletCompagnieDevise} onChange={(e) => set('puBilletCompagnieDevise', Number(e.target.value))} className={numberCls} placeholder="0.00" />
                <p className={aideCls}>{fmtAriary(puBilletAriary)} Ar</p>
              </div>
              <div>
                <label className={labelCls}>PU service Cie</label>
                <input type="number" step="0.01" value={form.puServiceCompagnieDevise} onChange={(e) => set('puServiceCompagnieDevise', Number(e.target.value))} className={numberCls} placeholder="0.00" />
                <p className={aideCls}>{fmtAriary(puServiceAriary)} Ar</p>
              </div>
              <div className="md:col-span-2">
                <div className="mb-1 flex items-center justify-between gap-2">
                  <span className={`${labelCls} mb-0`}>Taxe</span>
                  <div role="radiogroup" aria-label="Saisie de la taxe" className="inline-flex rounded-md bg-slate-100 p-0.5 text-2xs font-medium">
                    {([['POURCENTAGE', 'En %'], ['MONTANT', `En ${form.devise} / billet`]] as const).map(([mode, label]) => (
                      <button key={mode} type="button" role="radio" aria-checked={form.modeSaisieTaxe === mode}
                        onClick={() => set('modeSaisieTaxe', mode)}
                        className={`rounded px-2 py-0.5 ${form.modeSaisieTaxe === mode ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}>
                        {label}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="relative">
                  {form.modeSaisieTaxe === 'POURCENTAGE' ? (
                    <input type="number" step="0.01" value={form.tauxTaxe} onChange={(e) => set('tauxTaxe', Number(e.target.value))}
                      aria-label="Taux de taxe en %" className={`${numberCls} pr-10`} placeholder="0.00" />
                  ) : (
                    <input type="number" step="0.01" value={form.montantTaxeDevise} onChange={(e) => set('montantTaxeDevise', Number(e.target.value))}
                      aria-label="Montant de taxe pour un billet" className={`${numberCls} pr-12`} placeholder="0.00" />
                  )}
                  <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs text-slate-400">
                    {form.modeSaisieTaxe === 'POURCENTAGE' ? '%' : form.devise}
                  </span>
                </div>
                <p className={aideCls}>
                  {form.modeSaisieTaxe === 'POURCENTAGE'
                    ? <>Taxe de la ligne : {fmtDevise(montantTaxeDevise)} {form.devise} · {fmtAriary(montantTaxeAriary)} Ar</>
                    : <>Soit {fmtNombre(tauxTaxe)} % · taxe de la ligne : {fmtDevise(montantTaxeDevise)} {form.devise} · {fmtAriary(montantTaxeAriary)} Ar</>}
                </p>
              </div>
            </div>

            {/* Détail des montants */}
            <div className="mt-5 overflow-x-auto rounded-lg border border-slate-200">
              <table className="w-full text-sm">
                <thead className="border-b border-slate-200 bg-slate-50/80">
                  <tr>
                    <th className={`${thCls} text-left`}>Montants · {form.nombre || 1} pax</th>
                    <th className={`${thCls} text-right`}>Compagnie {form.devise}</th>
                    <th className={`${thCls} text-right`}>Compagnie Ar</th>
                    <th className={`${thCls} text-right`}>Client TTC {form.devise}</th>
                    <th className={`${thCls} text-right`}>Client TTC Ar</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {lignesMontants.map((l) => (
                    <tr key={l.label}>
                      <td className="px-3 py-2 text-slate-700">{l.label}</td>
                      <td className={`${tdNum} text-slate-600`}>{fmtDevise(l.cieDevise)}</td>
                      <td className={`${tdNum} text-slate-500`}>{fmtAriary(l.cieAr)}</td>
                      <td className={`${tdNum} text-slate-900`}>{fmtDevise(l.clientDevise)}</td>
                      <td className={`${tdNum} text-slate-700`}>{fmtAriary(l.clientAr)}</td>
                    </tr>
                  ))}
                  <tr className="bg-slate-50/70 font-semibold">
                    <td className="px-3 py-2 text-slate-900">Total</td>
                    <td className={`${tdNum} text-slate-700`}>{fmtDevise(mtBilletCieDevise + mtServiceCieDevise + mtPenaliteCieDevise)}</td>
                    <td className={`${tdNum} text-slate-600`}>{fmtAriary(mtBilletCieAriary + mtServiceCieAriary + mtPenaliteCieAriary)}</td>
                    <td className={`${tdNum} text-slate-900`}>{fmtDevise(totalClientDevise)}</td>
                    <td className={`${tdNum} text-slate-900`}>{fmtAriary(montantClientTTC)}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </section>

          {/* ── Commission (connue une fois le prix saisi) et limite de crédit, côte à côte ── */}
          <section className="border-t border-slate-200 px-6 py-5">
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              <div>
                {titreSection('Commission', 'Proposée par la grille selon le prix ; l’appliquée la reprend et reste modifiable')}
                <ChampsConditions value={conditions} onChange={setConditions} disabled={isSaving} proposee={apercuProposee} partie="commission" />
                <dl className="mt-3 grid grid-cols-2 gap-4 rounded-lg bg-slate-50 px-3 py-2.5"
                  title={`Aperçu au taux de ${fmtNombre(taux)} Ar. Les montants définitifs sont calculés par le serveur.`}>
                  {([
                    ['Commission', commissionEnDevise, commissionEnAriary, commissionEnDevise < 0 ? 'text-red-600' : 'text-emerald-700'],
                    ['Total client TTC', totalClientDevise, montantClientTTC, 'text-slate-900'],
                  ] as const).map(([label, devise, ariary, couleur]) => (
                    <div key={label}>
                      <dt className="text-2xs font-semibold uppercase tracking-wider text-slate-400">{label}</dt>
                      <dd className={`text-sm font-semibold tabular-nums ${couleur}`}>
                        {fmtDevise(devise)} <span className="text-xs font-normal text-slate-400">{form.devise}</span>
                        <span className="block text-2xs font-normal text-slate-400">{fmtAriary(ariary)} Ar</span>
                      </dd>
                    </div>
                  ))}
                </dl>
              </div>
              {credit && (
                <div>
                  {titreSection('Limite de crédit')}
                  <ApercuCreditLigne etat={credit} montant={montantClientTTC} />
                </div>
              )}
            </div>
          </section>

          {/* ── Services spécifiques ── */}
          {servicesDisponibles.length > 0 && (
            <section className="border-t border-slate-200 px-6 py-5">
              {titreSection('Services spécifiques')}
              <div className="flex flex-wrap gap-2">
                {servicesDisponibles.map((svc, idx) => {
                  const current = serviceValues[idx];
                  if (!current) return null;
                  const isBoolean =
                    svc.type === 'SPECIFIQUE' ||
                    (svc.type === 'SERVICE' &&
                      !svc.libelle.toLowerCase().includes('bagage') &&
                      !svc.libelle.toLowerCase().includes('supplément'));
                  const maj = (valeur: string) => {
                    const newVals = [...serviceValues];
                    newVals[idx] = { ...newVals[idx], valeur };
                    setServiceValues(newVals);
                  };
                  return isBoolean ? (
                    <label key={svc.id} className={`inline-flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-medium ${current.valeur === 'true' ? 'border-indigo-300 bg-indigo-50 text-indigo-700' : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300'}`}>
                      <input type="checkbox" checked={current.valeur === 'true'} onChange={(e) => maj(e.target.checked ? 'true' : 'false')}
                        className="h-3.5 w-3.5 rounded border-slate-300 text-indigo-600" />
                      {svc.libelle}
                    </label>
                  ) : (
                    <label key={svc.id} className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-1 text-xs font-medium text-slate-600">
                      {svc.libelle}
                      <input type="text" value={current.valeur ?? ''} onChange={(e) => maj(e.target.value)}
                        placeholder={svc.libelle.includes('Bagage') ? 'ex. 23Kg' : 'valeur'}
                        className={`h-7 w-24 rounded-md border border-slate-300 px-2 text-xs ${focusCls}`} />
                    </label>
                  );
                })}
              </div>
            </section>
          )}

        </div>

        {/* ── Pied : rappel des totaux et actions (la limite de crédit est dans la section Commission) ── */}
        <footer className="flex shrink-0 flex-wrap items-center gap-x-6 gap-y-2 border-t border-slate-200 bg-slate-50/60 px-6 py-2.5">
          <p className="text-xs text-slate-500 tabular-nums">
            Commission <span className={`font-semibold ${commissionEnDevise < 0 ? 'text-red-600' : 'text-emerald-700'}`}>{fmtDevise(commissionEnDevise)} {form.devise}</span>
            <span className="mx-2 text-slate-300">·</span>
            Total client TTC <span className="font-semibold text-slate-900">{fmtDevise(totalClientDevise)} {form.devise}</span>
            <span className="ml-1 text-slate-400">({fmtAriary(montantClientTTC)} Ar)</span>
          </p>
          <div className="ml-auto flex gap-2">
            <Button variant="secondary" onClick={onClose} disabled={isSaving}>Annuler</Button>
            <Button onClick={handleSubmit} disabled={isSaving}
              icon={isSaving
                ? <span className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
                : <FiSave size={15} />}>
              {isSaving ? 'Enregistrement…' : 'Enregistrer la ligne'}
            </Button>
          </div>
        </footer>
      </div>
    </div>
  );
}
