// src/components/modals/ReprogrammationModal.tsx
// Reprogrammation d'une ligne billet en 3 étapes : Modification → Prix & frais → Récapitulatif.
// Contrat API : FRONTEND_PROMPT_REPROGRAMMATION_FRAIS.md. Les montants Ariary sont calculés ici
// (devise × taux, arrondi à l'entier) et envoyés tels quels : le backend ne recalcule rien.
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import {
  FiX, FiAlertTriangle, FiCheck, FiTrash2, FiChevronDown, FiArrowRight, FiPlus,
} from 'react-icons/fi';
import { useDispatch, useSelector } from 'react-redux';
import type { AppDispatch, RootState } from '../../app/store';
import { fetchClientBeneficiaireInfos } from '../../app/portail_client/clientBeneficiaireInfosSlice';
import type {
  ALaChargeDe,
  BilletLigne,
  FraisReprogrammationPayload,
  ReprogrammationPayload,
  ServiceSpecifique,
  TypeFraisReprogrammation,
} from '../../app/front_office/billetSlice';
import { fetchRaisonsAnnulation } from '../../app/front_office/parametre_ticketing/raisonAnnulationSlice';
import { selectServicesByType, type ServicePreference } from '../../app/front_office/parametre_ticketing/serviceSpecifiqueSlice';
import { toast } from '../Toast/toast';
import Button from '../ui/Button';
import { useEscapeKey } from '../../hooks/useEscapeKey';
import { OPTIONS_CLASSE_VOL } from '../../app/front_office/classeVol';
import { fetchServicesByType } from '../../app/front_office/parametre_ticketing/serviceSpecifiqueSlice';
import ChampsServicesLigne, { serviceChoisi } from '../ChampsServicesLigne';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (payload: ReprogrammationPayload) => void;
  ligne: BilletLigne | null | undefined;
  loading?: boolean;
  serviceById: Map<string, ServiceSpecifique>;
  /** Commission appliquée du billet (%) : aperçu de la commission et du prix de vente des frais */
  commissionPct?: number;
  /** Ligne retour émise de l'aller modifié : modifiable dans la même fenêtre (2026-12-17_MODIFICATION_BILLET_EMIS_ALLER_RETOUR_REPONSE) */
  ligneRetour?: BilletLigne | null;
}

const OPTIONS_PASSAGER = [
  { value: 'ADULTE', label: 'Adulte' }, { value: 'JEUNE', label: 'Jeune' }, { value: 'ENFANT', label: 'Enfant' }, { value: 'BEBE', label: 'Bébé' },
];
const libellePassager = (v?: string | null) => OPTIONS_PASSAGER.find((o) => o.value === v)?.label ?? v ?? '—';
const servicesDe = (l?: BilletLigne | null) =>
  (l?.prospectionLigne?.serviceProspectionLigne ?? []).map((s) => ({ serviceSpecifiqueId: s.serviceSpecifiqueId, valeur: s.valeur }));
const cleServices = (v: { serviceSpecifiqueId: string; valeur: string }[]) =>
  v.filter((x) => serviceChoisi(x.valeur)).map((x) => `${x.serviceSpecifiqueId}=${x.valeur}`).sort().join('|');

/** Sections de la fenêtre (repliées au départ, sauf le motif) */
type CleSection = 'motif' | 'vol' | 'classe' | 'services' | 'retour' | 'passagers' | 'frais';

interface Passager {
  beneficiaireId: string;
  infoId: string;
  nomComplet: string;
  typeDoc?: string;
  referenceDoc?: string;
}

interface FraisSaisie {
  montant: string;               // saisie brute en devise ('' = pas de frais)
  aLaChargeDe: ALaChargeDe | null;
}

const CLASSES = OPTIONS_CLASSE_VOL;
const classeRank = (c?: string | null) => CLASSES.findIndex((x) => x.value === c);
const classeLabel = (c?: string | null) => CLASSES.find((x) => x.value === c)?.label || c || '—';

const FRAIS_LABELS: Record<TypeFraisReprogrammation, { label: string; aide: string }> = {
  HAUSSE_BILLET: { label: 'Hausse du prix du billet', aide: 'Différence entre le prix du billet initial et le prix actuel' },
  COMMISSION: { label: 'Commission', aide: 'Anciennes données : calculée automatiquement désormais' },
  SERVICE: { label: 'Frais de service', aide: 'Frais de service liés à la modification' },
  PENALITE: { label: 'Pénalité', aide: 'Pénalité appliquée par la compagnie' },
  SURCLASSEMENT: { label: 'Surclassement', aide: 'Différence de prix vers la classe supérieure' },
};
// La commission n'est plus saisie : calculée sur la hausse, le surclassement, le service et la pénalité
// (BACKEND_COMMISSION_PENALITE_MODIFICATION.md) ; jamais sur un frais à la charge de l'agence
const FRAIS_ORDER: TypeFraisReprogrammation[] = ['HAUSSE_BILLET', 'SURCLASSEMENT', 'SERVICE', 'PENALITE'];
const AVEC_COMMISSION: TypeFraisReprogrammation[] = ['HAUSSE_BILLET', 'SURCLASSEMENT', 'SERVICE', 'PENALITE'];
const round2 = (n: number) => Math.round(n * 100) / 100;


// Valeur d'un <input type="datetime-local"> en heure LOCALE (toISOString() décalerait de l'offset UTC).
const toLocalInput = (iso?: string | null) => {
  if (!iso) return '';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};
const fmtDate = (local: string) =>
  local ? new Date(local).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' }) : '—';

const parseMontant = (s: string) => {
  const n = parseFloat(s.replace(',', '.'));
  return isNaN(n) ? 0 : n;
};
const toAriary = (devise: number, taux: number) => Math.round(devise * taux);
const fmtAr = (n: number) => `${n.toLocaleString('fr-FR')} Ar`;
const fmtDev = (n: number, devise: string) =>
  `${n.toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${devise}`;

// ─── Styles partagés ────────────────────────────────────────
const inputCls =
  'w-full h-10 px-3 text-sm text-slate-900 bg-white border border-slate-300 rounded-md ' +
  'placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 ' +
  'disabled:bg-slate-50 disabled:text-slate-500 transition';
const labelCls = 'block text-xs font-medium text-slate-600 mb-1.5';
const hintCls = 'text-xs text-slate-500 mt-1.5';
const readonlyCls =
  'flex h-10 items-center justify-between px-3 rounded-md bg-slate-50 border border-slate-200 text-sm text-slate-700 tabular-nums';
const Required = () => <span className="text-red-500">*</span>;

