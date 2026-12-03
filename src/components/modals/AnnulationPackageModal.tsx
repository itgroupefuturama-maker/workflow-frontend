// Annulation d'un package entier (FRONTEND_PROMPT_PACKAGE_BILLET_LOT5.md §2).
// Même logique que l'annulation d'une ligne (AnnulationBilletModal), mais :
//  - la pénalité saisie est celle du package entier (pas multipliée par le nombre de passagers) ;
//  - la commission gagnée (COM) est celle de tout le package : lignes billet en vigueur + lignes d'article.
import { useEffect, useState, type ReactNode } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { FiAlertTriangle, FiCheck, FiChevronLeft, FiPackage, FiX } from 'react-icons/fi';
import type { AppDispatch, RootState } from '../../app/store';
import {
  annulerPackage,
  type AnnulationPackagePayload,
  type BilletLigne,
  type ErreurActionPackage,
  type TypeAnnulation,
} from '../../app/front_office/billetSlice';
import type { LigneArticle, PackageGroupeResume } from '../../app/front_office/packageTypes';
import { fetchRaisonsAnnulation } from '../../app/front_office/parametre_ticketing/raisonAnnulationSlice';
import { toast } from '../Toast/toast';

interface Props {
  billetId: string;
  groupe: PackageGroupeResume;
  /** Lignes billet en vigueur du package */
  lignes: BilletLigne[];
  /** Lignes d'article actives du package */
  articles: LigneArticle[];
  /** Commission appliquée du billet (%) */
  commissionPct: number;
  onClose: () => void;
  /** Appelé après une annulation réussie (rechargement du billet) */
  onDone: () => void;
}

const TYPES: { value: TypeAnnulation; label: string; desc: string }[] = [
  { value: 'SIMPLE', label: 'Simple', desc: 'Sans frais' },
  { value: 'COM', label: 'Commission', desc: 'Commission gagnée sur le package' },
  { value: 'PEN', label: 'Pénalité', desc: 'Pénalité + sa commission' },
  { value: 'COM_PEN', label: 'Commission + Pénalité', desc: 'Commission du package + pénalité + sa commission' },
];

const CONDITIONS_RAPIDES = [
  'Annulation à la demande du client',
  'Patient transféré',
  'Problème médical / décès',
  'Vol annulé par la compagnie',
  'Erreur de saisie',
];

const inputCls =
  'w-full h-10 px-3 text-sm text-slate-900 bg-white border border-slate-300 rounded-md ' +
  'placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition';
const labelCls = 'block text-xs font-medium text-slate-600 mb-1.5';
const hintCls = 'text-xs text-slate-500 mt-1.5';
const readonlyCls =
  'flex h-10 items-center px-3 rounded-md bg-slate-50 border border-slate-200 text-sm font-medium text-slate-700 tabular-nums';
const Required = () => <span className="text-red-500">*</span>;

const round2 = (n: number) => Math.round(n * 100) / 100;
const fmtDev = (n: number) => Number(n || 0).toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const fmtAr = (n: number) => `${Math.round(n).toLocaleString('fr-FR')} Ar`;

/** Commission d'une ligne billet : celle de la réservation, sinon celle de l'émission */
const commissionLigne = (l: BilletLigne) =>
  Number(l.resaCommissionEnDevise) || Number(l.emissionCommissionEnDevise) || 0;

