// Appliquer un package dans une entête de prospection — FRONTEND_PROMPT_PACKAGE_BILLET_LOT3.md §1 à §3
// Le vol est saisi une fois (recopié sur chaque ligne billet) ; chaque article retenu a sa quantité, son prix
// d'achat et son % de commission (initialisé avec celui de l'entête, modifiable par ligne) ; vente et TOTAL calculés.
import { valeurInitialeService } from '../../../../../components/ChampsServicesLigne';
import ChampsServicesLigne from '../../../../../components/ChampsServicesLigne';
import NouvelleDeviseRapide from '../../../../../components/tauxChange/NouvelleDeviseRapide';
import ChampsConditionsTarifaires from './ChampsConditionsTarifaires';
import { conditionsTarifairesVides, validerConditionsTarifaires, versPayloadConditionsTarifaires, type ConditionsTarifaires } from './conditionsTarifaires';
import { Fragment, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { FiChevronDown, FiChevronRight, FiRotateCcw, FiX } from 'react-icons/fi';
import { AlertTriangle, PackageOpen } from 'lucide-react';
import type { AppDispatch, RootState } from '../../../../../app/store';
import { fetchPackages, CLASSES_VOL, TYPES_PASSAGER, type Package, type PackageArticle } from '../../../../../app/front_office/parametre_ticketing/packageSlice';
import { appliquerPackage, type ArticleAppliquePayload, type ErreurPackage } from '../../../../../app/front_office/prospectionsLignesSlice';
import type { TypeArticlePackage } from '../../../../../app/front_office/packageTypes';
import type { ServiceSpecifique } from '../../../../../app/front_office/parametre_ticketing/serviceSpecifiqueSlice';
import ItineraireCascadeFields from '../../../../../components/ItineraireCascadeFields';
import { useItineraireCascade } from '../../../../../hooks/useItineraireCascade';
import { useEscapeKey } from '../../../../../hooks/useEscapeKey';
import { toast } from '../../../../../components/Toast/toast';
import Button from '../../../../../components/ui/Button';
import { fmtAriary, fmtDevise, fmtNombre } from '../../../../../utils/format';
import { controlerDatesVol, minArrivee, validerDatesVol } from './datesVol';
import { calculerApercuPackage, lirePrix, prixAEnvoyer, type ArticleSaisi } from './calculPackage';
import ChampsConditions from './ChampsConditions';
import { commissionApercu, conditionsVides, validerConditions, versPayloadConditions, type ConditionsLigne } from './conditionsLigne';
import { aeroportsVides, aUneEscale, ChampAeroportTerminal, ChampChangementAvion, ChampEscale, defautsItineraire, versPayloadAeroports } from './AeroportsLigne';
import { libelleClasse } from '../../../../../app/front_office/classeVol';
import { useTauxParDefaut } from '../../../../../app/front_office/tauxChange/useTauxParDefaut';
import AideTauxParDefaut from '../../../../../components/tauxChange/AideTauxParDefaut';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  /** Prestation ticketing du dossier (refonte : plus d'en-tête) */
  prestationId: string;
  servicesDisponibles: ServiceSpecifique[];
}

interface SaisieArticle {
  retenu: boolean;
  quantite: number;
  prixAchat: string;
  /** % de commission de l'article (texte saisi) ; initialisé avec le % de l'entête */
  commissionPct: string;
  classe: string;
  typePassager: string;
  services: { serviceSpecifiqueId: string; valeur: string }[];
}

const VOL_INITIAL = {
  numeroVol: '',
  avion: '',
  dateHeureDepart: '',
  dateHeureArrive: '',
  dureeVol: '',
  dureeEscale: '',
  ...aeroportsVides(),
  devise: 'EUR',
  tauxEchange: 4900,
};

const LIBELLE_TYPE: Record<TypeArticlePackage, string> = { BILLET: 'Billet', SERVICE: 'Service', TOTAL: 'Prix total' };
const PASTILLE_TYPE: Record<TypeArticlePackage, string> = { BILLET: 'bg-sky-500', SERVICE: 'bg-amber-500', TOTAL: 'bg-indigo-500' };


// Durées au format « XhYY » (ex. « 2h40 »), comme la saisie d'une ligne
const parseDuree = (str: string) => {
  const m = String(str || '').match(/(\d+)\s*h\s*(\d*)/i);
  return { h: m ? Number(m[1]) || 0 : 0, m: m ? Number(m[2]) || 0 : 0 };
};
const formatDuree = (h: number, m: number) =>
  `${Math.min(99, Math.max(0, Math.floor(h || 0)))}h${String(Math.min(59, Math.max(0, Math.floor(m || 0)))).padStart(2, '0')}`;
