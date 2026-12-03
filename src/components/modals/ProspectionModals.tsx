import { FiX, FiEdit3, FiSave, FiPercent, FiAlertCircle, FiBriefcase } from 'react-icons/fi';
import type { ProspectionEntete } from '../../app/front_office/prospectionsEntetesSlice';
import type { AppDispatch, RootState } from '../../app/store';
import { useDispatch, useSelector } from 'react-redux';
import { clearCommentaireFournisseur, fetchLastCommentaireFournisseur } from '../../app/front_office/fournisseurCommentaire/fournisseurCommentaireSlice';
import FournisseurAlerteBadge from '../fournisseurAlerteBadget/FournisseurAlerteBadge';
import Button from '../ui/Button';
import CreateEnteteModal from './CreateEnteteModal';
import { TERMES_FOURNISSEUR, type TermeFournisseur } from '../../constants/termes';
import { useEscapeKey } from '../../hooks/useEscapeKey';
import { useEffect, useState } from 'react';
import { chargerImpactCommission, messageErreurApi, MOTIF_MIN, type ImpactCommission } from './commissionEntete';
import HistoriqueCommissionModal from './HistoriqueCommissionModal';

// « CREDIT_60 » → « 60 jours », « CREDIT_0 » → « Au comptant »
const formatCredit = (credit?: string | null) => {
  if (!credit) return '—';
  const jours = Number(String(credit).replace(/\D/g, ''));
  if (Number.isNaN(jours)) return credit;
  return jours === 0 ? 'Au comptant' : `${jours} jours`;
};

const CREDIT_OPTIONS = ['CREDIT_0', 'CREDIT_15', 'CREDIT_30', 'CREDIT_60', 'CREDIT_90'];

interface ProspectionModalsProps {
  selectedEntete: ProspectionEntete | null;
  modalCommission: number;
  setModalCommission: (val: number) => void;
  isSaving: boolean;
  onCloseEdit: () => void;
  /** `motif` : obligatoire (≥ 10 caractères) si la commission est déjà utilisée par un devis ou un billet */
  onSaveEdit: (motif?: string) => void;
  showCreateModal: boolean;
  newEntete: { fournisseurId: string; credit: string; typeVol: string };
  setNewEntete: (val: any) => void;
  isCreating: boolean;
  fournisseurs: any[];
  clientFacture?: any;
  fournisseursLoading: boolean;
  onCloseCreate: () => void;
  onConfirmCreate: () => void;
  /** « compagnie » en ticketing, « fournisseur » ailleurs (hôtel, attestation…) */
  terme?: TermeFournisseur;
}

// ── Petit composant label/valeur en lecture seule ─────────────────────────────
const ReadField = ({ label, value }: { label: string; value?: string | null }) => (
  <div className="bg-gray-50 rounded-lg px-4 py-3 border border-gray-200">
    <p className="text-xs font-semibold text-gray-500 uppercase tracking-wider mb-1">{label}</p>
    <p className="text-base font-semibold text-gray-900">{value || '—'}</p>
  </div>
);

// ── Composant pour mettre en évidence le client et le crédit ──────────────────
const ClientHighlight = ({ clientFacture }: { clientFacture?: any }) => {
  if (!clientFacture) return null;

  // Rappel discret du contexte : une seule ligne, sans fond coloré.
  // Le crédit recommandé est déjà pré-sélectionné (et marqué) dans le champ « Crédit » plus bas.
  return (
    <div className="flex items-center gap-3 rounded-lg border border-gray-200 bg-gray-50 px-3 py-2 text-sm">
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-white text-gray-500 ring-1 ring-gray-200">
        <FiBriefcase size={15} aria-hidden="true" />
      </span>
      <div className="min-w-0 flex-1 leading-tight">
        <p className="text-2xs text-gray-500">Client facturé</p>
        <p className="truncate font-semibold text-gray-900" title={clientFacture.libelle}>
          {clientFacture.libelle}
          {clientFacture.code && (
            <span className="ml-2 font-mono text-xs font-medium text-gray-500">{clientFacture.code}</span>
          )}
        </p>
      </div>
      {clientFacture.creditdefault && (
        <div className="shrink-0 text-right leading-tight">
          <p className="text-2xs text-gray-500">Crédit par défaut</p>
          <p className="font-semibold text-gray-900">{formatCredit(clientFacture.creditdefault)}</p>
        </div>
      )}
    </div>
  );
};

