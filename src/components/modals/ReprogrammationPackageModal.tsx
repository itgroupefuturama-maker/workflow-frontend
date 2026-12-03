// Modification (reprogrammation) d'un package entier (FRONTEND_PROMPT_PACKAGE_BILLET_LOT5.md §3).
// Vol commun appliqué à toutes les lignes billet ; classe et passagers par ligne (facultatifs) ;
// frais saisis une seule fois (rattachés à la ligne du bénéficiaire). Les prix restent ceux, figés, du package.
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { FiAlertTriangle, FiChevronLeft, FiRefreshCw, FiUsers, FiX } from 'react-icons/fi';
import type { AppDispatch, RootState } from '../../app/store';
import {
  reprogrammerPackage,
  type ALaChargeDe,
  type BilletLigne,
  type ErreurActionPackage,
  type FraisReprogrammationPayload,
  type ReprogrammationPackageLigne,
  type ReprogrammationPackagePayload,
  type TypeFraisReprogrammation,
} from '../../app/front_office/billetSlice';
import type { PackageGroupeResume } from '../../app/front_office/packageTypes';
import { fetchRaisonsAnnulation } from '../../app/front_office/parametre_ticketing/raisonAnnulationSlice';
import { toast } from '../Toast/toast';
import PassagersPackagePicker from './PassagersPackagePicker';
import type { PassagerChoisi } from './PersonneExterneModal';

interface Props {
  billetId: string;
  groupe: PackageGroupeResume;
  /** Lignes billet en vigueur du package (le bénéficiaire en premier) */
  lignes: BilletLigne[];
  commissionPct: number;
  clientFactureId: string | null | undefined;
  onClose: () => void;
  onDone: () => void;
}

const CLASSES = [
  { value: 'ECONOMIE', label: 'Économie' },
  { value: 'PREMIUM', label: 'Premium' },
  { value: 'BUSINESS', label: 'Business' },
  { value: 'FIRST', label: 'First' },
];
const rangClasse = (c?: string | null) => CLASSES.findIndex((x) => x.value === c);

type TypeFraisSaisi = Exclude<TypeFraisReprogrammation, 'COMMISSION'>;
const FRAIS: { type: TypeFraisSaisi; label: string }[] = [
  { type: 'HAUSSE_BILLET', label: 'Hausse du prix du billet' },
  { type: 'SURCLASSEMENT', label: 'Surclassement' },
  { type: 'SERVICE', label: 'Frais de service' },
  { type: 'PENALITE', label: 'Pénalité' },
];

const inputCls =
  'w-full h-10 px-3 text-sm text-slate-900 bg-white border border-slate-300 rounded-md ' +
  'placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition';
const labelCls = 'block text-xs font-medium text-slate-600 mb-1.5';
const hintCls = 'text-xs text-slate-500 mt-1.5';
const Required = () => <span className="text-red-500">*</span>;

const round2 = (n: number) => Math.round(n * 100) / 100;
const parseMontant = (s: string) => { const n = parseFloat(s.replace(',', '.')); return isNaN(n) ? 0 : n; };
const fmtDev = (n: number, devise: string) =>
  `${n.toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${devise}`;
const fmtAr = (n: number) => `${Math.round(n).toLocaleString('fr-FR')} Ar`;

// Valeur d'un <input type="datetime-local"> en heure locale
const toLocalInput = (iso?: string | null) => {
  if (!iso) return '';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};
const fmtDate = (local: string) =>
  local ? new Date(local).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' }) : '—';

interface SaisieLigne {
  classe: string;
  /** null = passagers inchangés */
  passagers: PassagerChoisi[] | null;
}

const passagersActuels = (l: BilletLigne): PassagerChoisi[] =>
  (l.billet ?? []).map((b) => ({
    beneficiaireId: b.clientbeneficiaireInfo?.clientbeneficiaireId,
    infoId: b.clientbeneficiaireInfoId,
    nomComplet: `${b.clientbeneficiaireInfo?.prenom ?? ''} ${b.clientbeneficiaireInfo?.nom ?? ''}`.trim() || 'Passager',
  }));