const toDureeInt = (raw: string, max: number) => {
  const d = raw.replace(/\D/g, '').slice(0, 2);
  return d === '' ? 0 : Math.min(max, parseInt(d, 10));
};

const saisieInitiale = (a: PackageArticle, services: ServiceSpecifique[], commissionPct: number): SaisieArticle => ({
  retenu: true,
  quantite: a.quantiteParDefaut || 1,
  prixAchat: '',
  commissionPct: String(commissionPct),
  classe: a.classeParDefaut || 'ECONOMIE',
  typePassager: a.typePassagerParDefaut || 'ADULTE',
  services: services.map((s) => ({ serviceSpecifiqueId: s.id, valeur: valeurInitialeService(s) })),
});

export default function AppliquerPackageModal({ isOpen, onClose, prestationId, servicesDisponibles }: Props) {
  const dispatch = useDispatch<AppDispatch>();
  const creditClient = useSelector((s: RootState) => s.dossierCommun.currentClientFactureId?.clientfacture?.creditdefault as string | undefined);
  // Compagnie, type de vol, crédit + % par défaut des articles (la commission d'un package reste par article)
  const [conditions, setConditions] = useState<ConditionsLigne>(conditionsVides());
  const commissionPct = commissionApercu(conditions);
  const { items: packages, loading: loadingPackages } = useSelector((s: RootState) => s.package);
  const packagesActifs = useMemo(() => packages.filter((p) => p.actif), [packages]);

  const cascade = useItineraireCascade();
  const [packageId, setPackageId] = useState('');
  // Taux proposé : paramètre « Devises et taux » (2026-12-14_TAUX_CHANGE_PAR_DEFAUT)
  const taux = useTauxParDefaut();
  const volInitial = () => ({ ...VOL_INITIAL, tauxEchange: taux.propose(VOL_INITIAL.devise) });
  const [vol, setVol] = useState(volInitial);
  const [saisies, setSaisies] = useState<Record<string, SaisieArticle>>({});
  const [servicesOuverts, setServicesOuverts] = useState<string | null>(null);
  const [erreursArticles, setErreursArticles] = useState<string[]>([]);
  const [isSaving, setIsSaving] = useState(false);
  const [conditionsTarifaires, setConditionsTarifaires] = useState<ConditionsTarifaires>(conditionsTarifairesVides());

  const pkg: Package | undefined = packagesActifs.find((p) => p.id === packageId);

  // Ouverture : on recharge les packages (un package a pu être créé ou désactivé entre-temps)
  useEffect(() => {
    if (!isOpen) return;
    dispatch(fetchPackages());
    setPackageId('');
    setVol(volInitial());
    setSaisies({});
    setServicesOuverts(null);
    setErreursArticles([]);
    setIsSaving(false);
    setConditions(conditionsVides(creditClient));
    setConditionsTarifaires(conditionsTarifairesVides());
    cascade.reset();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  // Un seul package actif : présélectionné
  useEffect(() => {
    if (isOpen && !packageId && packagesActifs.length === 1) choisirPackage(packagesActifs[0].id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, packagesActifs.length]);

  const choisirPackage = (id: string) => {
    setPackageId(id);
    setErreursArticles([]);
    setServicesOuverts(null);
    const p = packagesActifs.find((x) => x.id === id);
    setSaisies(Object.fromEntries((p?.articles ?? []).map((a) => [a.id, saisieInitiale(a, servicesDisponibles, commissionPct)])));
  };

  const setV = (field: keyof typeof VOL_INITIAL, value: string | number) => setVol((prev) => ({ ...prev, [field]: value }));

  // Itinéraire choisi : aéroports (pré-sélectionnés s'il n'y en a qu'un), terminal, durée de vol, escale
  useEffect(() => {
    setVol((prev) => ({ ...prev, ...defautsItineraire(cascade.itineraireDetail) }));
  }, [cascade.itineraireDetail]);
  const setA = (id: string, patch: Partial<SaisieArticle>) => {
    setSaisies((prev) => ({ ...prev, [id]: { ...prev[id], ...patch } }));
    setErreursArticles([]);
  };

  const articles = pkg?.articles ?? [];
  const retenus: ArticleSaisi[] = articles
    .filter((a) => saisies[a.id]?.retenu)
    .map((a) => ({
      id: a.id,
      type: a.type,
      libelle: a.libelle,
      quantite: a.type === 'TOTAL' ? 1 : saisies[a.id].quantite,
      prixAchat: lirePrix(saisies[a.id].prixAchat),
      commissionPct: lirePrix(saisies[a.id].commissionPct) ?? 0,
    }));
  const apercu = calculerApercuPackage(retenus, vol.tauxEchange);
  const ctrlDates = controlerDatesVol(vol.dateHeureDepart, vol.dateHeureArrive);
  const manquants = new Set([...apercu.prixAchatManquants, ...apercu.ventesNegatives, ...erreursArticles]);

  const handleSubmit = async () => {
    if (!pkg) { toast.error('Choisissez un package'); return; }
    const departId = cascade.villeDepartId;
    const destinationId = cascade.selectedItineraire?.villeArriveeId ?? '';
    if (!departId || !destinationId) { toast.error('Veuillez sélectionner un itinéraire complet (départ → arrivée)'); return; }
    if (!vol.numeroVol.trim() || !vol.dateHeureDepart) { toast.error('Veuillez remplir : numéro vol et date de départ'); return; }
    if (!validerDatesVol(vol.dateHeureDepart, vol.dateHeureArrive, (m) => toast.error(m))) return;
    if (!Number(vol.tauxEchange) || Number(vol.tauxEchange) <= 0) { toast.error('Le taux de change doit être supérieur à 0'); return; }
    if (apercu.billetManquant) { toast.error('Gardez au moins un billet dans le package'); return; }
    const sansClasse = articles.filter((a) => a.type === 'BILLET' && saisies[a.id]?.retenu && !saisies[a.id].classe);
    if (sansClasse.length) { toast.error(`Classe obligatoire : ${sansClasse.map((a) => a.libelle).join(', ')}`); return; }
    if (apercu.prixAchatManquants.length) {
      toast.error(`Prix d'achat obligatoire (0 accepté) : ${apercu.prixAchatManquants.join(', ')}`);
      return;
    }
    if (apercu.ventesNegatives.length) {
      toast.error(`Prix de vente négatif (% de commission en dessous de −100 %) : ${apercu.ventesNegatives.join(', ')}`);
      return;
    }

    if (!validerConditions(conditions, (m) => toast.error(m))) return;
    if (!validerConditionsTarifaires(conditionsTarifaires, (m) => toast.error(m))) return;

    const payloadArticles: ArticleAppliquePayload[] = retenus.map((r) => {
      const a = articles.find((x) => x.id === r.id)!;
      const s = saisies[r.id];
      // Achat unitaire + % de la ligne : le serveur calcule la vente (même formule que l'aperçu).
      // TOTAL : seul l'id est envoyé, le serveur fait la somme des autres articles.
      const prix = prixAEnvoyer(r);
      if (!prix) return { packageArticleId: r.id };
      const base: ArticleAppliquePayload = {
        packageArticleId: r.id,
        quantite: s.quantite || 1,
        prixAchat: prix.prixAchat,
        commissionPct: prix.commissionPct,
      };
      if (a.type !== 'BILLET') return base;
      return {
        ...base,
        classe: s.classe,
        typePassager: s.typePassager,
        services: s.services.map((sv) => ({ serviceSpecifiqueId: sv.serviceSpecifiqueId, valeur: sv.valeur.trim() || 'false' })),
      };
    });

    setIsSaving(true);
    try {
      const { fournisseurId, typeVol, credit, commissionAppliquer } = versPayloadConditions(conditions);
      await dispatch(appliquerPackage({
        prestationId,
        fournisseurId,
        typeVol,
        credit,
        ...(commissionAppliquer !== undefined ? { commissionAppliquer } : {}),
        packageId: pkg.id,
        departId,
        destinationId,
        numeroVol: vol.numeroVol.trim(),
        avion: vol.avion.trim() || null,
        itineraire: cascade.selectedItineraire?.libelle ?? null,
        dateHeureDepart: new Date(vol.dateHeureDepart).toISOString(),
        dateHeureArrive: vol.dateHeureArrive ? new Date(vol.dateHeureArrive).toISOString() : null,
        dureeVol: vol.dureeVol || null,
        dureeEscale: vol.dureeEscale || null,
        ...versPayloadAeroports(vol),
        devise: vol.devise,
        tauxEchange: Number(vol.tauxEchange),
        articles: payloadArticles,
        ...versPayloadConditionsTarifaires(conditionsTarifaires),
      })).unwrap();
      toast.success(`Package « ${pkg.libelle} » appliqué`);
      onClose();
    } catch (err) {
      const e = err as ErreurPackage;
      setErreursArticles(e?.articles ?? []);
      const liste = e?.articles?.length ? ` : ${e.articles.join(', ')}` : '';
      const message = e?.code === 'PRIX_ACHAT_REQUIS' ? `Prix d'achat obligatoire (0 accepté)${liste}`
        : e?.code === 'COMMISSION_INVALIDE' ? `Commission inférieure à −100 %${liste}`
        : e?.message || 'Erreur inconnue';
      toast.error(message, 'Package non appliqué');
    } finally {
      setIsSaving(false);
    }
  };

  useEscapeKey(isOpen && !isSaving, onClose);
  if (!isOpen) return null;

  const focusCls = 'focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20';
  const inputCls = `h-9 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400 ${focusCls}`;
  const readonlyCls = 'h-9 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 text-sm text-slate-500 cursor-not-allowed';
  const labelCls = 'mb-1 block text-2xs font-medium uppercase tracking-wide text-slate-500';
  const dureeCls = `h-9 w-11 rounded-lg border border-slate-300 bg-white px-2 text-right text-sm tabular-nums text-slate-900 ${focusCls}`;
  const cellInput = `h-8 w-24 rounded-md border border-slate-300 bg-white px-2 text-right text-sm tabular-nums disabled:bg-slate-50 ${focusCls}`;
  const cellSelect = `h-8 rounded-md border border-slate-300 bg-white px-2 text-sm disabled:bg-slate-50 ${focusCls}`;
  const thCls = 'px-3 py-2.5 text-left text-2xs font-semibold uppercase tracking-wider text-slate-400 whitespace-nowrap';
  const tdNum = 'px-3 py-2 text-right whitespace-nowrap tabular-nums';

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
        <input type="text" inputMode="numeric" maxLength={2} value={parseDuree(vol[field]).h} placeholder="0" aria-label={`${label} heures`}
          onChange={(e) => setV(field, formatDuree(toDureeInt(e.target.value, 99), parseDuree(vol[field]).m))} className={dureeCls} />
        h
        <input type="text" inputMode="numeric" maxLength={2} value={parseDuree(vol[field]).m} placeholder="0" aria-label={`${label} minutes`}
          onChange={(e) => setV(field, formatDuree(parseDuree(vol[field]).h, toDureeInt(e.target.value, 59)))} className={dureeCls} />
        min
      </div>
    </div>
  );

  const alerte = apercu.billetManquant
    ? 'Gardez au moins un billet.'
    : apercu.prixAchatManquants.length > 0
      ? `Prix d'achat manquant : ${apercu.prixAchatManquants.join(', ')}`
      : apercu.ventesNegatives.length > 0
        ? `Vente négative (commission sous −100 %) : ${apercu.ventesNegatives.join(', ')}`
        : null;

  return (
    <div className="fixed inset-0 z-9999 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-[2px]">
      <div role="dialog" aria-modal="true" aria-labelledby="titre-appliquer-package"
        className="flex max-h-[94vh] w-full max-w-7xl flex-col overflow-hidden rounded-xl bg-white shadow-2xl ring-1 ring-slate-900/5">
        {/* ── En-tête : titre + choix du package sur une ligne ── */}
        <header className="relative flex shrink-0 flex-wrap items-center gap-x-4 gap-y-2 overflow-hidden bg-linear-to-r from-marine-fonce via-marine to-marine-clair px-6 py-3.5">
          <span className="pointer-events-none absolute -right-10 -top-16 h-40 w-40 rounded-full bg-ciel/25 blur-2xl" aria-hidden="true" />
          <span className="pointer-events-none absolute inset-x-0 bottom-0 h-0.5 bg-linear-to-r from-ciel via-ciel/60 to-transparent" aria-hidden="true" />
          <div className="flex items-center gap-2.5">
            <span className="relative flex h-8 w-8 items-center justify-center rounded-lg bg-white/10 text-ciel ring-1 ring-white/20">
              <PackageOpen size={16} aria-hidden="true" />
            </span>
            <div className="relative leading-tight">
              <h2 id="titre-appliquer-package" className="text-sm font-semibold text-white">Appliquer un package</h2>
              <p className="text-2xs text-ciel-clair/80" title="Pour un aller-retour, appliquez-le deux fois.">Un package = un trajet</p>
            </div>
          </div>
          <span className="hidden h-7 w-px bg-white/20 sm:block" aria-hidden="true" />
          <select value={packageId} onChange={(e) => choisirPackage(e.target.value)} aria-label="Package"
            className={`${inputCls} relative w-auto min-w-64 max-w-sm border-white/30 font-medium shadow-sm`}>
            <option value="">{loadingPackages && !packagesActifs.length ? 'Chargement…' : 'Choisir un package…'}</option>
            {packagesActifs.map((p) => <option key={p.id} value={p.id}>{p.libelle} ({p.code})</option>)}
          </select>
          {pkg?.description && <p className="relative min-w-0 flex-1 truncate text-xs text-ciel-clair/80" title={pkg.description}>{pkg.description}</p>}
          <button onClick={onClose} disabled={isSaving} aria-label="Fermer"
            className="relative ml-auto rounded-lg p-1.5 text-white/60 hover:bg-white/10 hover:text-white">
            <FiX size={18} />
          </button>
        </header>

        <div className="flex-1 overflow-y-auto">
          {!pkg ? (
            <div className="flex flex-col items-center justify-center gap-2 px-6 py-20 text-center">
              <PackageOpen size={28} className="text-slate-300" aria-hidden="true" />
              <p className="text-sm text-slate-500">
                {!loadingPackages && packagesActifs.length === 0
                  ? 'Aucun package actif : créez-en un dans Paramètres › Packages.'
                  : 'Choisissez un package pour saisir le vol et les prix.'}
              </p>
            </div>
          ) : (<>
            {/* ── Vol ── */}
            <section className="px-6 py-5">
              {titreSection('Compagnie', 'La commission reste par article : ce % initialise les articles')}
              <ChampsConditions value={conditions} onChange={setConditions} disabled={isSaving} libelleCommission="% par défaut des articles"
                sansCommissionPropose />
            </section>
            <section className="border-t border-slate-200 px-6 py-5">
              {titreSection('Vol', 'Recopié sur chaque billet du package')}
              <div className="grid grid-cols-2 gap-x-4 gap-y-3 md:grid-cols-3 xl:grid-cols-6">
                <ItineraireCascadeFields cascade={cascade} selectClassName={inputCls} readonlyClassName={readonlyCls} creationItineraire
                  labelClassName={labelCls} itineraireWrapperClassName="md:col-span-2 xl:col-span-2" />

                <div>
                  <label className={labelCls}>Aéroport départ · terminal</label>
                  <ChampAeroportTerminal key={`dep-${cascade.itineraireId}`} options={cascade.itineraireDetail?.aeroportsDepart ?? []}
                  desactive={!cascade.itineraireId} villeId={cascade.villeDepartId || null}
                  villeNom={cascade.villeDepartOptions.find((x) => x.id === cascade.villeDepartId)?.ville}
                    id={vol.aeroportDepartId} texte={vol.aeroportDepart} terminal={vol.terminalDepart} inputCls={inputCls} placeholder="TNR"
                    onChange={(v) => setVol((p) => ({ ...p, aeroportDepartId: v.id, aeroportDepart: v.texte, terminalDepart: v.terminal }))} />
                </div>
                <div>
                  <label className={labelCls}>Aéroport arrivée · terminal</label>
                  <ChampAeroportTerminal key={`arr-${cascade.itineraireId}`} options={cascade.itineraireDetail?.aeroportsArrivee ?? []}
                  desactive={!cascade.itineraireId} villeId={cascade.selectedItineraire?.villeArriveeId ?? null}
                  villeNom={cascade.selectedItineraire?.villeArrivee.ville}
                    id={vol.aeroportArriveeId} texte={vol.aeroportArrivee} terminal={vol.terminalArrivee} inputCls={inputCls} placeholder="CDG"
                    onChange={(v) => setVol((p) => ({ ...p, aeroportArriveeId: v.id, aeroportArrivee: v.texte, terminalArrivee: v.terminal }))} />
                </div>

                {/* Repris de l'itinéraire : modifiables */}
                {champDuree('dureeVol', 'Durée vol')}
                <div>
                  <label className={labelCls}>Escale</label>
                  <ChampEscale id={vol.aeroportEscaleId} texte={vol.aeroportEscale} inputCls={inputCls}
                    onChange={(v) => setVol((p) => ({ ...p, aeroportEscaleId: v.id, aeroportEscale: v.texte, ...(v.id ? {} : { dureeEscale: '' }) }))} />
                  <ChampChangementAvion escale={aUneEscale(vol)} changementAvion={vol.changementAvion} disabled={isSaving}
                    avionCorrespondance={vol.avionCorrespondance} numeroVolCorrespondance={vol.numeroVolCorrespondance}
                    inputCls={inputCls} onChange={(v) => setVol((p) => ({ ...p, ...v }))} />
                </div>
                {champDuree('dureeEscale', 'Durée escale')}

                <div>
                  <label className={labelCls}>N° vol <span className="text-red-500">*</span></label>
                  <input type="text" value={vol.numeroVol} onChange={(e) => setV('numeroVol', e.target.value)} placeholder="MD-003" className={inputCls} />
                </div>
                <div>
                  <label className={labelCls}>Avion</label>
                  <input type="text" value={vol.avion} onChange={(e) => setV('avion', e.target.value)} placeholder="A350" className={inputCls} />
                </div>
                <div>
                  <label className={labelCls}>Départ <span className="text-red-500">*</span></label>
                  <input type="datetime-local" value={vol.dateHeureDepart} onChange={(e) => setV('dateHeureDepart', e.target.value)} className={inputCls} />
                </div>
                <div>
                  <label className={labelCls}>Arrivée</label>
                  <input type="datetime-local" value={vol.dateHeureArrive} min={minArrivee(vol.dateHeureDepart)}
                    onChange={(e) => setV('dateHeureArrive', e.target.value)}
                    className={`${inputCls} ${ctrlDates.niveau === 'erreur' ? 'border-red-400 ring-2 ring-red-500/15' : ctrlDates.niveau === 'alerte' ? 'border-amber-400 ring-2 ring-amber-500/15' : ''}`} />
                  {ctrlDates.niveau !== 'ok' && (
                    <p className={`mt-1 text-2xs ${ctrlDates.niveau === 'erreur' ? 'text-red-600' : 'text-amber-700'}`}>{ctrlDates.message}</p>
                  )}
                </div>
                <div>
                  <label className={labelCls}>Devise</label>
                  <select value={vol.devise} onChange={(e) => {
                    const t = taux.parametre(e.target.value);
                    setVol((prev) => ({ ...prev, devise: e.target.value, ...(t ? { tauxEchange: t } : {}) }));
                  }} className={inputCls}>
                    {taux.codes.map((c) => <option key={c} value={c}>{c}</option>)}
                  </select>
                  <NouvelleDeviseRapide className="mt-1" disabled={isSaving}
                    onCree={(devise, t) => setVol((prev) => ({ ...prev, devise, ...(t ? { tauxEchange: t } : {}) }))} />
                </div>
                <div>
                  <label className={labelCls} title="Taux figé : il ne sera plus recalculé à la réservation ni à l'émission">
                    Taux figé (Ar) <span className="text-red-500">*</span>
                  </label>
                  <input type="number" min="0" value={vol.tauxEchange} onChange={(e) => setV('tauxEchange', Number(e.target.value))}
                    className={`${inputCls} text-right tabular-nums`} />
                  <AideTauxParDefaut devise={vol.devise} taux={vol.tauxEchange} onReprendre={(t) => setV('tauxEchange', t)} />
                </div>
              </div>
            </section>

            {/* ── Conditions tarifaires : appliquées à tous les billets du package, ajustables ensuite par ligne ── */}
            <section className="border-t border-slate-200 px-6 py-5">
              {titreSection('Conditions tarifaires', 'Facultatif · appliquées à tous les billets du package, modifiables ensuite ligne par ligne')}
              <ChampsConditionsTarifaires value={conditionsTarifaires} onChange={setConditionsTarifaires} disabled={isSaving} />
            </section>

            {/* ── Articles ── */}
            <section className="border-t border-slate-200 px-6 py-5">
              {titreSection('Articles', <>
                Prix d'achat unitaire TTC en {vol.devise} · commission initialisée à {fmtNombre(commissionPct)} % (par défaut), modifiable par ligne
                {apercu.avecTotal && <> · le client verra les autres prix « Inclus »</>}
              </>)}
              <div className="overflow-x-auto rounded-lg border border-slate-200">
                <table className="w-full text-sm">
                  <thead className="border-b border-slate-200 bg-slate-50/80">
                    <tr>
                      <th className={`${thCls} w-10`}><span className="sr-only">Retenu</span></th>
                      <th className={thCls}>Article</th>
                      <th className={`${thCls} text-right`} title="Billet : nombre de personnes sur la ligne. Service : nombre d'unités.">Nbre</th>
                      <th className={`${thCls} text-right`}>Achat unit.</th>
                      <th className={`${thCls} text-right`} title="% propre à la ligne, initialisé avec celui de l'entête. −100 % = gratuit (ex. médecin).">Commission</th>
                      <th className={`${thCls} text-right`} title="Achat × (1 + commission %)">Vente unit.</th>
                      <th className={thCls}>Classe</th>
                      <th className={thCls}>Type pax</th>
                      <th className={thCls}>Services</th>
                      <th className={`${thCls} text-right`}>Montant vente</th>
                      <th className={`${thCls} text-right`}>Commission</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {articles.map((a) => {
                      const s = saisies[a.id];
                      if (!s) return null;
                      const ligne = apercu.lignes[a.id];
                      const enErreur = s.retenu && manquants.has(a.libelle);
                      const estTotal = a.type === 'TOTAL';
                      const modifiePct = (lirePrix(s.commissionPct) ?? 0) !== commissionPct;
                      const nbServices = s.services.filter((sv) => sv.valeur && sv.valeur !== 'false').length;
                      const vide = <span className="text-slate-300">—</span>;
                      return (
                        <Fragment key={a.id}>
                          <tr className={`${!s.retenu ? 'opacity-45' : ''} ${estTotal ? 'bg-slate-50/70 font-medium' : ''} ${enErreur ? 'bg-red-50/50' : ''}`}>
                            <td className="px-3 py-2">
                              <input type="checkbox" checked={s.retenu} disabled={a.obligatoire}
                                title={a.obligatoire ? 'Article obligatoire' : 'Retenir cet article'}
                                onChange={(e) => setA(a.id, { retenu: e.target.checked })}
                                className="h-4 w-4 rounded border-slate-300 text-indigo-600 disabled:opacity-60" />
                            </td>
                            <td className="px-3 py-2">
                              <p className="flex items-center gap-2 text-slate-900">
                                <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${PASTILLE_TYPE[a.type]}`} aria-hidden="true" />
                                <span className={estTotal ? 'font-semibold' : 'font-medium'}>{a.libelle}</span>
                              </p>
                              <p className="mt-0.5 pl-3.5 text-2xs text-slate-400">
                                {LIBELLE_TYPE[a.type]}
                                {a.type === 'BILLET' && <> · {a.role}{a.qualiteAttendue ? ` · ${a.qualiteAttendue.libelle}` : ''}</>}
                                {estTotal && ' · somme des articles retenus'}
                              </p>
                            </td>
                            <td className={tdNum}>
                              {estTotal ? vide : (
                                <input type="number" min="1" value={s.quantite} disabled={!s.retenu} aria-label="Nombre"
                                  onChange={(e) => setA(a.id, { quantite: Math.max(1, Math.floor(Number(e.target.value) || 1)) })}
                                  className={`${cellInput} w-14`} />
                              )}
                            </td>
                            {estTotal ? (<>
                              <td className={`${tdNum} text-slate-600`}>{s.retenu ? fmtDevise(ligne?.achatDevise ?? 0) : vide}</td>
                              <td className={`${tdNum} text-slate-600`}>{vide}</td>
                              <td className={`${tdNum} font-semibold text-slate-900`}>{s.retenu ? fmtDevise(ligne?.prixVente ?? 0) : vide}</td>
                            </>) : (<>
                              <td className={tdNum}>
                                <input type="text" inputMode="decimal" value={s.prixAchat} disabled={!s.retenu} placeholder="0,00"
                                  aria-label="Prix d'achat unitaire" aria-invalid={enErreur && lirePrix(s.prixAchat) === null}
                                  onChange={(e) => setA(a.id, { prixAchat: e.target.value })}
                                  className={`${cellInput} ${enErreur && lirePrix(s.prixAchat) === null ? 'border-red-400 ring-2 ring-red-500/15' : ''}`} />
                              </td>
                              <td className={tdNum}>
                                <div className="flex items-center justify-end gap-1">
                                  {modifiePct && (
                                    <button type="button" disabled={!s.retenu} onClick={() => setA(a.id, { commissionPct: String(commissionPct) })}
                                      title={`Revenir au % par défaut (${fmtNombre(commissionPct)} %)`} aria-label="Revenir au % par défaut"
                                      className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-indigo-700 disabled:opacity-50">
                                      <FiRotateCcw size={12} />
                                    </button>
                                  )}
                                  <div className="relative">
                                    <input type="text" inputMode="decimal" disabled={!s.retenu} value={s.commissionPct} aria-label="Commission en %"
                                      onChange={(e) => setA(a.id, { commissionPct: e.target.value })}
                                      className={`${cellInput} w-20 pr-6 ${modifiePct ? 'border-indigo-400 font-semibold text-indigo-700' : ''}`} />
                                    <span className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-xs text-slate-400">%</span>
                                  </div>
                                </div>
                                {s.retenu && ligne?.commissionUnitaire != null && (
                                  <p className="mt-0.5 text-2xs text-slate-400">{fmtDevise(ligne.commissionUnitaire)} / unité</p>
                                )}
                              </td>
                              <td className={`${tdNum} ${(ligne?.prixVente ?? 0) < 0 ? 'font-semibold text-red-600' : 'text-slate-700'}`}>
                                {s.retenu && ligne?.prixVente != null ? fmtDevise(ligne.prixVente) : vide}
                              </td>
                            </>)}
                            <td className="px-3 py-2">
                              {a.type === 'BILLET' ? (
                                <select value={s.classe} disabled={!s.retenu} onChange={(e) => setA(a.id, { classe: e.target.value })}
                                  aria-label="Classe" className={cellSelect}>
                                  {CLASSES_VOL.map((c) => <option key={c} value={c}>{libelleClasse(c)}</option>)}
                                </select>
                              ) : vide}
                            </td>
                            <td className="px-3 py-2">
                              {a.type === 'BILLET' ? (
                                <select value={s.typePassager} disabled={!s.retenu} onChange={(e) => setA(a.id, { typePassager: e.target.value })}
                                  aria-label="Type de passager" className={cellSelect}>
                                  {TYPES_PASSAGER.map((t) => <option key={t} value={t}>{t}</option>)}
                                </select>
                              ) : vide}
                            </td>
                            <td className="px-3 py-2">
                              {a.type === 'BILLET' && servicesDisponibles.length > 0 ? (
                                <button type="button" disabled={!s.retenu} aria-expanded={servicesOuverts === a.id}
                                  onClick={() => setServicesOuverts((o) => (o === a.id ? null : a.id))}
                                  className="inline-flex items-center gap-1 whitespace-nowrap text-xs font-medium text-slate-600 hover:text-indigo-700 disabled:opacity-50">
                                  {servicesOuverts === a.id ? <FiChevronDown size={13} /> : <FiChevronRight size={13} />}
                                  {nbServices ? `${nbServices} choisi${nbServices > 1 ? 's' : ''}` : 'Choisir'}
                                </button>
                              ) : vide}
                            </td>
                            <td className={`${tdNum} ${estTotal ? 'font-semibold text-slate-900' : 'text-slate-700'}`}>
                              {!s.retenu ? vide : apercu.avecTotal && !estTotal
                                ? <span className="text-slate-400" title="Inclus dans le prix total">{fmtDevise(ligne?.venteDevise ?? 0)}</span>
                                : fmtDevise(ligne?.venteDevise ?? 0)}
                            </td>
                            <td className={`${tdNum} font-medium ${(ligne?.commissionDevise ?? 0) < 0 ? 'text-red-600' : 'text-emerald-700'}`}>
                              {s.retenu ? fmtDevise(ligne?.commissionDevise ?? 0) : vide}
                            </td>
                          </tr>
                          {servicesOuverts === a.id && s.retenu && (
                            <tr className="bg-slate-50/60">
                              <td />
                              <td colSpan={10} className="px-3 py-3">
                                <ChampsServicesLigne services={servicesDisponibles} valeurs={s.services} disabled={isSaving}
                                  onChange={(services) => setA(a.id, { services })} />
                              </td>
                            </tr>
                          )}
                        </Fragment>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </section>
          </>)}
        </div>

        {/* ── Pied : totaux + actions ── */}
        <footer className="flex shrink-0 flex-wrap items-center gap-x-8 gap-y-3 border-t border-slate-200 bg-slate-50/60 px-6 py-3">
          {pkg && (
            <dl className="flex flex-wrap items-center gap-x-8 gap-y-2"
              title={`Aperçu au taux de ${fmtNombre(Number(vol.tauxEchange) || 0)} Ar. Les montants définitifs sont calculés par le serveur.`}>
              {([
                ['Achats', apercu.achatDevise, apercu.achatAriary, 'text-slate-700'],
                ['Commission', apercu.commissionDevise, apercu.commissionAriary, apercu.commissionDevise < 0 ? 'text-red-600' : 'text-emerald-700'],
                ['Prix total', apercu.venteDevise, apercu.venteAriary, 'text-slate-900'],
              ] as const).map(([label, devise, ariary, couleur]) => (
                <div key={label}>
                  <dt className="text-2xs font-semibold uppercase tracking-wider text-slate-400">{label}</dt>
                  <dd className={`text-sm font-semibold tabular-nums ${couleur}`}>
                    {fmtDevise(devise)} <span className="text-xs font-normal text-slate-400">{vol.devise}</span>
                    <span className="ml-2 text-2xs font-normal text-slate-400">{fmtAriary(ariary)} Ar</span>
                  </dd>
                </div>
              ))}
            </dl>
          )}
          {pkg && alerte && (
            <p className="flex items-center gap-1.5 text-xs text-amber-700">
              <AlertTriangle size={14} className="shrink-0" aria-hidden="true" /> {alerte}
            </p>
          )}
          <div className="ml-auto flex gap-2">
            <Button variant="secondary" onClick={onClose} disabled={isSaving}>Annuler</Button>
            <Button onClick={handleSubmit} disabled={!pkg || isSaving}>
              {isSaving ? 'Application…' : 'Appliquer le package'}
            </Button>
          </div>
        </footer>
      </div>
    </div>
  );
}