// ── Wrapper backdrop ──────────────────────────────────────────────────────────
const Backdrop = ({ children }: { children: React.ReactNode }) => (
  <div className="fixed inset-0 bg-black/40 backdrop-blur-sm flex items-center justify-center z-50 p-4">
    {children}
  </div>
);

// ── Header modal réutilisable ─────────────────────────────────────────────────
const ModalHeader = ({
  icon,
  title,
  subtitle,
  onClose,
  disabled,
  accentColor,
}: {
  icon: React.ReactNode;
  title: string;
  subtitle?: string;
  onClose: () => void;
  disabled?: boolean;
  accentColor: 'blue' | 'amber';
}) => {
  const colorMap = {
    blue: 'bg-blue-600 text-blue-50',
    amber: 'bg-amber-600 text-amber-50',
  };

  return (
    <div>
      <div className={`${colorMap[accentColor]} px-6 py-4 flex items-center justify-between`}>
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-white/20 flex items-center justify-center">
            {icon}
          </div>
          <div>
            <h3 className="text-lg font-bold">{title}</h3>
            {subtitle && <p className="text-sm opacity-90 mt-0.5">{subtitle}</p>}
          </div>
        </div>
        <button
          onClick={onClose}
          disabled={disabled}
          aria-label="Fermer"
          className="p-2 hover:bg-white/10 rounded-lg transition-colors disabled:opacity-40"
        >
          <FiX size={20} />
        </button>
      </div>
      <div className="h-px bg-gray-200" />
    </div>
  );
};

// ── Modal d'édition de l'en-tête (commission) ─────────────────────────────────
// Avant d'enregistrer une nouvelle commission, on charge l'impact (devis / billets qui l'utilisent).
// S'ils existent, l'agent est averti et doit saisir un motif (le backend refuse sinon : 400 MOTIF_OBLIGATOIRE).
interface ModalEditionProps {
  entete: ProspectionEntete;
  modalCommission: number;
  setModalCommission: (val: number) => void;
  isSaving: boolean;
  onClose: () => void;
  onSave: (motif?: string) => void;
  clientFacture?: any;
  libelleFournisseur: string;
}

const pctTxt = (v: number | null | undefined) => `${Number(v ?? 0).toLocaleString('fr-FR', { maximumFractionDigits: 2 })} %`;