export default function ReprogrammationPackageModal({
  billetId, groupe, lignes, commissionPct, clientFactureId, onClose, onDone,
}: Props) {
  const dispatch = useDispatch<AppDispatch>();
  const { items: raisons } = useSelector((s: RootState) => s.raisonAnnulation);
  const devise = groupe.devise;
  const pct = Number(commissionPct) || 0;

  // Vol commun d'origine : celui de la ligne du bénéficiaire (toutes les lignes partagent le même vol)
  const origine = useMemo(() => {
    const pl = lignes[0]?.prospectionLigne;
    return {
      depart: toLocalInput(pl?.dateHeureDepart),
      arrive: toLocalInput(pl?.dateHeureArrive),
      aeroportDepart: (pl as { aeroportDepart?: string | null } | undefined)?.aeroportDepart ?? '',
      aeroportArrivee: (pl as { aeroportArrivee?: string | null } | undefined)?.aeroportArrivee ?? '',
    };
  }, [lignes]);

  const [etape, setEtape] = useState<1 | 2>(1);
  const [raisonId, setRaisonId] = useState('');
  const [condition, setCondition] = useState('');
  const [depart, setDepart] = useState(origine.depart);
  const [arrive, setArrive] = useState(origine.arrive);
  const [aeroportDepart, setAeroportDepart] = useState(origine.aeroportDepart);
  const [aeroportArrivee, setAeroportArrivee] = useState(origine.aeroportArrivee);
  const [saisies, setSaisies] = useState<Record<string, SaisieLigne>>(() =>
    Object.fromEntries(lignes.map((l) => [l.id, { classe: l.prospectionLigne?.classe || 'ECONOMIE', passagers: null }]))
  );
  const [ligneOuverte, setLigneOuverte] = useState<string | null>(null);
  const [formulaireOuvert, setFormulaireOuvert] = useState(false);
  const [taux, setTaux] = useState(String(groupe.tauxEchange || ''));
  const [frais, setFrais] = useState<Record<TypeFraisSaisi, { montant: string; charge: ALaChargeDe | null }>>({
    HAUSSE_BILLET: { montant: '', charge: null },
    SURCLASSEMENT: { montant: '', charge: null },
    SERVICE: { montant: '', charge: null },
    PENALITE: { montant: '', charge: null },
  });
  const [envoi, setEnvoi] = useState(false);

  useEffect(() => { dispatch(fetchRaisonsAnnulation()); }, [dispatch]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // Échap ferme d'abord le formulaire « Nouvelle personne » (géré par le picker)
      if (e.key === 'Escape' && !envoi && !formulaireOuvert) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [envoi, formulaireOuvert, onClose]);

  // ─── Dérivés ──────────────────────────────────────────────
  const tauxNum = parseMontant(taux);
  const surclassement = lignes.some((l) => rangClasse(saisies[l.id]?.classe) > rangClasse(l.prospectionLigne?.classe));
  const fraisVisibles = FRAIS.filter((f) => f.type !== 'SURCLASSEMENT' || surclassement);
  const fraisPayload: FraisReprogrammationPayload[] = fraisVisibles
    .filter((f) => parseMontant(frais[f.type].montant) > 0)
    .map((f) => ({ typeFrais: f.type, montantDevise: parseMontant(frais[f.type].montant), aLaChargeDe: frais[f.type].charge as ALaChargeDe }));
  const apercuFrais = fraisPayload.map((f) => {
    const agence = f.aLaChargeDe === 'AGENCE';
    const commission = agence ? 0 : round2(f.montantDevise * pct / 100);
    return { ...f, commission, vente: agence ? 0 : round2(f.montantDevise + commission) };
  });
  const totalVente = round2(apercuFrais.reduce((s, f) => s + f.vente, 0));

  const volChange = {
    depart: depart !== origine.depart,
    arrive: arrive !== origine.arrive,
    aeroportDepart: aeroportDepart.trim() !== origine.aeroportDepart,
    aeroportArrivee: aeroportArrivee.trim() !== origine.aeroportArrivee,
  };
  const lignesModifiees: ReprogrammationPackageLigne[] = lignes.flatMap((l) => {
    const s = saisies[l.id];
    const classeChange = s.classe !== (l.prospectionLigne?.classe || 'ECONOMIE');
    if (!classeChange && !s.passagers) return [];
    return [{
      billetLigneId: l.id,
      ...(classeChange ? { classe: s.classe } : {}),
      ...(s.passagers
        ? { passagers: s.passagers.map((p) => ({ clientbeneficiaireInfoId: p.infoId, clientBeneficiaireId: p.beneficiaireId, servicePreferenceIds: [] })) }
        : {}),
    }];
  });
  const aucunChangement = !Object.values(volChange).some(Boolean) && lignesModifiees.length === 0 && fraisPayload.length === 0;

  const erreurs = (): string[] => {
    const e: string[] = [];
    if (!condition.trim()) e.push('La condition de modification est obligatoire.');
    if (depart && isNaN(new Date(depart).getTime())) e.push('Date de départ invalide.');
    if (arrive && isNaN(new Date(arrive).getTime())) e.push("Date d'arrivée invalide.");
    if (depart && arrive && new Date(arrive) <= new Date(depart)) e.push("L'arrivée doit être après le départ.");
    lignes.forEach((l) => {
      const p = saisies[l.id].passagers;
      if (p && p.length === 0) e.push(`${l.prospectionLigne?.role || 'Ligne'} : au moins un passager est requis.`);
      if (p && p.length > (Number(l.nombre) || 1)) e.push(`${l.prospectionLigne?.role || 'Ligne'} : ${Number(l.nombre) || 1} passager(s) au plus.`);
    });
    if (!(tauxNum > 0)) e.push('Le taux de change des frais doit être supérieur à 0.');
    fraisVisibles.forEach((f) => {
      if (parseMontant(frais[f.type].montant) > 0 && !frais[f.type].charge) e.push(`${f.label} : choisir « À la charge de ».`);
    });
    if (aucunChangement) e.push('Aucun changement : modifiez le vol, une ligne ou saisissez des frais.');
    return e;
  };

  const verifier = () => {
    const e = erreurs();
    if (e.length) { toast.warning(e.join('\n')); return; }
    setEtape(2);
  };

  const confirmer = async () => {
    if (envoi) return;
    const e = erreurs();
    if (e.length) { toast.warning(e.join('\n')); setEtape(1); return; }
    const payload: ReprogrammationPackagePayload = {
      packageGroupeId: groupe.id,
      conditionModif: condition.trim(),
      raisonAnnulationId: raisonId || null,
      resaTauxEchange: tauxNum,
      frais: fraisPayload,
      // Vol : seulement ce qui change (un vol modifié crée de nouvelles lignes de prospection)
      ...(volChange.depart && depart ? { dateHeureDepart: new Date(depart).toISOString() } : {}),
      ...(volChange.arrive && arrive ? { dateHeureArrive: new Date(arrive).toISOString() } : {}),
      ...(volChange.aeroportDepart ? { aeroportDepart: aeroportDepart.trim() } : {}),
      ...(volChange.aeroportArrivee ? { aeroportArrivee: aeroportArrivee.trim() } : {}),
      ...(lignesModifiees.length ? { lignes: lignesModifiees } : {}),
    };
    setEnvoi(true);
    try {
      await dispatch(reprogrammerPackage({ billetId, payload })).unwrap();
      toast.success(`Package « ${groupe.libelle} » modifié`);
      onDone();
    } catch (err) {
      toast.error((err as ErreurActionPackage)?.message || 'Erreur lors de la modification du package');
    } finally {
      setEnvoi(false);
    }
  };

  const majSaisie = (id: string, patch: Partial<SaisieLigne>) =>
    setSaisies((prev) => ({ ...prev, [id]: { ...prev[id], ...patch } }));

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
      onMouseDown={(e) => { if (e.target === e.currentTarget && !envoi && !formulaireOuvert) onClose(); }}>
      <div role="dialog" aria-modal="true" aria-labelledby="reprog-pkg-titre"
        className="flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-lg bg-white shadow-xl">
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 px-6 py-4">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-indigo-50">
              <FiRefreshCw className="text-indigo-600" size={17} />
            </div>
            <div className="min-w-0">
              <h2 id="reprog-pkg-titre" className="text-lg font-semibold text-slate-900">
                {etape === 1 ? 'Modifier le package' : 'Vérifier la modification'}
              </h2>
              <p className="mt-0.5 truncate text-sm text-slate-500">
                {groupe.libelle} · {lignes.length} ligne{lignes.length > 1 ? 's' : ''} billet · prix figés du package (taux {groupe.tauxEchange.toLocaleString('fr-FR')})
              </p>
            </div>
          </div>
          <button type="button" onClick={onClose} disabled={envoi} aria-label="Fermer"
            className="-mr-2 rounded-md p-2 text-slate-400 transition hover:bg-slate-100 hover:text-slate-600 disabled:opacity-50">
            <FiX size={20} />
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto bg-slate-50 px-6 py-5">
          {etape === 1 ? (
            <>
              <Card title="Motif">
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  <div>
                    <label htmlFor="reprog-pkg-raison" className={labelCls}>Raison <span className="font-normal text-slate-400">(facultatif)</span></label>
                    <select id="reprog-pkg-raison" value={raisonId} onChange={(e) => setRaisonId(e.target.value)} className={inputCls}>
                      <option value="">Aucune</option>
                      {raisons.filter((r) => r.statut === 'ACTIF').map((r) => <option key={r.id} value={r.id}>{r.libelle}</option>)}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="reprog-pkg-condition" className={labelCls}>Condition de modification <Required /></label>
                    <input id="reprog-pkg-condition" value={condition} onChange={(e) => setCondition(e.target.value)}
                      className={inputCls} placeholder="Ex : Report du vol" />
                  </div>
                </div>
              </Card>

              <Card title="Vol commun" aide="Appliqué à toutes les lignes billet du package.">
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  <Champ label="Départ" change={volChange.depart} avant={fmtDate(origine.depart)}>
                    <input type="datetime-local" value={depart} onChange={(e) => setDepart(e.target.value)} className={inputCls} />
                  </Champ>
                  <Champ label="Arrivée" change={volChange.arrive} avant={fmtDate(origine.arrive)}>
                    <input type="datetime-local" value={arrive} onChange={(e) => setArrive(e.target.value)} className={inputCls} />
                  </Champ>
                  <Champ label="Aéroport de départ" change={volChange.aeroportDepart} avant={origine.aeroportDepart || '—'}>
                    <input value={aeroportDepart} onChange={(e) => setAeroportDepart(e.target.value.toUpperCase())} className={inputCls} placeholder="TNR" />
                  </Champ>
                  <Champ label="Aéroport d'arrivée" change={volChange.aeroportArrivee} avant={origine.aeroportArrivee || '—'}>
                    <input value={aeroportArrivee} onChange={(e) => setAeroportArrivee(e.target.value.toUpperCase())} className={inputCls} placeholder="CDG" />
                  </Champ>
                </div>
              </Card>

              <Card title="Lignes du package" aide="Classe et passagers propres à chaque ligne. Une ligne non modifiée garde sa classe, ses passagers et ses services.">
                <ul className="divide-y divide-slate-100">
                  {lignes.map((l) => {
                    const s = saisies[l.id];
                    const actuels = passagersActuels(l);
                    const affiches = s.passagers ?? actuels;
                    const max = Number(l.nombre) || 1;
                    const ouverte = ligneOuverte === l.id;
                    return (
                      <li key={l.id} className="py-3">
                        <div className="flex flex-wrap items-center gap-3">
                          <span className="rounded-full bg-violet-50 px-2 py-0.5 text-2xs font-semibold text-violet-700">{l.prospectionLigne?.role || 'Billet'}</span>
                          <span className="min-w-0 flex-1 truncate text-sm text-slate-700">
                            {affiches.map((p) => p.nomComplet).join(', ') || <span className="text-slate-400">Aucun passager</span>}
                            {s.passagers && <span className="ml-2 rounded bg-amber-50 px-1.5 py-0.5 text-2xs font-semibold text-amber-700">modifiés</span>}
                          </span>
                          <select aria-label={`Classe : ${l.prospectionLigne?.role ?? 'ligne'}`} value={s.classe}
                            onChange={(e) => majSaisie(l.id, { classe: e.target.value })} className={`${inputCls} h-8 w-36 text-xs`}>
                            {CLASSES.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
                          </select>
                          <button type="button" onClick={() => setLigneOuverte(ouverte ? null : l.id)}
                            className="inline-flex h-8 items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50">
                            <FiUsers size={13} /> {ouverte ? 'Fermer' : 'Changer les passagers'}
                          </button>
                        </div>
                        {ouverte && (
                          <div className="mt-3 rounded-md border border-slate-200 bg-slate-50 p-3">
                            <div className="mb-2 flex flex-wrap items-center gap-1.5">
                              {affiches.map((p) => (
                                <span key={p.infoId} className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-white px-2 py-0.5 text-xs text-slate-700">
                                  {p.nomComplet}
                                  <button type="button" aria-label={`Retirer ${p.nomComplet}`}
                                    onClick={() => majSaisie(l.id, { passagers: affiches.filter((x) => x.infoId !== p.infoId) })}
                                    className="text-slate-400 hover:text-red-600"><FiX size={11} /></button>
                                </span>
                              ))}
                              {s.passagers && (
                                <button type="button" onClick={() => majSaisie(l.id, { passagers: null })}
                                  className="text-xs font-medium text-indigo-600 hover:underline">Revenir aux passagers actuels</button>
                              )}
                            </div>
                            <PassagersPackagePicker
                              clientFactureId={clientFactureId}
                              role={l.prospectionLigne?.role}
                              qualiteAttendue={l.prospectionLigne?.qualiteAttendue}
                              dejaChoisis={affiches.map((p) => p.infoId)}
                              complet={affiches.length >= max}
                              onAjouter={(p) => majSaisie(l.id, { passagers: [...affiches, p] })}
                              onFormulaireOuvert={setFormulaireOuvert}
                            />
                            <p className={hintCls}>{max} passager{max > 1 ? 's' : ''} au plus. Les préférences de service des nouveaux passagers repartent à zéro.</p>
                          </div>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </Card>

              <Card title="Frais de la modification" aide={`Saisis une seule fois, sur la ligne du bénéficiaire. Prix d'achat en ${devise} ; commission (${pct.toLocaleString('fr-FR')} %) et vente calculées. Laisser vide si le frais ne s'applique pas.`}>
                <div className="mb-4 md:w-1/2">
                  <label htmlFor="reprog-pkg-taux" className={labelCls}>Taux de change des frais <Required /></label>
                  <input id="reprog-pkg-taux" type="number" min="0" step="0.01" value={taux}
                    onChange={(e) => setTaux(e.target.value)} className={`${inputCls} tabular-nums`} />
                </div>
                <div className="space-y-2">
                  {fraisVisibles.map((f) => {
                    const m = parseMontant(frais[f.type].montant);
                    return (
                      <div key={f.type} className="grid grid-cols-1 items-center gap-2 md:grid-cols-[1fr_9rem_14rem]">
                        <span className="text-sm text-slate-700">{f.label}</span>
                        <input type="number" min="0" step="0.01" aria-label={`${f.label} (${devise})`} value={frais[f.type].montant}
                          onChange={(e) => setFrais((p) => ({ ...p, [f.type]: { ...p[f.type], montant: e.target.value } }))}
                          className={`${inputCls} h-9 tabular-nums`} placeholder={devise} />
                        <div className="inline-flex rounded-md bg-slate-100 p-0.5" role="radiogroup" aria-label={`${f.label} : à la charge de`}>
                          {(['CLIENT', 'AGENCE'] as const).map((c) => (
                            <button key={c} type="button" role="radio" aria-checked={frais[f.type].charge === c}
                              onClick={() => setFrais((p) => ({ ...p, [f.type]: { ...p[f.type], charge: c } }))}
                              className={`h-8 flex-1 rounded px-3 text-xs font-medium transition ${
                                frais[f.type].charge === c ? 'bg-white text-slate-900 shadow-sm'
                                  : m > 0 && !frais[f.type].charge ? 'text-red-600' : 'text-slate-500 hover:text-slate-800'}`}>
                              {c === 'CLIENT' ? 'Client' : 'Agence'}
                            </button>
                          ))}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </Card>
            </>
          ) : (
            <>
              <Card title="Récapitulatif">
                <dl className="divide-y divide-slate-100 text-sm">
                  <Recap label="Condition">{condition.trim()}</Recap>
                  <Recap label="Raison">{raisons.find((r) => r.id === raisonId)?.libelle || '—'}</Recap>
                  <Recap label="Vol">
                    {Object.values(volChange).some(Boolean) ? (
                      <span className="space-y-0.5">
                        {volChange.depart && <span className="block">Départ : {fmtDate(origine.depart)} → <b>{fmtDate(depart)}</b></span>}
                        {volChange.arrive && <span className="block">Arrivée : {fmtDate(origine.arrive)} → <b>{fmtDate(arrive)}</b></span>}
                        {volChange.aeroportDepart && <span className="block">Aéroport de départ : {origine.aeroportDepart || '—'} → <b>{aeroportDepart || '—'}</b></span>}
                        {volChange.aeroportArrivee && <span className="block">Aéroport d'arrivée : {origine.aeroportArrivee || '—'} → <b>{aeroportArrivee || '—'}</b></span>}
                      </span>
                    ) : <span className="text-slate-400">Inchangé</span>}
                  </Recap>
                  <Recap label="Lignes">
                    {lignesModifiees.length === 0 ? <span className="text-slate-400">Classe et passagers inchangés</span> : (
                      <span className="space-y-0.5">
                        {lignesModifiees.map((m) => {
                          const l = lignes.find((x) => x.id === m.billetLigneId)!;
                          return (
                            <span key={m.billetLigneId} className="block">
                              <b>{l.prospectionLigne?.role}</b>
                              {m.classe && <> · classe {l.prospectionLigne?.classe} → {m.classe}</>}
                              {m.passagers && <> · passagers : {saisies[l.id].passagers?.map((p) => p.nomComplet).join(', ')}</>}
                            </span>
                          );
                        })}
                      </span>
                    )}
                  </Recap>
                </dl>
              </Card>
              <Card title="Frais">
                {apercuFrais.length === 0 ? (
                  <p className="text-sm text-slate-500">Aucun frais : modification sans frais.</p>
                ) : (
                  <div className="overflow-hidden rounded-md border border-slate-200 text-sm">
                    {apercuFrais.map((f) => (
                      <div key={f.typeFrais} className="flex items-center justify-between gap-3 border-b border-slate-100 px-3 py-2">
                        <span className="text-slate-700">
                          {FRAIS.find((x) => x.type === f.typeFrais)?.label}
                          <span className="ml-1 text-xs text-slate-400">
                            ({f.aLaChargeDe === 'AGENCE' ? 'agence, non refacturé' : `achat ${fmtDev(f.montantDevise, devise)} + commission ${fmtDev(f.commission, devise)}`})
                          </span>
                        </span>
                        <span className="tabular-nums text-slate-900">{fmtDev(f.vente, devise)}</span>
                      </div>
                    ))}
                    <div className="flex items-center justify-between gap-3 bg-slate-50 px-3 py-2 font-semibold text-slate-900">
                      <span>Total à facturer au client</span>
                      <span className="tabular-nums">{fmtDev(totalVente, devise)} · {fmtAr(totalVente * tauxNum)}</span>
                    </div>
                  </div>
                )}
              </Card>
              <div className="flex gap-3 rounded-md border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
                <FiAlertTriangle className="mt-0.5 shrink-0" size={16} />
                <p>Chaque ligne billet du package passe « Modifiée » et une nouvelle ligne est créée et réservée, aux mêmes prix. Les articles du package ne changent pas.</p>
              </div>
            </>
          )}
        </div>

        <div className="flex items-center justify-between gap-3 border-t border-slate-200 bg-white px-6 py-3">
          {etape === 1 ? (
            <>
              <p className="hidden text-xs text-slate-500 sm:block"><Required /> Champs obligatoires</p>
              <div className="ml-auto flex gap-2">
                <button type="button" onClick={onClose}
                  className="h-9 rounded-md border border-slate-300 bg-white px-4 text-sm font-medium text-slate-700 hover:bg-slate-50">Fermer</button>
                <button type="button" onClick={verifier}
                  className="h-9 rounded-md bg-slate-900 px-4 text-sm font-medium text-white hover:bg-slate-800">Vérifier</button>
              </div>
            </>
          ) : (
            <>
              <button type="button" onClick={() => setEtape(1)} disabled={envoi}
                className="inline-flex h-9 items-center gap-1.5 rounded-md border border-slate-300 bg-white px-4 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50">
                <FiChevronLeft size={16} /> Modifier
              </button>
              <button type="button" onClick={confirmer} disabled={envoi}
                className="inline-flex h-9 items-center gap-2 rounded-md bg-indigo-600 px-4 text-sm font-medium text-white hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50">
                {envoi && <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />}
                {envoi ? 'Modification en cours…' : 'Confirmer la modification'}
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

function Card({ title, aide, children }: { title: string; aide?: string; children: ReactNode }) {
  return (
    <section className="rounded-lg border border-slate-200 bg-white">
      <div className="border-b border-slate-100 px-5 py-3">
        <h3 className="text-sm font-semibold text-slate-900">{title}</h3>
        {aide && <p className="mt-0.5 text-xs text-slate-500">{aide}</p>}
      </div>
      <div className="px-5 py-4">{children}</div>
    </section>
  );
}

function Champ({ label, change, avant, children }: { label: string; change: boolean; avant: string; children: ReactNode }) {
  return (
    <div>
      <span className={labelCls}>
        {label} {change && <span className="ml-1 rounded bg-amber-50 px-1.5 py-0.5 text-2xs font-semibold text-amber-700">modifié</span>}
      </span>
      {children}
      {change && <p className={hintCls}>Avant : {avant}</p>}
    </div>
  );
}

function Recap({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[7rem_1fr] gap-3 py-2.5">
      <dt className="text-slate-500">{label}</dt>
      <dd className="text-slate-800">{children}</dd>
    </div>
  );
}