export default function ReprogrammationModal({
  isOpen,
  onClose,
  onSubmit,
  ligne,
  loading = false,
  serviceById, commissionPct = 0, ligneRetour = null }: Props) {
  const dispatch = useDispatch<AppDispatch>();

  const beneficiaires = useSelector(
    (state: RootState) => state.clientFactures.current?.beneficiaires || []
  );
  const { list: infosList, loadingList: infosLoading } = useSelector(
    (state: RootState) => state.clientBeneficiaireInfos
  );
  const { items: raisons, loading: raisonsLoading } = useSelector(
    (state: RootState) => state.raisonAnnulation
  );
  const servicesStore = useSelector(selectServicesByType('TICKET'));

  const pl = ligne?.prospectionLigne;
  const devise = ligne?.devise || pl?.devise || 'EUR';

  // Valeurs d'origine (pour signaler ce qui change)
  const origine = useMemo(
    () => ({
      classe: pl?.classe || 'ECONOMIE',
      depart: toLocalInput(pl?.dateHeureDepart),
      arrive: toLocalInput(pl?.dateHeureArrive),
      typePassager: pl?.typePassager || '',
      numeroVol: pl?.numeroVol || '',
      avion: pl?.avion || '',
    }),
    [pl]
  );
  // Retour d'un aller-retour : modifié avec l'aller (facultatif)
  const rpl = ligneRetour?.prospectionLigne;
  const origineRetour = useMemo(() => ({
    classe: rpl?.classe || 'ECONOMIE',
    depart: toLocalInput(rpl?.dateHeureDepart),
    arrive: toLocalInput(rpl?.dateHeureArrive),
    typePassager: rpl?.typePassager || '',
    numeroVol: rpl?.numeroVol || '',
    avion: rpl?.avion || '',
  }), [rpl]);
  const [retourModifie, setRetourModifie] = useState(false);
  const [retour, setRetour] = useState(origineRetour);
  const [servicesRetour, setServicesRetour] = useState(() => servicesDe(ligneRetour));
  const setR = (k: keyof typeof origineRetour, v: string) => setRetour((r) => ({ ...r, [k]: v }));
  const [typePassager, setTypePassager] = useState(origine.typePassager);
  const [numeroVol, setNumeroVol] = useState(origine.numeroVol);
  const [avion, setAvion] = useState(origine.avion);

  const [ouvertes, setOuvertes] = useState<Set<CleSection>>(() => new Set<CleSection>(['motif']));
  const basculer = (c: CleSection) => setOuvertes((prev) => {
    const n = new Set(prev);
    if (n.has(c)) n.delete(c); else n.add(c);
    return n;
  });
  const ouvrir = (c: CleSection) => setOuvertes((prev) => new Set(prev).add(c));

  // ─── Étape 1 : modification ───────────────────────────────
  const [raisonAnnulationId, setRaisonAnnulationId] = useState('');
  const [conditionModif, setConditionModif] = useState('');
  const [dateHeureDepart, setDateHeureDepart] = useState(origine.depart);
  const [dateHeureArrive, setDateHeureArrive] = useState(origine.arrive);
  const [classe, setClasse] = useState(origine.classe);
  const [services, setServices] = useState<{ serviceSpecifiqueId: string; valeur: string }[]>(
    pl?.serviceProspectionLigne?.map((s) => ({ serviceSpecifiqueId: s.serviceSpecifiqueId, valeur: s.valeur })) || []
  );
  // Pré-sélection des passagers déjà liés à la ligne (la modal est remontée à chaque ouverture)
  const [selectedPassagers, setSelectedPassagers] = useState<Passager[]>(() =>
    (ligne?.billet || []).map((b) => {
      const info = b.clientbeneficiaireInfo;
      return {
        beneficiaireId: info.clientbeneficiaireId,
        infoId: info.id,
        nomComplet: `${info.prenom || ''} ${info.nom || ''}`.trim() || 'Passager inconnu',
        typeDoc: info.typeDoc,
        referenceDoc: info.referenceDoc,
      };
    })
  );
  // Préférences modifiées dans la modal, par passager. Un passager absent de cette map garde
  // les préférences déjà enregistrées sur son billet (voir getPrefs).
  const [prefParPassager, setPrefParPassager] = useState<Record<string, string[]>>({});
  const [currentBeneficiaireId, setCurrentBeneficiaireId] = useState('');
  const [currentInfoId, setCurrentInfoId] = useState('');

  // ─── Étape 2 : prix & frais ───────────────────────────────
  const [tauxChange, setTauxChange] = useState<string>(
    String(ligne?.resaTauxEchange || pl?.tauxEchange || '')
  );
  // FRONTEND_PROMPT_LIGNE_MODIFIEE_FRAIS.md : la ligne modifiée GARDE le prix et le taux de la ligne remplacée.
  // Tout supplément (dont le surclassement) passe par les frais. Les PU ne sont plus envoyés (400 PRIX_LIGNE_MODIFIEE).
  const ancienPuBillet = Number(ligne?.puResaBilletCompagnieDevise) || 0;
  const ancienPuService = Number(ligne?.puResaServiceCompagnieDevise) || 0;
  const [frais, setFrais] = useState<Record<TypeFraisReprogrammation, FraisSaisie>>({
    HAUSSE_BILLET: { montant: '', aLaChargeDe: null },
    COMMISSION: { montant: '', aLaChargeDe: null },
    SERVICE: { montant: '', aLaChargeDe: null },
    PENALITE: { montant: '', aLaChargeDe: null },
    SURCLASSEMENT: { montant: '', aLaChargeDe: null },
  });

  useEffect(() => {
    if (isOpen) dispatch(fetchRaisonsAnnulation());
  }, [isOpen, dispatch]);
  // Liste des services (ajout d'un service, comme en prospection)
  useEffect(() => {
    if (isOpen && servicesStore.length === 0) dispatch(fetchServicesByType('TICKET'));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, dispatch]);

  useEffect(() => {
    if (currentBeneficiaireId) dispatch(fetchClientBeneficiaireInfos(currentBeneficiaireId));
  }, [currentBeneficiaireId, dispatch]);

  // Fermeture avec Échap (bloquée pendant l'enregistrement)
  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !loading) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, loading, onClose]);

  // ─── Valeurs dérivées ─────────────────────────────────────
  const taux = parseMontant(tauxChange);
  const nbPassagers = selectedPassagers.length;
  const estSurclassement = classeRank(classe) > classeRank(origine.classe);
  const fraisVisibles = FRAIS_ORDER.filter((t) => t !== 'SURCLASSEMENT' || estSurclassement);

  const changements = {
    dates: dateHeureDepart !== origine.depart || dateHeureArrive !== origine.arrive,
    classe: classe !== origine.classe || typePassager !== origine.typePassager,
    vol: numeroVol !== origine.numeroVol || avion !== origine.avion,
  };
  const retourChange = !!ligneRetour && retourModifie && (
    (Object.keys(origineRetour) as (keyof typeof origineRetour)[]).some((k) => retour[k] !== origineRetour[k])
    || cleServices(servicesRetour) !== cleServices(servicesDe(ligneRetour)));

  // Services choisis dans la fenêtre (préférences des passagers, résumé)
  const servicesActifs = services
    .filter((s) => serviceChoisi(s.valeur))
    .map((s) => ({
      id: s.serviceSpecifiqueId,
      serviceSpecifiqueId: s.serviceSpecifiqueId,
      serviceSpecifique: { libelle: servicesStore.find((x) => x.id === s.serviceSpecifiqueId)?.libelle ?? serviceById.get(s.serviceSpecifiqueId)?.libelle ?? '—' },
      valeur: s.valeur,
    }));
  const servicesOrigine = (pl?.serviceProspectionLigne || []).map((x) => `${x.serviceSpecifiqueId}=${x.valeur}`).sort().join('|');
  const servicesChanges = services.map((x) => `${x.serviceSpecifiqueId}=${x.valeur}`).sort().join('|') !== servicesOrigine;

  // Le billet stocke les préférences en libellés ("Chien", "Chat") alors que l'API attend des ids :
  // on retrouve les ids parmi les préférences des services actifs de la ligne. Calculé à l'affichage
  // (et non à l'ouverture) pour fonctionner même si les services sont chargés après.
  const prefsInitiales = (infoId: string): string[] => {
    const libelles = ligne?.billet?.find((b) => b.clientbeneficiaireInfoId === infoId)?.servicePreference || [];
    if (libelles.length === 0) return [];
    return servicesActifs
      .flatMap((sa) => servicesStore.find((s) => s.id === sa.serviceSpecifiqueId)?.servicePreference || [])
      .filter((pref) => libelles.includes(pref.preference))
      .map((pref) => pref.id);
  };
  const getPrefs = (infoId: string) => prefParPassager[infoId] ?? prefsInitiales(infoId);

  // Tous les frais sont saisis, y compris le surclassement (différence de prix vers la classe supérieure)
  const montantFrais = (t: TypeFraisReprogrammation) => parseMontant(frais[t].montant);

  // Montants saisis = prix d'ACHAT ; montantAriary n'est plus envoyé (calculé par le backend)
  const fraisPayload: FraisReprogrammationPayload[] = fraisVisibles
    .filter((t) => montantFrais(t) > 0)
    .map((t) => ({ typeFrais: t, montantDevise: montantFrais(t), aLaChargeDe: frais[t].aLaChargeDe as ALaChargeDe }));

  // Aperçu (même calcul que le backend) : commission = achat × % (hausse, surclassement, service, pénalité),
  // vente = achat + commission ; frais AGENCE non refacturé (commission 0, vente 0)
  const pct = Number(commissionPct) || 0;
  const apercuFrais = (t: TypeFraisReprogrammation, charge: ALaChargeDe | null) => {
    const achat = montantFrais(t);
    const agence = charge === 'AGENCE';
    const commission = !agence && AVEC_COMMISSION.includes(t) ? round2(achat * pct / 100) : 0;
    const vente = agence ? 0 : round2(achat + commission);
    return { achat, commission, vente };
  };
  const apercu = fraisPayload.map((f) => ({ ...f, ...apercuFrais(f.typeFrais, f.aLaChargeDe) }));
  const totaux = apercu.reduce((t, f) => ({ achat: t.achat + f.achat, commission: t.commission + f.commission, vente: t.vente + f.vente }), { achat: 0, commission: 0, vente: 0 });
  const totalClientAr = toAriary(totaux.vente, taux);
  const totalAgenceAr = toAriary(apercu.filter((f) => f.aLaChargeDe === 'AGENCE').reduce((s, f) => s + f.achat, 0), taux);


  // ─── Contrôles par étape ──────────────────────────────────
  const erreursEtape1 = (): string[] => {
    const e: string[] = [];
    if (!numeroVol.trim() || !avion.trim()) e.push('Le n° de vol et l\'appareil sont obligatoires.');
    if (retourChange) {
      if (!retour.numeroVol.trim() || !retour.avion.trim()) e.push('Retour : n° de vol et appareil obligatoires.');
      if (!retour.depart || !retour.arrive || new Date(retour.arrive) <= new Date(retour.depart)) e.push('Retour : l\'arrivée doit être après le départ.');
      else if (dateHeureArrive && new Date(retour.depart) < new Date(dateHeureArrive)) e.push('Retour : il ne peut pas partir avant l\'arrivée de l\'aller.');
    }
    if (!conditionModif.trim()) e.push('La condition de modification est obligatoire.');
    if (nbPassagers === 0) e.push('Au moins un passager est requis.');
    if (!classe) e.push('La classe est obligatoire.');
    if (!dateHeureDepart || isNaN(new Date(dateHeureDepart).getTime())) e.push('Date de départ invalide.');
    if (!dateHeureArrive || isNaN(new Date(dateHeureArrive).getTime())) e.push("Date d'arrivée invalide.");
    if (dateHeureDepart && dateHeureArrive && new Date(dateHeureArrive) <= new Date(dateHeureDepart)) {
      e.push("L'arrivée doit être après le départ.");
    }
    return e;
  };

  const erreursEtape2 = (): string[] => {
    const e: string[] = [];
    if (!(taux > 0)) e.push('Le taux de change des frais doit être supérieur à 0.');
    fraisVisibles.forEach((t) => {
      const m = montantFrais(t);
      if (m < 0) e.push(`${FRAIS_LABELS[t].label} : montant négatif.`);
      if (m > 0 && !frais[t].aLaChargeDe) e.push(`${FRAIS_LABELS[t].label} : choisir « À la charge de ».`);
    });
    return e;
  };

  const buildPayload = (): ReprogrammationPayload => ({
    id: ligne!.id,
    conditionModif: conditionModif.trim(),
    raisonAnnulationId: raisonAnnulationId || null,
    resaTauxEchange: taux,            // taux des frais (taux du jour de la modification)
    classe,
    // Champs du vol : envoyés seulement s'ils changent (absents = repris de la ligne remplacée)
    ...(typePassager && typePassager !== origine.typePassager ? { typePassager } : {}),
    ...(numeroVol.trim() !== origine.numeroVol ? { numeroVol: numeroVol.trim() } : {}),
    ...(avion.trim() !== origine.avion ? { avion: avion.trim() } : {}),
    // Retour modifié avec l'aller : seulement ce qui change
    ...(retourChange ? { retour: {
      ...(retour.depart !== origineRetour.depart ? { dateHeureDepart: new Date(retour.depart).toISOString() } : {}),
      ...(retour.arrive !== origineRetour.arrive ? { dateHeureArrive: new Date(retour.arrive).toISOString() } : {}),
      ...(retour.classe !== origineRetour.classe ? { classe: retour.classe } : {}),
      ...(retour.typePassager !== origineRetour.typePassager ? { typePassager: retour.typePassager } : {}),
      ...(retour.numeroVol.trim() !== origineRetour.numeroVol ? { numeroVol: retour.numeroVol.trim() } : {}),
      ...(retour.avion.trim() !== origineRetour.avion ? { avion: retour.avion.trim() } : {}),
      ...(cleServices(servicesRetour) !== cleServices(servicesDe(ligneRetour)) ? { services: servicesRetour } : {}),
    } } : {}),
    dateHeureDepart: new Date(dateHeureDepart).toISOString(),
    dateHeureArrive: new Date(dateHeureArrive).toISOString(),
    passagers: selectedPassagers.map((p) => ({
      clientbeneficiaireInfoId: p.infoId,
      clientBeneficiaireId: p.beneficiaireId,
      servicePreferenceIds: getPrefs(p.infoId),
    })),
    services: services.map((s) => ({ serviceSpecifiqueId: s.serviceSpecifiqueId, valeur: s.valeur })),
    // Prix et devise non envoyés : repris de la ligne remplacée par le backend
    frais: fraisPayload,
  });

  const handleConfirm = () => {
    const e1 = erreursEtape1();
    const e2 = erreursEtape2();
    if (e1.length || e2.length) {
      // Ouvre les sections en défaut
      if (e1.some((m) => m.includes('condition'))) ouvrir('motif');
      if (e1.some((m) => m.includes('passager'))) ouvrir('passagers');
      if (e1.some((m) => m.includes('ate') || m.includes('arrivée'))) ouvrir('vol');
      if (e2.length) ouvrir('frais');
      if (e1.some((m) => m.startsWith('Retour'))) ouvrir('retour');
      if (e1.some((m) => m.includes('appareil'))) ouvrir('vol');
      toast.error([...e1, ...e2].join('\n'));
      return;
    }
    onSubmit(buildPayload());
  };

  useEscapeKey(isOpen, onClose);

  if (!isOpen) return null;
  if (!ligne) {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
        <div className="w-full max-w-sm rounded-lg bg-white p-6 text-center shadow-xl">
          <div className="mx-auto mb-3 flex h-10 w-10 items-center justify-center rounded-full bg-red-50">
            <FiAlertTriangle className="text-red-600" size={20} />
          </div>
          <p className="text-sm font-semibold text-slate-900">Ligne indisponible</p>
          <p className="mt-1 mb-5 text-sm text-slate-500">La ligne à reprogrammer n'a pas pu être chargée.</p>
          <Button variant="secondary" onClick={onClose}>Fermer</Button>
        </div>
      </div>
    );
  }

  // ─── Passagers ────────────────────────────────────────────
  const selectedInfoDetails = infosList.find((info) => info.id === currentInfoId);

  const addPassager = () => {
    const beneficiaire = beneficiaires.find((b) => b.clientBeneficiaireId === currentBeneficiaireId);
    const info = infosList.find((i) => i.id === currentInfoId);
    if (!beneficiaire || !info) {
      toast.warning('Veuillez sélectionner un bénéficiaire ET son document');
      return;
    }
    if (selectedPassagers.some((p) => p.infoId === currentInfoId)) {
      toast.warning('Ce document est déjà sélectionné');
      return;
    }
    setSelectedPassagers((prev) => [
      ...prev,
      {
        beneficiaireId: currentBeneficiaireId,
        infoId: currentInfoId,
        nomComplet: `${info.prenom || ''} ${info.nom || ''}`.trim() || beneficiaire.clientBeneficiaire.libelle,
        typeDoc: info.typeDoc,
        referenceDoc: info.referenceDoc,
      },
    ]);
    setPrefParPassager((prev) => ({ ...prev, [currentInfoId]: [] }));
    setCurrentBeneficiaireId('');
    setCurrentInfoId('');
  };

  const removePassager = (infoId: string) => {
    setSelectedPassagers((prev) => prev.filter((p) => p.infoId !== infoId));
    setPrefParPassager((prev) => {
      const next = { ...prev };
      delete next[infoId];
      return next;
    });
  };

  const setFraisField = (t: TypeFraisReprogrammation, patch: Partial<FraisSaisie>) =>
    setFrais((prev) => ({ ...prev, [t]: { ...prev[t], ...patch } }));

  // ─── Rendu ────────────────────────────────────────────────
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !loading) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="reprog-modal-title"
        className="flex w-full max-w-6xl max-h-[92vh] flex-col overflow-hidden rounded-xl bg-white shadow-2xl ring-1 ring-slate-900/5"
      >
        {/* Header */}
        <div className="border-b border-slate-200 px-6 py-3.5">
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0">
              <h2 id="reprog-modal-title" className="text-base font-semibold text-slate-900">
                Modifier la ligne {ligne.referenceLine}
              </h2>
              <p className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
                {[pl?.fournisseur?.libelle, pl?.numeroVol, pl?.itineraire, classeLabel(origine.classe), `Départ ${fmtDate(origine.depart)}`, `${nbPassagers} pax`]
                  .filter(Boolean).map((t) => (
                    <span key={t as string} className="rounded-md bg-slate-100 px-2 py-0.5 font-medium text-slate-600">{t}</span>
                  ))}
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              disabled={loading}
              aria-label="Fermer"
              className="-mr-2 rounded-md p-2 text-slate-400 transition hover:bg-slate-100 hover:text-slate-600 disabled:opacity-50"
            >
              <FiX size={20} />
            </button>
          </div>

        </div>

        {/* Body */}
        <div className="grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-[1fr_320px]">
          <div className="min-h-0 space-y-2.5 overflow-y-auto bg-slate-50/70 px-6 py-4">
              <Section cle="motif" title="Motif" ouvertes={ouvertes} onBasculer={basculer}
                resume={conditionModif.trim() ? conditionModif.trim() : 'Condition de modification à saisir'}
                badge={!conditionModif.trim() ? <span className="rounded-full bg-red-50 px-2 py-0.5 text-2xs font-medium text-red-600">Obligatoire</span> : null}>
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  <div>
                    <label htmlFor="reprog-raison" className={labelCls}>Raison</label>
                    {raisonsLoading ? (
                      <div className={`${readonlyCls} text-slate-400`}>Chargement…</div>
                    ) : (
                      <select
                        id="reprog-raison"
                        value={raisonAnnulationId}
                        onChange={(e) => setRaisonAnnulationId(e.target.value)}
                        className={inputCls}
                      >
                        <option value="">Aucune</option>
                        {raisons
                          .filter((r) => r.statut === 'ACTIF')
                          .map((r) => (
                            <option key={r.id} value={r.id}>{r.libelle}</option>
                          ))}
                      </select>
                    )}
                  </div>
                  <div>
                    <label htmlFor="reprog-condition" className={labelCls}>
                      Condition de modification <Required />
                    </label>
                    <input
                      id="reprog-condition"
                      type="text"
                      value={conditionModif}
                      onChange={(e) => setConditionModif(e.target.value)}
                      className={inputCls}
                      placeholder="Ex : changement horaire à la demande du client"
                    />
                  </div>
                </div>
              </Section>

              <Section cle="vol" title={ligneRetour ? 'Vol aller' : 'Vol & dates'} ouvertes={ouvertes} onBasculer={basculer} badge={<ChangeBadge changed={changements.dates || changements.vol} />}
                resume={`${numeroVol || '—'} · ${fmtDate(dateHeureDepart)} → ${fmtDate(dateHeureArrive)}`}>
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  <div>
                    <label htmlFor="reprog-vol" className={labelCls}>N° de vol <Required /></label>
                    <input id="reprog-vol" type="text" value={numeroVol} onChange={(e) => setNumeroVol(e.target.value)} className={inputCls} maxLength={20} />
                    {numeroVol !== origine.numeroVol && <p className={hintCls}>Actuel : {origine.numeroVol || '—'}</p>}
                  </div>
                  <div>
                    <label htmlFor="reprog-avion" className={labelCls}>Appareil <Required /></label>
                    <input id="reprog-avion" type="text" value={avion} onChange={(e) => setAvion(e.target.value)} className={inputCls} maxLength={60} />
                    {avion !== origine.avion && <p className={hintCls}>Actuel : {origine.avion || '—'}</p>}
                  </div>
                  <div>
                    <label htmlFor="reprog-depart" className={labelCls}>
                      Départ <Required />
                    </label>
                    <input
                      id="reprog-depart"
                      type="datetime-local"
                      value={dateHeureDepart}
                      onChange={(e) => setDateHeureDepart(e.target.value)}
                      className={inputCls}
                    />
                    <p className={hintCls}>Actuel : {fmtDate(origine.depart)}</p>
                  </div>
                  <div>
                    <label htmlFor="reprog-arrive" className={labelCls}>
                      Arrivée <Required />
                    </label>
                    <input
                      id="reprog-arrive"
                      type="datetime-local"
                      value={dateHeureArrive}
                      onChange={(e) => setDateHeureArrive(e.target.value)}
                      className={inputCls}
                    />
                    <p className={hintCls}>Actuel : {fmtDate(origine.arrive)}</p>
                  </div>
                </div>
              </Section>

              <Section cle="classe" title="Classe & passager" ouvertes={ouvertes} onBasculer={basculer} badge={<ChangeBadge changed={changements.classe} />}
                resume={`${classeLabel(classe)} · ${libellePassager(typePassager)}`}>
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <div>
                  <label htmlFor="reprog-classe" className={labelCls}>
                    Classe <Required />
                  </label>
                  <select
                    id="reprog-classe"
                    value={classe}
                    onChange={(e) => setClasse(e.target.value)}
                    className={inputCls}
                  >
                    {CLASSES.map((c) => (
                      <option key={c.value} value={c.value}>{c.label}</option>
                    ))}
                  </select>
                  <p className={hintCls}>Actuelle : {classeLabel(origine.classe)}</p>
                  {estSurclassement && (
                    <Notice>La différence de prix se saisit en frais de surclassement (section « Prix & frais »).</Notice>
                  )}
                </div>
                <div>
                  <label htmlFor="reprog-type-pax" className={labelCls}>Type de passager</label>
                  <select id="reprog-type-pax" value={typePassager} onChange={(e) => setTypePassager(e.target.value)} className={inputCls}>
                    {typePassager && !OPTIONS_PASSAGER.some((o) => o.value === typePassager) && <option value={typePassager}>{typePassager}</option>}
                    {OPTIONS_PASSAGER.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                  </select>
                  <p className={hintCls}>Actuel : {libellePassager(origine.typePassager)} · doit correspondre aux passagers</p>
                </div>
                </div>
              </Section>

              <Section cle="services" title="Services" ouvertes={ouvertes} onBasculer={basculer} badge={<ChangeBadge changed={servicesChanges} />}
                resume={servicesActifs.length ? servicesActifs.map((x) => x.serviceSpecifique.libelle).join(', ') : 'Aucun service'}>
                <ChampsServicesLigne
                  services={servicesStore}
                  valeurs={services}
                  onChange={setServices}
                  disabled={loading}
                />
              </Section>

              {ligneRetour && (
                <Section cle="retour" title="Vol retour" ouvertes={ouvertes} onBasculer={basculer}
                  badge={retourChange ? <ChangeBadge changed /> : null}
                  resume={retourModifie ? `${retour.numeroVol || '—'} · ${fmtDate(retour.depart)} · ${classeLabel(retour.classe)}` : `${ligneRetour.referenceLine} · inchangé, relié au nouvel aller`}>
                  <label className="mb-3 flex cursor-pointer items-center gap-2 text-sm text-slate-700">
                    <input type="checkbox" checked={retourModifie} onChange={(e) => setRetourModifie(e.target.checked)} className="h-4 w-4 accent-indigo-600" />
                    Modifier aussi le retour {ligneRetour.referenceLine}
                  </label>
                  {retourModifie ? (
                    <div className="space-y-4">
                      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                        <div>
                          <label className={labelCls}>Départ retour <Required /></label>
                          <input type="datetime-local" value={retour.depart} min={dateHeureArrive || undefined} onChange={(e) => setR('depart', e.target.value)} className={inputCls} />
                          <p className={hintCls}>Actuel : {fmtDate(origineRetour.depart)}</p>
                        </div>
                        <div>
                          <label className={labelCls}>Arrivée retour <Required /></label>
                          <input type="datetime-local" value={retour.arrive} onChange={(e) => setR('arrive', e.target.value)} className={inputCls} />
                          <p className={hintCls}>Actuelle : {fmtDate(origineRetour.arrive)}</p>
                        </div>
                        <div>
                          <label className={labelCls}>N° de vol retour <Required /></label>
                          <input type="text" value={retour.numeroVol} maxLength={20} onChange={(e) => setR('numeroVol', e.target.value)} className={inputCls} />
                        </div>
                        <div>
                          <label className={labelCls}>Appareil retour <Required /></label>
                          <input type="text" value={retour.avion} maxLength={60} onChange={(e) => setR('avion', e.target.value)} className={inputCls} />
                        </div>
                        <div>
                          <label className={labelCls}>Classe du retour</label>
                          <select value={retour.classe} onChange={(e) => setR('classe', e.target.value)} className={inputCls}>
                            {CLASSES.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
                          </select>
                          {retour.classe !== classe && <p className={hintCls}>Différente de l'aller</p>}
                        </div>
                        <div>
                          <label className={labelCls}>Type de passager du retour</label>
                          <select value={retour.typePassager} onChange={(e) => setR('typePassager', e.target.value)} className={inputCls}>
                            {retour.typePassager && !OPTIONS_PASSAGER.some((o) => o.value === retour.typePassager) && <option value={retour.typePassager}>{retour.typePassager}</option>}
                            {OPTIONS_PASSAGER.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                          </select>
                        </div>
                      </div>
                      <div>
                        <p className={labelCls}>Services du retour</p>
                        <ChampsServicesLigne services={servicesStore} valeurs={servicesRetour} onChange={setServicesRetour} disabled={loading} />
                      </div>
                      <p className="text-xs text-slate-500">Passagers repris de l'aller ; un seul jeu de frais, sur l'aller.</p>
                    </div>
                  ) : (
                    <p className="text-xs text-slate-500">Le retour garde ses dates, sa classe et ses services ; il est relié à la nouvelle ligne aller.</p>
                  )}
                </Section>
              )}

              <Section cle="passagers" title="Passagers" ouvertes={ouvertes} onBasculer={basculer}
                badge={<CountBadge>{nbPassagers}</CountBadge>}
                resume={selectedPassagers.map((p) => p.nomComplet).join(', ') || 'Aucun passager'}
              >
                <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
                  {/* Ajout */}
                  <div className="space-y-3">
                    <div>
                      <label htmlFor="reprog-benef" className={labelCls}>Bénéficiaire</label>
                      <select
                        id="reprog-benef"
                        value={currentBeneficiaireId}
                        onChange={(e) => {
                          setCurrentBeneficiaireId(e.target.value);
                          setCurrentInfoId('');
                        }}
                        className={inputCls}
                      >
                        <option value="">Choisir un bénéficiaire</option>
                        {beneficiaires.map((b) => (
                          <option key={b.clientBeneficiaireId} value={b.clientBeneficiaireId}>
                            {b.clientBeneficiaire.libelle} • {b.clientBeneficiaire.code}
                          </option>
                        ))}
                      </select>
                    </div>

                    {currentBeneficiaireId && (
                      <div>
                        <label htmlFor="reprog-doc" className={labelCls}>Document</label>
                        {infosLoading ? (
                          <div className={`${readonlyCls} text-slate-400`}>Chargement…</div>
                        ) : (
                          <select
                            id="reprog-doc"
                            value={currentInfoId}
                            onChange={(e) => setCurrentInfoId(e.target.value)}
                            className={inputCls}
                          >
                            <option value="">Choisir un document</option>
                            {infosList
                              // Un OCI n'est pas un document de voyage : refusé par le backend (DOCUMENT_NON_VOYAGE)
                              .filter((info) => (!info.clientType || info.clientType === typePassager) && info.typeDoc !== 'OCI')
                              .map((info) => (
                                <option key={info.id} value={info.id}>
                                  {info.prenom} {info.nom} • {info.typeDoc} {info.referenceDoc}
                                </option>
                              ))}
                          </select>
                        )}
                      </div>
                    )}

                    {selectedInfoDetails && (
                      <div className="rounded-md border border-slate-200 bg-slate-50 p-3 text-sm">
                        <p className="font-medium text-slate-900">
                          {selectedInfoDetails.prenom} {selectedInfoDetails.nom}
                        </p>
                        <p className="text-slate-500">
                          {selectedInfoDetails.typeDoc} {selectedInfoDetails.referenceDoc} · {selectedInfoDetails.nationalite}
                        </p>
                        {selectedInfoDetails.dateValiditeDoc && (() => {
                          const expire = new Date(selectedInfoDetails.dateValiditeDoc) < new Date();
                          return (
                            <p className={`mt-1 text-xs font-medium ${expire ? 'text-red-600' : 'text-emerald-700'}`}>
                              {expire ? 'Document expiré le ' : "Valide jusqu'au "}
                              {new Date(selectedInfoDetails.dateValiditeDoc).toLocaleDateString('fr-FR')}
                            </p>
                          );
                        })()}
                      </div>
                    )}

                    <Button
                      type="button"
                      variant="secondary"
                      onClick={addPassager}
                      disabled={!currentBeneficiaireId || !currentInfoId}
                      icon={<FiPlus />}
                      className="w-full justify-center"
                    >
                      Ajouter le passager
                    </Button>
                  </div>

                  {/* Liste */}
                  <div>
                    {nbPassagers === 0 ? (
                      <div className="flex h-full min-h-[8rem] items-center justify-center rounded-md border border-dashed border-slate-300 text-sm text-slate-400">
                        Aucun passager sélectionné
                      </div>
                    ) : (
                      <ul className="max-h-64 divide-y divide-slate-100 overflow-y-auto rounded-md border border-slate-200">
                        {selectedPassagers.map((p, idx) => (
                          <li key={p.infoId} className="flex items-center justify-between gap-3 px-3 py-2.5">
                            <div className="flex min-w-0 items-center gap-3">
                              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-slate-100 text-xs font-semibold text-slate-600">
                                {idx + 1}
                              </span>
                              <div className="min-w-0">
                                <p className="truncate text-sm font-medium text-slate-900">{p.nomComplet}</p>
                                <p className="truncate text-xs text-slate-500">
                                  {p.typeDoc} {p.referenceDoc ? `· ${p.referenceDoc}` : ''}
                                </p>
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => removePassager(p.infoId)}
                              aria-label={`Retirer ${p.nomComplet}`}
                              className="shrink-0 rounded p-1.5 text-slate-400 transition hover:bg-red-50 hover:text-red-600"
                            >
                              <FiTrash2 size={15} />
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </div>

                {/* Préférences de services par passager */}
                {nbPassagers > 0 && servicesActifs.length > 0 && (
                  <div className="mt-6 border-t border-slate-100 pt-5">
                    <p className="mb-3 text-sm font-semibold text-slate-900">Préférences de services</p>
                    <div className="divide-y divide-slate-100 rounded-md border border-slate-200">
                      {selectedPassagers.map((passager) => {
                        const prefsPassager = getPrefs(passager.infoId);
                        return (
                          <div key={passager.infoId} className="p-3">
                            <p className="mb-2 text-sm font-medium text-slate-800">{passager.nomComplet}</p>
                            <div className="space-y-2">
                              {servicesActifs.map((serviceActif) => {
                                const serviceStore = servicesStore.find((s) => s.id === serviceActif.serviceSpecifiqueId);
                                const prefsDisponibles: ServicePreference[] = serviceStore?.servicePreference || [];
                                if (prefsDisponibles.length === 0) return null;
                                return (
                                  <div key={serviceActif.id} className="flex flex-wrap items-center gap-1.5">
                                    <span className="w-32 shrink-0 text-xs text-slate-500">
                                      {serviceStore?.libelle || serviceActif.serviceSpecifique?.libelle || '—'}
                                    </span>
                                    {prefsDisponibles.map((pref) => {
                                      const isSelected = prefsPassager.includes(pref.id);
                                      return (
                                        <button
                                          key={pref.id}
                                          type="button"
                                          aria-pressed={isSelected}
                                          onClick={() =>
                                            setPrefParPassager((prev) => ({
                                              ...prev,
                                              [passager.infoId]: isSelected
                                                ? prefsPassager.filter((id) => id !== pref.id)
                                                : [...prefsPassager, pref.id],
                                            }))
                                          }
                                          className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-medium transition ${
                                            isSelected
                                              ? 'border-indigo-200 bg-indigo-50 text-indigo-700'
                                              : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300'
                                          }`}
                                        >
                                          {isSelected && <FiCheck size={12} strokeWidth={3} />}
                                          {pref.preference}
                                        </button>
                                      );
                                    })}
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </Section>
              <Section cle="frais" title="Prix & frais" ouvertes={ouvertes} onBasculer={basculer}
                badge={fraisPayload.length ? <CountBadge>{fraisPayload.length} frais</CountBadge> : null}
                resume={fraisPayload.length ? `${fmtAr(totalClientAr)} à payer par le client` : 'Prix inchangé, sans frais'}>
                <div className="mb-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm">
                  <span className="text-slate-600">
                    <span className="font-medium text-slate-900">Inchangé</span> — repris de la ligne {ligne.referenceLine}
                  </span>
                  <span className="tabular-nums text-slate-500">
                    PU billet {fmtDev(ancienPuBillet, devise)} · PU service {fmtDev(ancienPuService, devise)}
                  </span>
                </div>
                <p className={hintCls}>Ce que le client paie en plus (surclassement, pénalité, service, commission) se saisit dans les frais ci-dessous.</p>
              
                <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:gap-4">
                  <div className="w-full sm:w-56">
                    <label htmlFor="reprog-taux" className={labelCls}>
                      1 {devise} en Ariary <Required />
                    </label>
                    <div className="relative">
                      <input
                        id="reprog-taux"
                        type="number"
                        min="0"
                        step="0.01"
                        value={tauxChange}
                        onChange={(e) => setTauxChange(e.target.value)}
                        className={`${inputCls} pr-10 tabular-nums`}
                      />
                      <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs text-slate-400">Ar</span>
                    </div>
                  </div>
                  <p className="text-xs text-slate-500 sm:pb-3">Taux du jour de la modification, utilisé pour les frais en Ariary. La ligne garde le taux de la ligne remplacée.</p>
                </div>
              </div>
                <p className="mb-3 text-xs text-slate-500">
                  Saisir le <span className="font-medium text-slate-700">prix d'achat</span> (ce que la compagnie facture). La commission
                  ({pct.toLocaleString('fr-FR')} %, sauf sur la pénalité) et le prix de vente sont calculés. Laisser vide si le frais ne s'applique pas.
                </p>
                <div className="overflow-hidden rounded-md border border-slate-200">
                  {/* En-tête des colonnes (desktop) */}
                  <div className="hidden grid-cols-[1.3fr_1fr_1.1fr_auto] gap-3 border-b border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-500 md:grid">
                    <span>Type</span>
                    <span>Prix d'achat ({devise})</span>
                    <span>Commission · vente</span>
                    <span className="w-[9.5rem]">À la charge de</span>
                  </div>
                  <div className="divide-y divide-slate-100">
                    {fraisVisibles.map((t) => {
                      const m = montantFrais(t);
                      return (
                        <div
                          key={t}
                          className="grid grid-cols-1 items-center gap-3 px-3 py-3 md:grid-cols-[1.3fr_1fr_1.1fr_auto]"
                        >
                          <div>
                            <p className="text-sm font-medium text-slate-800">{FRAIS_LABELS[t].label}</p>
                            <p className="text-xs text-slate-400">
                              {t === 'SURCLASSEMENT'
                                ? `Différence de prix vers la classe ${classeLabel(classe)}, pour ${nbPassagers} passager${nbPassagers > 1 ? 's' : ''}`
                                : FRAIS_LABELS[t].aide}
                            </p>
                          </div>
                            <div className="relative">
                              <input
                                type="number"
                                min="0"
                                step="0.01"
                                value={frais[t].montant}
                                onChange={(e) => setFraisField(t, { montant: e.target.value })}
                                className={`${inputCls} pr-12 tabular-nums`}
                                placeholder="0,00"
                                aria-label={`${FRAIS_LABELS[t].label} en ${devise}`}
                              />
                              <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs text-slate-400">
                                {devise}
                              </span>
                            </div>
                          <div className="text-xs tabular-nums text-slate-600">
                            {m > 0 ? (() => {
                              const a = apercuFrais(t, frais[t].aLaChargeDe);
                              return (
                                <>
                                  <p>
                                    {frais[t].aLaChargeDe === 'AGENCE'
                                      ? <span className="text-slate-400">Non refacturé : sans commission</span>
                                      : AVEC_COMMISSION.includes(t)
                                        ? <>Com. {pct.toLocaleString('fr-FR')} % : <span className="text-slate-800">{fmtDev(a.commission, devise)}</span></>
                                        : <span className="text-slate-400">Sans commission</span>}
                                  </p>
                                  <p className="font-semibold text-slate-900">
                                    Vente {fmtDev(a.vente, devise)} <span className="font-normal text-slate-400">· {fmtAr(toAriary(a.vente, taux))}</span>
                                  </p>
                                  {frais[t].aLaChargeDe === 'AGENCE' && <p className="text-amber-700">Non refacturé (agence)</p>}
                                </>
                              );
                            })() : <span className="text-slate-300">—</span>}
                          </div>
                          <ChargeToggle
                            value={frais[t].aLaChargeDe}
                            disabled={!(m > 0)}
                            missing={m > 0 && !frais[t].aLaChargeDe}
                            onChange={(v) => setFraisField(t, { aLaChargeDe: v })}
                          />
                        </div>
                      );
                    })}
                  </div>
                </div>
                {!estSurclassement && (
                  <p className={hintCls}>
                    Le surclassement n'apparaît que si une classe supérieure est choisie (section « Classe »).
                  </p>
                )}

              </Section>
          </div>

          {/* Récapitulatif, toujours visible */}
          <aside className="min-h-0 space-y-4 overflow-y-auto border-t border-slate-200 bg-white px-5 py-4 lg:border-l lg:border-t-0">
            <div>
              <p className="mb-2 text-2xs font-semibold uppercase tracking-wider text-slate-400">Ce qui change</p>
              <dl className="divide-y divide-slate-100 text-xs">
                <RecapRow label="Départ" avant={fmtDate(origine.depart)} apres={fmtDate(dateHeureDepart)} />
                <RecapRow label="Arrivée" avant={fmtDate(origine.arrive)} apres={fmtDate(dateHeureArrive)} />
                <RecapRow label="Classe" avant={classeLabel(origine.classe)} apres={classeLabel(classe)} />
                {typePassager !== origine.typePassager && <RecapRow label="Passager" avant={libellePassager(origine.typePassager)} apres={libellePassager(typePassager)} />}
                {changements.vol && <RecapRow label="Vol" avant={`${origine.numeroVol} · ${origine.avion}`} apres={`${numeroVol} · ${avion}`} />}
                {retourChange && <RecapLine label="Retour"><span className="text-indigo-700">{retour.numeroVol} · {fmtDate(retour.depart)} · {classeLabel(retour.classe)}</span></RecapLine>}
                <RecapLine label="Services">{servicesChanges ? <span className="text-indigo-700">Modifiés</span> : <span className="font-normal text-slate-400">Inchangés</span>}</RecapLine>
                <RecapLine label="Passagers">{selectedPassagers.map((p) => p.nomComplet).join(', ') || '—'}</RecapLine>
              </dl>
            </div>
            <div>
              <p className="mb-2 text-2xs font-semibold uppercase tracking-wider text-slate-400">Frais</p>
              {apercu.length === 0 ? (
                <p className="text-xs text-slate-500">Aucun frais : prix du billet inchangé.</p>
              ) : (
                <ul className="space-y-1.5 text-xs">
                  {apercu.map((f) => (
                    <li key={f.typeFrais} className="flex items-center justify-between gap-2">
                      <span className="text-slate-600">{FRAIS_LABELS[f.typeFrais].label} <ChargeBadge value={f.aLaChargeDe} /></span>
                      <span className="tabular-nums font-medium text-slate-900">{fmtDev(f.vente, devise)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <div className="space-y-2 border-t border-slate-100 pt-3">
              <div className="flex items-baseline justify-between">
                <span className="text-xs text-slate-500">À payer par le client</span>
                <span className="text-lg font-semibold tabular-nums text-slate-900">{fmtAr(totalClientAr)}</span>
              </div>
              {totalAgenceAr > 0 && (
                <div className="flex items-baseline justify-between">
                  <span className="text-xs text-slate-500">Coût agence</span>
                  <span className="text-sm font-semibold tabular-nums text-amber-700">{fmtAr(totalAgenceAr)}</span>
                </div>
              )}
              <p className="text-2xs text-slate-400">Taux des frais : 1 {devise} = {taux.toLocaleString('fr-FR')} Ar</p>
            </div>
          </aside>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-3 border-t border-slate-200 bg-white px-6 py-3">
          <Button variant="ghost" onClick={onClose} disabled={loading}>Annuler</Button>
          <Button
            onClick={handleConfirm}
            disabled={loading}
            icon={
              loading ? (
                <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />
              ) : (
                <FiCheck />
              )
            }
          >
            {loading ? 'Enregistrement…' : 'Enregistrer la modification'}
          </Button>
        </div>
      </div>
    </div>
  );
}

// ─── Sous-composants ────────────────────────────────────────

function Section({
  cle,
  title,
  badge,
  resume,
  ouvertes,
  onBasculer,
  children,
}: {
  cle: CleSection;
  title: string;
  badge?: ReactNode;
  /** Résumé affiché quand la section est repliée */
  resume?: ReactNode;
  ouvertes: Set<CleSection>;
  onBasculer: (c: CleSection) => void;
  children: ReactNode;
}) {
  const open = ouvertes.has(cle);
  return (
    <section className={`rounded-lg border bg-white transition-colors ${open ? 'border-slate-300 shadow-sm' : 'border-slate-200'}`}>
      <button
        type="button"
        onClick={() => onBasculer(cle)}
        aria-expanded={open}
        className="flex w-full items-center gap-3 rounded-lg px-4 py-2.5 text-left hover:bg-slate-50/70"
      >
        <span className="w-28 shrink-0 text-sm font-semibold text-slate-900">{title}</span>
        {!open && resume && <span className="min-w-0 flex-1 truncate text-xs text-slate-500">{resume}</span>}
        <span className="ml-auto flex shrink-0 items-center gap-2">
          {badge}
          <FiChevronDown className={`text-slate-400 transition-transform ${open ? 'rotate-180' : ''}`} />
        </span>
      </button>
      {open && <div className="border-t border-slate-100 px-4 py-4">{children}</div>}
    </section>
  );
}

function ChangeBadge({ changed }: { changed: boolean }) {
  return changed ? (
    <span className="rounded-full bg-indigo-50 px-2 py-0.5 text-xs font-medium text-indigo-700">Modifié</span>
  ) : null;
}

function CountBadge({ children }: { children: ReactNode }) {
  return <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600">{children}</span>;
}

function Notice({ children, tone = 'info' }: { children: ReactNode; tone?: 'info' | 'warning' }) {
  const cls =
    tone === 'warning'
      ? 'border-amber-200 bg-amber-50 text-amber-800'
      : 'border-indigo-100 bg-indigo-50 text-indigo-800';
  return <p className={`mt-2 rounded-md border px-3 py-2 text-xs ${cls}`}>{children}</p>;
}

// Contrôle segmenté Client / Agence
function ChargeToggle({
  value,
  disabled,
  missing,
  onChange,
}: {
  value: ALaChargeDe | null;
  disabled: boolean;
  missing: boolean;
  onChange: (v: ALaChargeDe) => void;
}) {
  const opts: { v: ALaChargeDe; label: string }[] = [
    { v: 'CLIENT', label: 'Client' },
    { v: 'AGENCE', label: 'Agence' },
  ];
  return (
    <div role="radiogroup" aria-label="À la charge de" className={`flex w-[9.5rem] flex-col gap-1 ${disabled ? 'opacity-40' : ''}`}>
      <div className={`grid grid-cols-2 gap-1 rounded-lg p-0.5 ${missing ? 'ring-2 ring-red-300' : ''}`}>
        {opts.map((o) => {
          const checked = value === o.v;
          return (
            <button
              key={o.v}
              type="button"
              role="radio"
              aria-checked={checked}
              disabled={disabled}
              onClick={() => onChange(o.v)}
              className={`inline-flex h-8 items-center justify-center gap-1 rounded-md border text-xs font-medium transition disabled:cursor-not-allowed ${
                checked
                  ? 'border-emerald-600 bg-emerald-600 text-white shadow-sm'
                  : 'border-slate-200 bg-white text-slate-600 hover:border-emerald-300 hover:bg-emerald-50 hover:text-emerald-800'
              }`}
            >
              {checked && <FiCheck size={12} strokeWidth={3} aria-hidden="true" />}
              {o.label}
            </button>
          );
        })}
      </div>
      {missing && <p className="text-2xs font-medium text-red-600">Choisir qui paie</p>}
    </div>
  );
}

function ChargeBadge({ value }: { value: ALaChargeDe }) {
  return value === 'CLIENT' ? (
    <span className="rounded-full bg-indigo-50 px-2 py-0.5 text-xs font-medium text-indigo-700">Client</span>
  ) : (
    <span className="rounded-full bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-700">Agence</span>
  );
}

function RecapLine({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[4.5rem_1fr] gap-2 py-1.5">
      <dt className="text-slate-500">{label}</dt>
      <dd className="font-medium text-slate-800">{children}</dd>
    </div>
  );
}

function RecapRow({ label, avant, apres }: { label: string; avant: string; apres: string }) {
  const changed = avant !== apres;
  return (
    <RecapLine label={label}>
      {changed ? (
        <span className="flex flex-wrap items-center gap-2">
          <span className="font-normal text-slate-400 line-through">{avant}</span>
          <FiArrowRight className="text-slate-400" size={14} />
          <span className="text-indigo-700">{apres}</span>
        </span>
      ) : (
        <span>
          {apres} <span className="text-xs font-normal text-slate-400">(inchangé)</span>
        </span>
      )}
    </RecapLine>
  );
}