function ModalEditionEntete({
  entete, modalCommission, setModalCommission, isSaving, onClose, onSave, clientFacture, libelleFournisseur,
}: ModalEditionProps) {
  const [impact, setImpact] = useState<{ data: ImpactCommission | null; loading: boolean; error: string | null }>({
    data: null, loading: true, error: null,
  });
  const [motif, setMotif] = useState('');
  const [voirHistorique, setVoirHistorique] = useState(false);
  useEscapeKey(!isSaving && !voirHistorique, onClose);

  useEffect(() => {
    let annule = false;
    chargerImpactCommission(entete.id).then(
      (data) => { if (!annule) setImpact({ data, loading: false, error: null }); },
      (err) => { if (!annule) setImpact({ data: null, loading: false, error: messageErreurApi(err, "L'impact n'a pas pu être vérifié") }); },
    );
    return () => { annule = true; };
  }, [entete.id]);

  const modifiee = Number(modalCommission) !== Number(entete.commissionAppliquer);
  // Si l'impact n'a pas pu être chargé, on demande le motif par prudence
  const motifObligatoire = modifiee && (impact.data ? impact.data.motifObligatoire : !impact.loading);
  const motifValide = motif.trim().length >= MOTIF_MIN;
  const peutEnregistrer = !isSaving && !(modifiee && impact.loading) && (!motifObligatoire || motifValide);
  const d = impact.data;

  const inputCls = "w-full px-4 py-2.5 text-sm bg-white border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none transition-all disabled:opacity-50 disabled:cursor-not-allowed";
  const labelCls = "block text-xs font-semibold text-gray-700 uppercase tracking-wider mb-2";

  return (
    <Backdrop>
      <div className="bg-white rounded-xl shadow-xl w-full max-w-2xl max-h-[90vh] overflow-y-auto">
        <ModalHeader
          icon={<FiEdit3 size={18} />}
          title="Modifier l'en-tête"
          subtitle={`N° ${entete.numeroEntete}`}
          onClose={onClose}
          disabled={isSaving}
          accentColor="blue"
        />

        <div className="p-6 space-y-6">
          <ClientHighlight clientFacture={clientFacture} />

          <div>
            <h4 className="text-sm font-semibold text-gray-900 mb-4">Détails de l'en-tête</h4>
            <div className="grid grid-cols-2 gap-4">
              <ReadField label="N° En-tête" value={entete.numeroEntete} />
              <ReadField label="Type de vol" value={entete.typeVol} />
              <ReadField label={libelleFournisseur} value={entete.fournisseur?.libelle} />
              <ReadField label="Crédit" value={formatCredit(entete.credit)} />
            </div>
          </div>

          {/* Commission */}
          <div className="bg-gray-50 rounded-lg p-5 border border-gray-200">
            <div className="mb-4 flex items-center justify-between gap-3">
              <h4 className="text-sm font-semibold text-gray-900">Commission</h4>
              <button type="button" onClick={() => setVoirHistorique(true)}
                className="text-xs font-medium text-blue-600 hover:text-blue-800 hover:underline">
                Voir l'historique
              </button>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <ReadField label="Commission proposée" value={`${entete.commissionPropose}%`} />
              <div>
                <label className={labelCls}>
                  Commission appliquée <span className="text-red-500">*</span>
                </label>
                <div className="relative">
                  <input
                    type="number" step="0.01" min="0"
                    value={modalCommission}
                    onChange={(e) => setModalCommission(Number(e.target.value) || 0)}
                    className={`${inputCls} pr-10 font-semibold text-blue-600`}
                    disabled={isSaving}
                  />
                  <FiPercent size={16} className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" />
                </div>
              </div>
            </div>

            {/* Utilisation actuelle de la commission */}
            {impact.loading && <p className="mt-4 text-xs text-gray-400">Vérification des devis et billets liés…</p>}
            {!impact.loading && d && (d.devis.length > 0 || d.billets.length > 0) && !modifiee && (
              <p className="mt-4 text-xs text-gray-500">
                Utilisée par {[
                  d.billets.length ? `${d.billets.length} billet${d.billets.length > 1 ? 's' : ''}` : '',
                  d.devis.length ? `${d.devis.length} devis` : '',
                ].filter(Boolean).join(' et ')}. Une modification demandera un motif.
              </p>
            )}
          </div>

          {/* Alerte d'impact + motif */}
          {modifiee && !impact.loading && (
            motifObligatoire ? (
              <div className="rounded-lg border border-amber-300 bg-amber-50 p-4">
                <div className="flex gap-3">
                  <FiAlertCircle size={18} className="mt-0.5 shrink-0 text-amber-600" />
                  <div className="min-w-0 flex-1 text-sm text-amber-900">
                    {d ? (
                      <>
                        <p className="font-semibold">Cette commission est déjà utilisée.</p>
                        <ul className="mt-2 space-y-1 text-tableau">
                          {d.billets.map((b) => (
                            <li key={b.id}>Billet <span className="font-mono font-semibold">{b.numeroBillet}</span> : garde {pctTxt(b.commissionAppliquer)}</li>
                          ))}
                          {d.devis.map((x) => (
                            <li key={x.id}>Devis <span className="font-mono font-semibold">{x.reference}</span> : garde {pctTxt(x.commissionAppliquer)}</li>
                          ))}
                        </ul>
                        <p className="mt-2 text-tableau">
                          {d.lignesLibres.length > 0
                            ? <>Seules les lignes libres prendront {pctTxt(modalCommission)} : <span className="font-mono">{d.lignesLibres.map((l) => l.numeroDosRef).join(', ')}</span>, ainsi que les nouvelles lignes.</>
                            : <>Aucune ligne existante n'est recalculée : seules les nouvelles lignes prendront {pctTxt(modalCommission)}.</>}
                        </p>
                        <p className="mt-1 text-xs text-amber-700">Les administrateurs seront avertis de ce changement.</p>
                      </>
                    ) : (
                      <p>{impact.error} — un motif est demandé par précaution.</p>
                    )}

                    <label className="mt-3 block text-xs font-semibold uppercase tracking-wide text-amber-900">
                      Motif de la modification <span className="text-red-600">*</span>
                    </label>
                    <textarea
                      value={motif} onChange={(e) => setMotif(e.target.value)} disabled={isSaving} rows={2}
                      placeholder="Ex. : nouvelle négociation avec la compagnie"
                      className="mt-1 w-full rounded-md border border-amber-300 bg-white px-3 py-2 text-sm text-slate-800 outline-none focus:ring-2 focus:ring-amber-200"
                    />
                    <p className={`mt-1 text-2xs ${motifValide ? 'text-amber-700' : 'text-amber-800'}`}>
                      {motifValide ? 'Motif enregistré dans l\'historique.' : `${MOTIF_MIN} caractères minimum (${motif.trim().length}/${MOTIF_MIN}).`}
                    </p>
                  </div>
                </div>
              </div>
            ) : (
              <div>
                <label className={labelCls}>Motif (facultatif)</label>
                <input type="text" value={motif} onChange={(e) => setMotif(e.target.value)} disabled={isSaving}
                  placeholder="Ex. : erreur de saisie" className={inputCls} />
                <p className="mt-1 text-2xs text-gray-500">Aucun devis ni billet n'utilise cette commission : toutes les lignes seront recalculées.</p>
              </div>
            )
          )}
        </div>

        <div className="px-6 py-4 border-t border-gray-200 bg-gray-50 flex justify-end gap-3 rounded-b-xl">
          <Button variant="secondary" onClick={onClose} disabled={isSaving}>Annuler</Button>
          <Button
            variant="primary"
            onClick={() => onSave(motif.trim() || undefined)}
            disabled={!peutEnregistrer}
            icon={isSaving
              ? <span className="w-4 h-4 border-2 border-white/40 border-t-white rounded-full animate-spin" />
              : <FiSave size={16} />}
          >
            {isSaving ? 'Sauvegarde...' : 'Enregistrer'}
          </Button>
        </div>
      </div>

      {voirHistorique && (
        <HistoriqueCommissionModal enteteId={entete.id} numeroEntete={entete.numeroEntete} onClose={() => setVoirHistorique(false)} />
      )}
    </Backdrop>
  );
}

// ── Composant principal ───────────────────────────────────────────────────────
export default function ProspectionModals({
  selectedEntete,
  modalCommission,
  setModalCommission,
  isSaving,
  onCloseEdit,
  onSaveEdit,
  showCreateModal,
  newEntete,
  setNewEntete,
  isCreating,
  fournisseurs,
  clientFacture,
  fournisseursLoading,
  onCloseCreate,
  onConfirmCreate,
  terme = 'fournisseur',
}: ProspectionModalsProps) {
  const T = TERMES_FOURNISSEUR[terme];
  const dispatch = useDispatch<AppDispatch>();

  const { lastComment, confirmed } = useSelector(
    (state: RootState) => state.fournisseurCommentaire
  );

  const upper = lastComment?.alerte?.toUpperCase() ?? '';
  const isBlocked = upper === 'TRES_ELEVE' || (upper === 'ELEVE' && !confirmed);

  // Classes communes
  const inputCls = "w-full px-4 py-2.5 text-sm bg-white border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none transition-all disabled:opacity-50 disabled:cursor-not-allowed";
  const labelCls = "block text-xs font-semibold text-gray-700 uppercase tracking-wider mb-2";

  return (
    <>
      {/* ════════════════════════════════════════
          MODAL ÉDITION
      ════════════════════════════════════════ */}
      {selectedEntete && (
        <ModalEditionEntete
          key={selectedEntete.id}
          entete={selectedEntete}
          modalCommission={modalCommission}
          setModalCommission={setModalCommission}
          isSaving={isSaving}
          onClose={onCloseEdit}
          onSave={onSaveEdit}
          clientFacture={clientFacture}
          libelleFournisseur={T.label}
        />
      )}

      {/* ════════════════════════════════════════
          MODAL CRÉATION
      ════════════════════════════════════════ */}
      <CreateEnteteModal
        isOpen={showCreateModal}
        onClose={onCloseCreate}
        onSubmit={onConfirmCreate}
        loading={isCreating}
        submitDisabled={!newEntete.fournisseurId || isBlocked}
        submitLabel="Créer la prospection"
      >
        {/* Section Client facturé - mise en évidence */}
        <ClientHighlight clientFacture={clientFacture} />

        {/* Section Fournisseur */}
        <div>
          <label className={labelCls}>
            {T.label} <span className="text-red-500">*</span>
          </label>
          {fournisseursLoading ? (
            <div className="flex items-center gap-2 px-4 py-3 bg-gray-50 rounded-lg border border-gray-300">
              <span className="w-4 h-4 border-2 border-gray-300 border-t-gray-600 rounded-full animate-spin" />
              <span className="text-sm text-gray-500">Chargement des {T.pluriel}…</span>
            </div>
          ) : (
            <select
              value={newEntete.fournisseurId}
              onChange={(e) => {
                const id = e.target.value;
                setNewEntete({ ...newEntete, fournisseurId: id });
                if (id) dispatch(fetchLastCommentaireFournisseur(id));
                else dispatch(clearCommentaireFournisseur());
              }}
              className={inputCls}
              required
              disabled={isCreating}
            >
              <option value="">{T.choisir}</option>
              {fournisseurs.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.code} — {f.libelle}
                </option>
              ))}
            </select>
          )}
        </div>

        {/* Section Crédit et Type de vol */}
        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className={labelCls}>Crédit</label>
            <select
              value={newEntete.credit}
              onChange={(e) => setNewEntete({ ...newEntete, credit: e.target.value })}
              className={inputCls}
              disabled={isCreating}
            >
              {/* Une seule option par crédit ; celle du client est marquée « recommandé » */}
              {[
                ...CREDIT_OPTIONS,
                ...(clientFacture?.creditdefault && !CREDIT_OPTIONS.includes(clientFacture.creditdefault)
                  ? [clientFacture.creditdefault]
                  : []),
              ].map((value) => (
                <option key={value} value={value}>
                  {formatCredit(value)}
                  {value === clientFacture?.creditdefault ? ' (recommandé)' : ''}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className={labelCls}>Type de vol</label>
            <select
              value={newEntete.typeVol}
              onChange={(e) => setNewEntete({ ...newEntete, typeVol: e.target.value })}
              className={inputCls}
              disabled={isCreating}
            >
              <option value="">— Choisir un type —</option>
              <option value="NATIONAL">Vol national</option>
              <option value="LONG_COURRIER">Long courrier</option>
              <option value="REGIONAL">Vol régional</option>
            </select>
          </div>
        </div>

        {/* Message d'alerte si bloqué */}
        {isBlocked && (
          <div className="flex items-start gap-3 bg-red-50 border border-red-200 rounded-lg p-4">
            <FiAlertCircle size={18} className="text-red-600 flex-shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-semibold text-red-900 mb-0.5">{T.bloque}</p>
              <p className="text-xs text-red-700">
                {T.ce} présente une alerte de niveau élevé. La création est désactivée pour cette prospection.
              </p>
            </div>
          </div>
        )}
      </CreateEnteteModal>

      <FournisseurAlerteBadge terme={terme} />
    </>
  );
}