export default function AnnulationPackageModal({ billetId, groupe, lignes, articles, commissionPct, onClose, onDone }: Props) {
  const dispatch = useDispatch<AppDispatch>();
  const { items: raisons, loading: raisonsLoading } = useSelector((s: RootState) => s.raisonAnnulation);

  const [type, setType] = useState<TypeAnnulation>('SIMPLE');
  const [raisonId, setRaisonId] = useState('');
  const [condition, setCondition] = useState('');
  const [taux, setTaux] = useState<number | ''>(groupe.tauxEchange > 0 ? groupe.tauxEchange : '');
  const [penalite, setPenalite] = useState<string>('');
  const [apercu, setApercu] = useState(false);
  const [envoi, setEnvoi] = useState(false);
  // Commission du package renvoyée par le backend quand notre calcul diffère (400 COMMISSION_ANNULATION_INVALIDE)
  const [commissionServeur, setCommissionServeur] = useState<number | null>(null);

  useEffect(() => { dispatch(fetchRaisonsAnnulation()); }, [dispatch]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && !envoi) onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [envoi, onClose]);

  const devise = groupe.devise;
  const pct = Number(commissionPct) || 0;
  const avecCommission = type === 'COM' || type === 'COM_PEN';
  const avecPenalite = type === 'PEN' || type === 'COM_PEN';
  const conditionObligatoire = type !== 'PEN';

  const commissionCalculee = round2(
    lignes.reduce((s, l) => s + commissionLigne(l), 0) +
    articles.reduce((s, a) => s + (Number(a.montantCommissionDevise) || 0), 0)
  );
  const commissionPackage = commissionServeur ?? commissionCalculee;
  const penaliteMontant = round2(Math.max(0, parseFloat(penalite.replace(',', '.')) || 0));
  const commissionPenalite = avecPenalite ? round2(penaliteMontant * pct / 100) : 0;
  const commissionGagnee = avecCommission ? commissionPackage : 0;
  const commissionTotale = round2(commissionGagnee + commissionPenalite);
  const tauxNum = Number(taux) || 0;
  const ar = (d: number) => d * tauxNum;
  const totalClient = round2(commissionTotale + (avecPenalite ? penaliteMontant : 0));

  const raisonLibelle = raisons.find((r) => r.id === raisonId)?.libelle;
  const nomPassagers = (l: BilletLigne) =>
    (l.billet ?? [])
      .map((b) => `${b.clientbeneficiaireInfo?.prenom ?? ''} ${b.clientbeneficiaireInfo?.nom ?? ''}`.trim())
      .filter(Boolean)
      .join(', ');

  const erreurs = (): string[] => {
    const e: string[] = [];
    if (!raisonId) e.push("Choisissez une raison d'annulation.");
    if (!(tauxNum > 0)) e.push('Le taux de change doit être supérieur à 0.');
    if (conditionObligatoire && !condition.trim()) e.push("La condition d'annulation est obligatoire sauf pour le type Pénalité.");
    if (avecPenalite && !(penaliteMontant > 0)) e.push('Saisissez la pénalité du package.');
    return e;
  };

  const verifier = () => {
    const e = erreurs();
    if (e.length) { toast.warning(e.join('\n')); return; }
    setApercu(true);
  };

  const confirmer = async () => {
    if (envoi) return;
    const e = erreurs();
    if (e.length) { toast.warning(e.join('\n')); setApercu(false); return; }
    const payload: AnnulationPackagePayload = {
      packageGroupeId: groupe.id,
      rasionAnnulationId: raisonId,
      conditionAnnul: condition.trim(),
      type,
      tauxChange: tauxNum,
    };
    if (avecCommission || avecPenalite) {
      payload.resaCommissionEnDevise = commissionTotale;
      payload.resaCommissionEnAriary = Math.round(ar(commissionTotale));
      payload.commissionLigneEnDevise = commissionGagnee;
      payload.commissionPenaliteEnDevise = commissionPenalite;
    }
    if (avecPenalite) {
      // Pénalité du package entier : PU = montant (pas de multiplication par les passagers)
      payload.puResaPenaliteCompagnieDevise = penaliteMontant;
      payload.puResaMontantPenaliteCompagnieDevise = penaliteMontant;
    }
    setEnvoi(true);
    try {
      await dispatch(annulerPackage({ billetId, payload })).unwrap();
      toast.success(`Package « ${groupe.libelle} » annulé`);
      onDone();
    } catch (err) {
      const erreur = err as ErreurActionPackage;
      const corrigee = Number(erreur?.data?.commissionPackage);
      if (erreur?.code === 'COMMISSION_ANNULATION_INVALIDE' && Number.isFinite(corrigee)) {
        setCommissionServeur(corrigee);
        toast.warning(`Commission du package recalculée par le serveur : ${fmtDev(corrigee)} ${devise}. Vérifiez puis confirmez à nouveau.`);
      } else {
        toast.error(erreur?.message || "Erreur lors de l'annulation du package");
      }
    } finally {
      setEnvoi(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
      onMouseDown={(e) => { if (e.target === e.currentTarget && !envoi) onClose(); }}
    >
      <div role="dialog" aria-modal="true" aria-labelledby="annul-pkg-titre"
        className="flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-lg bg-white shadow-xl">
        {/* En-tête */}
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 px-6 py-4">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-red-50">
              <FiAlertTriangle className="text-red-600" size={18} />
            </div>
            <div className="min-w-0">
              <h2 id="annul-pkg-titre" className="text-lg font-semibold text-slate-900">
                {apercu ? "Vérifier l'annulation du package" : 'Annuler le package'}
              </h2>
              <p className="mt-0.5 truncate text-sm text-slate-500">
                {groupe.libelle} · toutes ses lignes billet et ses articles seront annulés.
              </p>
            </div>
          </div>
          <button type="button" onClick={onClose} disabled={envoi} aria-label="Fermer"
            className="-mr-2 rounded-md p-2 text-slate-400 transition hover:bg-slate-100 hover:text-slate-600 disabled:opacity-50">
            <FiX size={20} />
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto bg-slate-50 px-6 py-5">
          {/* Contenu du package : toujours visible, c'est ce qui va être annulé */}
          <Card title="Ce qui sera annulé">
            <ul className="divide-y divide-slate-100 text-sm">
              {lignes.map((l) => (
                <li key={l.id} className="flex items-center justify-between gap-3 py-2">
                  <span className="flex min-w-0 items-center gap-2">
                    <span className="rounded-full bg-violet-50 px-2 py-0.5 text-2xs font-semibold text-violet-700">
                      {l.prospectionLigne?.role || 'Billet'}
                    </span>
                    <span className="truncate text-slate-700">{nomPassagers(l) || 'Sans passager'}</span>
                  </span>
                  <span className="shrink-0 text-xs text-slate-500">{l.reservation || 'Sans PNR'} · {l.statut}</span>
                </li>
              ))}
              {articles.map((a) => (
                <li key={a.id} className="flex items-center justify-between gap-3 py-2">
                  <span className="flex min-w-0 items-center gap-2">
                    <FiPackage className="shrink-0 text-slate-400" size={13} />
                    <span className="truncate text-slate-700">{a.libelle}</span>
                  </span>
                  <span className="shrink-0 text-xs text-slate-500">× {a.quantite}</span>
                </li>
              ))}
            </ul>
            <p className={hintCls}>
              Une seule ligne de frais est créée, sur la ligne du bénéficiaire. Les autres lignes déjà vendues à Odoo reçoivent une ligne d'annulation sans montant.
            </p>
          </Card>

          {!apercu ? (
            <>
              <Card title="Raison et type">
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  <div>
                    <label htmlFor="annul-pkg-raison" className={labelCls}>Raison d'annulation <Required /></label>
                    {raisonsLoading && raisons.length === 0 ? (
                      <div className={`${readonlyCls} font-normal text-slate-400`}>Chargement…</div>
                    ) : (
                      <select id="annul-pkg-raison" value={raisonId} onChange={(e) => setRaisonId(e.target.value)} className={inputCls}>
                        <option value="">Choisir une raison</option>
                        {raisons.filter((r) => r.statut === 'ACTIF').map((r) => (
                          <option key={r.id} value={r.id}>{r.libelle}</option>
                        ))}
                      </select>
                    )}
                  </div>
                  <div>
                    <label htmlFor="annul-pkg-taux" className={labelCls}>Taux de change <Required /></label>
                    <div className="relative">
                      <input id="annul-pkg-taux" type="number" min="0" step="0.01" value={taux}
                        onChange={(e) => setTaux(e.target.value === '' ? '' : Number(e.target.value))}
                        className={`${inputCls} pr-10 tabular-nums`} />
                      <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs text-slate-400">Ar</span>
                    </div>
                    <p className={hintCls}>Initialisé avec le taux figé du package.</p>
                  </div>
                </div>

                <div role="radiogroup" aria-label="Type d'annulation" className="mt-4 grid grid-cols-2 gap-2 md:grid-cols-4">
                  {TYPES.map((t) => {
                    const actif = type === t.value;
                    return (
                      <button key={t.value} type="button" role="radio" aria-checked={actif} onClick={() => setType(t.value)}
                        className={`relative rounded-md border px-3 py-2.5 text-left transition ${
                          actif ? 'border-indigo-500 bg-indigo-50/60 ring-1 ring-indigo-500' : 'border-slate-200 bg-white hover:border-slate-300'}`}>
                        <span className={`block text-sm font-medium ${actif ? 'text-indigo-700' : 'text-slate-800'}`}>{t.label}</span>
                        <span className="mt-0.5 block text-xs text-slate-500">{t.desc}</span>
                        {actif && <FiCheck className="absolute right-2.5 top-2.5 text-indigo-600" size={14} strokeWidth={3} />}
                      </button>
                    );
                  })}
                </div>
              </Card>

              <Card title="Condition d'annulation">
                <label htmlFor="annul-pkg-condition" className={labelCls}>
                  Détail {conditionObligatoire ? <Required /> : <span className="font-normal text-slate-400">(facultatif)</span>}
                </label>
                <div className="mb-2 flex flex-wrap gap-1.5">
                  {CONDITIONS_RAPIDES.map((c) => (
                    <button key={c} type="button" onClick={() => setCondition(c)}
                      className={`rounded-full border px-2.5 py-1 text-xs font-medium transition ${
                        condition === c ? 'border-indigo-200 bg-indigo-50 text-indigo-700' : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300'}`}>
                      {c}
                    </button>
                  ))}
                </div>
                <textarea id="annul-pkg-condition" value={condition} onChange={(e) => setCondition(e.target.value)}
                  className={`${inputCls} h-auto min-h-[80px] resize-y py-2`} placeholder="Précisez la condition d'annulation…" />
              </Card>

              {(avecPenalite || avecCommission) && (
                <Card title="Montants">
                  {avecPenalite && (
                    <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                      <div>
                        <label htmlFor="annul-pkg-pen" className={labelCls}>Pénalité du package entier ({devise}) <Required /></label>
                        <input id="annul-pkg-pen" type="number" min="0" step="0.01" value={penalite}
                          onChange={(e) => setPenalite(e.target.value)} className={`${inputCls} tabular-nums`} placeholder="Ex : 100" />
                        <p className={hintCls}>Montant global, non multiplié par le nombre de passagers.</p>
                      </div>
                      <div>
                        <span className={labelCls}>En Ariary <span className="font-normal text-slate-400">· calculé</span></span>
                        <div className={readonlyCls}>{fmtAr(ar(penaliteMontant))}</div>
                      </div>
                    </div>
                  )}
                  <TableauCommission
                    avecCommission={avecCommission} avecPenalite={avecPenalite} pct={pct} devise={devise}
                    commissionGagnee={commissionGagnee} commissionPenalite={commissionPenalite} penaliteMontant={penaliteMontant}
                    commissionTotale={commissionTotale} ar={ar} recalculee={commissionServeur !== null}
                  />
                </Card>
              )}
              {!avecPenalite && !avecCommission && (
                <p className="rounded-md border border-dashed border-slate-300 bg-white px-3 py-2.5 text-xs text-slate-500">
                  Annulation simple : aucun frais appliqué.
                </p>
              )}
            </>
          ) : (
            <>
              <Card title="Récapitulatif">
                <dl className="divide-y divide-slate-100 text-sm">
                  <Recap label="Package">{groupe.libelle} <span className="text-slate-400">({groupe.code})</span></Recap>
                  <Recap label="Raison">{raisonLibelle || '—'}</Recap>
                  <Recap label="Type">{TYPES.find((t) => t.value === type)?.label}</Recap>
                  <Recap label="Condition">{condition.trim() || <span className="font-normal text-slate-400">Non renseignée</span>}</Recap>
                  <Recap label="Taux">{tauxNum.toLocaleString('fr-FR')} Ar</Recap>
                </dl>
              </Card>
              {(avecPenalite || avecCommission) && (
                <Card title="Frais appliqués">
                  <TableauCommission
                    avecCommission={avecCommission} avecPenalite={avecPenalite} pct={pct} devise={devise}
                    commissionGagnee={commissionGagnee} commissionPenalite={commissionPenalite} penaliteMontant={penaliteMontant}
                    commissionTotale={commissionTotale} ar={ar} recalculee={commissionServeur !== null}
                  />
                  <div className="mt-3 flex items-center justify-between rounded-md bg-slate-900 px-3 py-2.5 text-sm font-semibold text-white">
                    <span>Total à facturer au client</span>
                    <span className="tabular-nums">{fmtDev(totalClient)} {devise} · {fmtAr(ar(totalClient))}</span>
                  </div>
                </Card>
              )}
              <div className="flex gap-3 rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
                <FiAlertTriangle className="mt-0.5 shrink-0" size={16} />
                <p>Toutes les lignes billet du package et ses articles seront annulés. Cette action est définitive.</p>
              </div>
            </>
          )}
        </div>

        <div className="flex items-center justify-between gap-3 border-t border-slate-200 bg-white px-6 py-3">
          {!apercu ? (
            <>
              <p className="hidden text-xs text-slate-500 sm:block"><Required /> Champs obligatoires</p>
              <div className="ml-auto flex gap-2">
                <button type="button" onClick={onClose}
                  className="h-9 rounded-md border border-slate-300 bg-white px-4 text-sm font-medium text-slate-700 hover:bg-slate-50">Fermer</button>
                <button type="button" onClick={verifier} disabled={lignes.length === 0}
                  className="h-9 rounded-md bg-slate-900 px-4 text-sm font-medium text-white hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50">Vérifier</button>
              </div>
            </>
          ) : (
            <>
              <button type="button" onClick={() => setApercu(false)} disabled={envoi}
                className="inline-flex h-9 items-center gap-1.5 rounded-md border border-slate-300 bg-white px-4 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50">
                <FiChevronLeft size={16} /> Modifier
              </button>
              <button type="button" onClick={confirmer} disabled={envoi}
                className="inline-flex h-9 items-center gap-2 rounded-md bg-red-600 px-4 text-sm font-medium text-white hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-50">
                {envoi && <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />}
                {envoi ? 'Annulation en cours…' : "Confirmer l'annulation du package"}
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

function TableauCommission(p: {
  avecCommission: boolean; avecPenalite: boolean; pct: number; devise: string;
  commissionGagnee: number; commissionPenalite: number; penaliteMontant: number; commissionTotale: number;
  ar: (d: number) => number; recalculee: boolean;
}) {
  const ligne = (label: ReactNode, montant: number, fort = false) => (
    <div className={`flex items-center justify-between gap-3 px-3 py-2 ${fort ? 'bg-slate-50 font-semibold text-slate-900' : 'border-b border-slate-100 text-slate-700'}`}>
      <span>{label}</span>
      <span className="tabular-nums">{fmtDev(montant)} {p.devise} · {fmtAr(p.ar(montant))}</span>
    </div>
  );
  return (
    <div className="mt-4 overflow-hidden rounded-md border border-slate-200 text-sm">
      {p.avecCommission && ligne(
        <>Commission gagnée sur le package <span className="text-xs text-slate-400">({p.recalculee ? 'recalculée par le serveur' : 'billets + articles'})</span></>,
        p.commissionGagnee,
      )}
      {p.avecPenalite && ligne(
        <>Commission sur la pénalité <span className="text-xs text-slate-400">({p.pct.toLocaleString('fr-FR')} % × {fmtDev(p.penaliteMontant)})</span></>,
        p.commissionPenalite,
      )}
      {p.avecPenalite && ligne(<>Pénalité du package</>, p.penaliteMontant)}
      {ligne('Commission totale', p.commissionTotale, true)}
    </div>
  );
}

function Card({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="rounded-lg border border-slate-200 bg-white">
      <h3 className="border-b border-slate-100 px-5 py-3 text-sm font-semibold text-slate-900">{title}</h3>
      <div className="px-5 py-4">{children}</div>
    </section>
  );
}

function Recap({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[7rem_1fr] gap-3 py-2.5">
      <dt className="text-slate-500">{label}</dt>
      <dd className="font-medium text-slate-800">{children}</dd>
    </div>
  );
}
