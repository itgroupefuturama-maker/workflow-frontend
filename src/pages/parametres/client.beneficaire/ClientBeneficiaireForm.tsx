import { useEffect, useRef, useState } from 'react';
// import { useMemo } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { useNavigate, useParams } from 'react-router-dom';
// Paramètres généraux et associations client facturé désormais gérés via Odoo :
// ces deux blocs passent en lecture seule. Le reste de la page (identité,
// documents, Google Calendar) reste géré dans notre application.
// import {
//   updateClientBeneficiaire,
//   fetchClientBeneficiaires,
// } from '../../../app/back_office/clientBeneficiairesSlice';
// import {
//   addBeneficiaireToClientFacture,
//   removeBeneficiaireFromClientFacture,
// } from '../../../app/back_office/clientFacturesSlice';
import {
  createClientBeneficiaireInfos,
  fetchClientBeneficiaireInfos,
  updateClientBeneficiaireInfo,
  type ClientBeneficiaireInfo,
  type TypeDocIdentite,
} from '../../../app/portail_client/clientBeneficiaireInfosSlice';
import { fetchGoogleCalendarAuthUrl } from '../../../app/front_office/parametre_utilisateur/userSlice';
import type { RootState, AppDispatch } from '../../../app/store';
import { urlFichier } from '../../../service/env';
import { toast } from '../../../components/Toast/toast';
import { champsManquantsIdentite, datesDocumentObligatoires } from '../../../utils/documentIdentite';
import QualiteBeneficiaireChamp from '../../front_office/dossiers-communs/module.parametre/Package/QualiteBeneficiaireChamp';
import {
  FiArrowLeft, FiLoader, FiCheck, FiFileText, FiUpload, FiEdit2,
} from 'react-icons/fi';
// import { FiTrash2, FiSearch, FiPlus } from 'react-icons/fi';

const useAppDispatch = () => useDispatch<AppDispatch>();

// ── Helpers ────────────────────────────────────────────────────────────────

function getMonthsUntilExpiry(dateStr: string): number {
  return (new Date(dateStr).getTime() - Date.now()) / (1000 * 60 * 60 * 24 * 30.44);
}

/** Validité d'un document : libellé + couleur (mêmes seuils que la barre de couleur) */
function etatValidite(dateValiditeDoc?: string | null): { texte: string; cls: string } {
  if (!dateValiditeDoc) return { texte: 'Validité inconnue', cls: 'bg-slate-100 text-slate-500 ring-slate-200' };
  const m = getMonthsUntilExpiry(dateValiditeDoc);
  if (m < 0) return { texte: 'Expiré', cls: 'bg-red-50 text-red-700 ring-red-200' };
  const mois = Math.floor(m);
  const reste = mois < 1 ? "moins d'un mois" : `${mois} mois`;
  if (m < 3) return { texte: `Expire dans ${reste}`, cls: 'bg-red-50 text-red-700 ring-red-200' };
  if (m < 9) return { texte: `Expire dans ${reste}`, cls: 'bg-orange-50 text-orange-700 ring-orange-200' };
  if (m < 12) return { texte: `Expire dans ${reste}`, cls: 'bg-yellow-50 text-yellow-800 ring-yellow-200' };
  return { texte: 'Valide', cls: 'bg-emerald-50 text-emerald-700 ring-emerald-200' };
}

const CLIENT_TYPE_LABELS: Record<string, string> = { ADULTE: 'Adulte', ENFANT: 'Enfant', BEBE: 'Bébé', JEUNE: 'Jeune' };

function formatDate(s?: string | null) {
  if (!s) return '—';
  return new Date(s).toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric' });
}

const DOC_LABEL: Record<string, string> = {
  PASSEPORT: 'Passeport',
  CIN: 'CIN',
  LAISSE_PASSER: 'Laissez-passer',
  OCI: 'OCI (Inde)',
};

const toISO = (d: string) => (d ? `${d}T00:00:00.000Z` : '');

const STATUT_LABELS: Record<string, string> = {
  ACTIF: 'Actif',
  INACTIF: 'Inactif',
};

const TYPE_CLIENT_LABELS: Record<string, string> = {
  SIMPLE: 'Simple',
  GOLD: 'Gold',
  SILVER: 'Silver',
  BRONZE: 'Bronze',
  VIP: 'VIP',
};

// ── Sous-composants ──────────────────────────────────────────────────────────

const SectionLabel = ({ children }: { children: React.ReactNode }) => (
  <p className="mb-3 text-2xs font-semibold uppercase tracking-wide text-slate-400">{children}</p>
);

const Field: React.FC<{ label: string; children: React.ReactNode; span?: number }> = ({ label, children, span }) => (
  <div className={span ? `col-span-${span}` : ''}>
    <label className="mb-1 block text-xs text-slate-500">{label}</label>
    {children}
  </div>
);

const inputCls =
  'h-9 w-full px-3 text-tableau bg-white border border-slate-200 rounded-md ' +
  'focus:outline-none focus:ring-2 focus:ring-slate-200 focus:border-slate-300 transition-all ' +
  'placeholder:text-slate-300 text-slate-800';

// ── Page principale ──────────────────────────────────────────────────────────

export default function ClientBeneficiaireFormPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const dispatch = useAppDispatch();

  const { data: beneficiaires } = useSelector((s: RootState) => s.clientBeneficiaires);
  // const { data: clientFactures } = useSelector((s: RootState) => s.clientFactures);
  const { list: infosList, loadingList: loadingInfosList, loading: loadingInfoSave } = useSelector(
    (s: RootState) => s.clientBeneficiaireInfos
  );

  const currentBeneficiaire = beneficiaires.find((b) => b.id === id);

  const [loadingAuth, setLoadingAuth] = useState(false);
  // const [isSavingParams, setIsSavingParams] = useState(false);
  const [isSavingInfo, setIsSavingInfo] = useState(false);
  // const [searchFacture, setSearchFacture] = useState('');
  const [editingInfo, setEditingInfo] = useState<ClientBeneficiaireInfo | null>(null);

  // Paramètres du bénéficiaire (libellé, statut, type) : lecture seule, gérés dans Odoo
  const formRef = useRef<HTMLFormElement>(null);

  // ── Colonne gauche : informations complémentaires ──
  const [prenom, setPrenom] = useState('');
  const [nom, setNom] = useState('');
  const [nationalite, setNationalite] = useState('');
  const [clientType, setClientType] = useState<'ADULTE' | 'ENFANT' | 'BEBE' | 'JEUNE'>('ADULTE');
  const [typeDoc, setTypeDoc] = useState<TypeDocIdentite>('PASSEPORT');
  const [referenceDoc, setReferenceDoc] = useState('');
  const [dateDelivranceDoc, setDateDelivranceDoc] = useState('');
  const [dateValiditeDoc, setDateValiditeDoc] = useState('');
  const [dateNaissance, setDateNaissance] = useState('');
  const [whatsapp, setWhatsapp] = useState('');
  const [tel, setTel] = useState('');
  const [document, setDocument] = useState<File | null>(null);

  useEffect(() => {
    if (id) dispatch(fetchClientBeneficiaireInfos(id));
  }, [id, dispatch]);

  useEffect(() => {
    if (!editingInfo) return;
    setPrenom(editingInfo.prenom);
    setNom(editingInfo.nom);
    setNationalite(editingInfo.nationalite || '');
    setClientType(editingInfo.clientType ?? 'ADULTE');
    setTypeDoc(editingInfo.typeDoc as TypeDocIdentite);
    setReferenceDoc(editingInfo.referenceDoc);
    setDateDelivranceDoc(editingInfo.dateDelivranceDoc.split('T')[0]);
    setDateValiditeDoc(editingInfo.dateValiditeDoc.split('T')[0]);
    setDateNaissance(editingInfo.dateNaissance?.split('T')[0] ?? '');
    setWhatsapp(editingInfo.whatsapp ?? '');
    setTel(editingInfo.tel ?? '');
    setDocument(null);
  }, [editingInfo]);

  // const hasParamsChanges = useMemo(() => {
  //   if (!currentBeneficiaire) return false;
  //   return (
  //     libelle !== currentBeneficiaire.libelle ||
  //     statut !== currentBeneficiaire.statut ||
  //     typeClient !== currentBeneficiaire.typeClient
  //   );
  // }, [libelle, statut, typeClient, currentBeneficiaire]);

  // const isParamsInvalid = !libelle.trim();

  // const availableClientFactures = useMemo(() => {
  //   const linkedIds = currentBeneficiaire?.factures.map((f) => f.clientFacture.id) || [];
  //   return clientFactures.filter(
  //     (cf) =>
  //       !linkedIds.includes(cf.id) &&
  //       (cf.libelle.toLowerCase().includes(searchFacture.toLowerCase()) ||
  //         cf.code.toLowerCase().includes(searchFacture.toLowerCase()))
  //   );
  // }, [clientFactures, currentBeneficiaire, searchFacture]);

  const notify = (text: string, isError = false) => {
    if (isError) toast.error(text);
    else toast.success(text);
  };

  // ── Actions : paramètres généraux — désactivées, gérées via Odoo désormais ──
  // const handleSaveParams = async () => {
  //   if (!currentBeneficiaire) return;
  //   setIsSavingParams(true);
  //   const result = await dispatch(
  //     updateClientBeneficiaire({ id: currentBeneficiaire.id, libelle, statut, typeClient })
  //   );
  //   if (updateClientBeneficiaire.fulfilled.match(result)) {
  //     notify('Paramètres enregistrés.');
  //   } else {
  //     notify('Erreur lors de la sauvegarde des paramètres.', true);
  //   }
  //   setIsSavingParams(false);
  // };

  // const handleAddClientFacture = async (clientFactureId: string) => {
  //   const result = await dispatch(addBeneficiaireToClientFacture({ id: clientFactureId, beneficiaireId: id! }));
  //   if (addBeneficiaireToClientFacture.fulfilled.match(result)) notify('Association réussie.');
  //   await dispatch(fetchClientBeneficiaires());
  // };

  // const handleRemoveClientFacture = async (clientFactureId: string) => {
  //   const result = await dispatch(removeBeneficiaireFromClientFacture({ id: clientFactureId, beneficiaireId: id! }));
  //   if (removeBeneficiaireFromClientFacture.fulfilled.match(result)) notify('Association supprimée.');
  //   await dispatch(fetchClientBeneficiaires());
  // };

  const handleConnectGoogle = async () => {
    if (!id) return;
    setLoadingAuth(true);
    try {
      const url = await dispatch(fetchGoogleCalendarAuthUrl(id)).unwrap();
      window.open(url, '_blank', 'noopener,noreferrer');
    } catch {
      toast.error('Impossible de récupérer le lien Google Calendar');
    } finally {
      setLoadingAuth(false);
    }
  };

  // ── Actions : informations complémentaires ──
  const handleSubmitInfo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!id) return;
    // Naissance toujours obligatoire ; délivrance / validité sauf pour une CIN (2026-12-18_DOCUMENTS_CIN_ET_LAISSEZ_PASSER)
    const manquants = champsManquantsIdentite({ typeDoc, dateNaissance, dateDelivranceDoc, dateValiditeDoc });
    if (manquants.length) { toast.warning(`À remplir : ${manquants.join(', ')}`); return; }
    setIsSavingInfo(true);

    const payload = {
      prenom,
      nom,
      nationalite: nationalite || '',
      clientType,
      typeDoc,
      referenceDoc,
      dateDelivranceDoc: toISO(dateDelivranceDoc),
      dateValiditeDoc: toISO(dateValiditeDoc),
      dateNaissance: dateNaissance ? toISO(dateNaissance) : undefined,
      whatsapp: whatsapp || undefined,
      tel: tel || undefined,
      document: document || undefined,
    };

    if (editingInfo) {
      const result = await dispatch(updateClientBeneficiaireInfo({ id: editingInfo.id, ...payload }));
      if (updateClientBeneficiaireInfo.fulfilled.match(result)) {
        notify('Informations mises à jour.');
        setEditingInfo(null);
      } else if (updateClientBeneficiaireInfo.rejected.match(result)) {
        notify((result.payload as string) || 'Une erreur est survenue.', true);
      }
    } else {
      const result = await dispatch(createClientBeneficiaireInfos({ clientbeneficiaireId: id, ...payload }));
      if (createClientBeneficiaireInfos.fulfilled.match(result)) {
        notify('Informations enregistrées.');
        setEditingInfo(null);
      } else if (createClientBeneficiaireInfos.rejected.match(result)) {
        notify((result.payload as string) || 'Une erreur est survenue.', true);
      }
    }

    setIsSavingInfo(false);
    setDocument(null);
    setDateNaissance('');
  };

  const handleEditInfo = (info: ClientBeneficiaireInfo) => {
    setEditingInfo(info);
    formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  if (!currentBeneficiaire) {
    return (
      <div className="flex h-full items-center justify-center bg-slate-50 text-tableau text-slate-400">
        <FiLoader className="mr-2 animate-spin" size={16} /> Chargement…
      </div>
    );
  }

  // Les anciens formulaires (paramètres, association des clients facturés) sont dans l'historique git.
  const statut = currentBeneficiaire.statut;
  const typeClient = currentBeneficiaire.typeClient;
  const carteCls = 'rounded-lg border border-slate-200 bg-white shadow-sm';
  const badge = 'inline-flex items-center rounded-full px-2 py-0.5 text-2xs font-medium ring-1 ring-inset';

  return (
    <div className="flex h-full flex-col overflow-hidden bg-slate-50 font-sans text-sm text-slate-900">

      {/* ── En-tête ── */}
      <header className="shrink-0 border-b border-slate-200 bg-white px-6 py-4">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4">
          <div className="flex min-w-0 items-center gap-4">
            <button type="button" onClick={() => navigate(-1)} title="Retour"
              className="rounded-lg p-2 text-slate-400 transition-all hover:bg-slate-100 hover:text-slate-900">
              <FiArrowLeft size={18} />
            </button>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="truncate text-lg font-semibold tracking-tight text-slate-900">{currentBeneficiaire.libelle}</h1>
                <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-2xs font-medium text-slate-600">{currentBeneficiaire.code}</span>
                <span className={`${badge} ${statut === 'ACTIF' ? 'bg-emerald-50 text-emerald-700 ring-emerald-200' : 'bg-slate-100 text-slate-500 ring-slate-200'}`}>
                  {STATUT_LABELS[statut] ?? (statut === 'CREER' ? 'Créé' : statut)}
                </span>
                {typeClient && (
                  <span className={`${badge} bg-white text-slate-600 ring-slate-200`}>{TYPE_CLIENT_LABELS[typeClient] ?? typeClient}</span>
                )}
              </div>
              <p className="text-xs text-slate-500">Fiche du bénéficiaire : identité, documents et clients facturés.</p>
            </div>
          </div>
          <button type="button" onClick={handleConnectGoogle} disabled={loadingAuth}
            className="flex h-9 items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-600 hover:bg-slate-50 disabled:opacity-50">
            {loadingAuth && <FiLoader size={13} className="animate-spin" />}
            Connecter Google Calendar
          </button>
        </div>
      </header>

      <main className="min-h-0 flex-1 overflow-y-auto px-6 py-6">
        <div className="mx-auto grid max-w-6xl grid-cols-1 items-start gap-6 lg:grid-cols-12">

          {/* ── Colonne gauche : paramètres + clients facturés (lecture seule) ── */}
          <div className="space-y-6 lg:col-span-4">
            <section className={carteCls}>
              <div className="border-b border-slate-100 px-5 py-3.5">
                <h2 className="text-sm font-semibold text-slate-900">Paramètres</h2>
                <p className="text-xs text-slate-500">Gérés dans Odoo.</p>
              </div>
              <dl className="divide-y divide-slate-100 px-5">
                <div className="flex items-center justify-between gap-3 py-2.5">
                  <dt className="text-xs text-slate-500">Libellé</dt>
                  <dd className="truncate text-tableau font-medium text-slate-900">{currentBeneficiaire.libelle}</dd>
                </div>
                <div className="flex items-center justify-between gap-3 py-2.5">
                  <dt className="text-xs text-slate-500">Statut</dt>
                  <dd className="text-tableau text-slate-800">{STATUT_LABELS[statut] ?? (statut === 'CREER' ? 'Créé' : statut)}</dd>
                </div>
                <div className="flex items-center justify-between gap-3 py-2.5">
                  <dt className="text-xs text-slate-500">Type client</dt>
                  <dd className="text-tableau text-slate-800">{typeClient ? (TYPE_CLIENT_LABELS[typeClient] ?? typeClient) : '—'}</dd>
                </div>
                {/* Qualité (Médecin…) : gérée chez nous, pas dans Odoo (packages billet) */}
                <div className="flex items-center justify-between gap-3 py-2.5">
                  <dt className="text-xs text-slate-500">Qualité</dt>
                  <dd>
                    <QualiteBeneficiaireChamp
                      key={currentBeneficiaire.id}
                      clientbeneficiaireId={currentBeneficiaire.id}
                      qualiteId={currentBeneficiaire.qualiteId}
                      qualite={currentBeneficiaire.qualite}
                    />
                  </dd>
                </div>
              </dl>
            </section>

            <section className={carteCls}>
              <div className="border-b border-slate-100 px-5 py-3.5">
                <h2 className="text-sm font-semibold text-slate-900">
                  Clients facturés <span className="ml-1 font-normal text-slate-400">{currentBeneficiaire.factures.length}</span>
                </h2>
              </div>
              {currentBeneficiaire.factures.length === 0 ? (
                <p className="px-5 py-8 text-center text-tableau text-slate-400">Aucun client facturé associé.</p>
              ) : (
                <ul className="max-h-72 divide-y divide-slate-100 overflow-y-auto">
                  {currentBeneficiaire.factures.map((f) => (
                    <li key={f.clientFacture.id}>
                      <button type="button" onClick={() => navigate(`/parametre/client-facture/${f.clientFacture.id}`)}
                        className="flex w-full items-center justify-between gap-3 px-5 py-2.5 text-left hover:bg-slate-50"
                        title="Ouvrir le client facturé">
                        <span className="min-w-0">
                          <span className="block truncate text-tableau font-medium text-slate-900">{f.clientFacture.libelle}</span>
                          <span className="font-mono text-2xs text-slate-400">{f.clientFacture.code}</span>
                        </span>
                        <span className="text-slate-300" aria-hidden="true">→</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>

          {/* ── Colonne droite : saisie + historique ── */}
          <div className="space-y-6 lg:col-span-8">
            <form ref={formRef} onSubmit={handleSubmitInfo} className={`${carteCls} scroll-mt-4 overflow-hidden ${editingInfo ? 'ring-2 ring-amber-200' : ''}`}>
              <div className="flex items-center justify-between gap-3 border-b border-slate-100 px-5 py-3.5">
                <div>
                  <h2 className="text-sm font-semibold text-slate-900">
                    {editingInfo ? `Modifier — ${editingInfo.prenom} ${editingInfo.nom}` : 'Nouvelle saisie'}
                  </h2>
                  <p className="text-xs text-slate-500">Identité, document de voyage et contact du passager.</p>
                </div>
                {editingInfo && (
                  <span className={`${badge} bg-amber-50 text-amber-700 ring-amber-200`}><FiEdit2 size={11} className="mr-1" /> Modification</span>
                )}
              </div>

              <div className="space-y-5 px-5 py-4">
                <div>
                  <SectionLabel>Identité</SectionLabel>
                  <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
                    <Field label="Prénom *">
                      <input className={inputCls} value={prenom} onChange={(e) => setPrenom(e.target.value)} required />
                    </Field>
                    <Field label="Nom *">
                      <input className={inputCls} value={nom} onChange={(e) => setNom(e.target.value)} required />
                    </Field>
                    <Field label="Nationalité">
                      <input className={inputCls} value={nationalite} onChange={(e) => setNationalite(e.target.value)} />
                    </Field>
                    <Field label="Type de passager">
                      <select className={inputCls} value={clientType} onChange={(e) => setClientType(e.target.value as typeof clientType)}>
                        <option value="ADULTE">Adulte</option>
                        <option value="ENFANT">Enfant</option>
                        <option value="BEBE">Bébé</option>
                        <option value="JEUNE">Jeune</option>
                      </select>
                    </Field>
                    <Field label="Date de naissance *">
                      <input type="date" className={inputCls} value={dateNaissance} onChange={(e) => setDateNaissance(e.target.value)} />
                    </Field>
                  </div>
                </div>

                <div className="border-t border-slate-100 pt-4">
                  <SectionLabel>Document de voyage</SectionLabel>
                  <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
                    <Field label="Type">
                      <select className={inputCls} value={typeDoc} onChange={(e) => setTypeDoc(e.target.value as typeof typeDoc)}>
                        <option value="PASSEPORT">Passeport</option>
                        <option value="CIN">CIN</option>
                        <option value="LAISSE_PASSER">Laissez-passer</option>
                        <option value="OCI">OCI (Inde) — pas un document de voyage</option>
                      </select>
                    </Field>
                    <Field label="Référence">
                      <input className={`${inputCls} font-mono`} value={referenceDoc} onChange={(e) => setReferenceDoc(e.target.value)} />
                    </Field>
                    <Field label={datesDocumentObligatoires(typeDoc) ? 'Délivré le *' : 'Délivré le (facult.)'}>
                      <input type="date" className={inputCls} value={dateDelivranceDoc} onChange={(e) => setDateDelivranceDoc(e.target.value)} />
                    </Field>
                    <Field label={datesDocumentObligatoires(typeDoc) ? "Valide jusqu'au *" : "Valide jusqu'au (facult.)"}>
                      <input type="date" className={inputCls} value={dateValiditeDoc} onChange={(e) => setDateValiditeDoc(e.target.value)} />
                    </Field>
                  </div>
                  {dateValiditeDoc && (
                    <p className="mt-2"><span className={`${badge} ${etatValidite(dateValiditeDoc).cls}`}>{etatValidite(dateValiditeDoc).texte}</span></p>
                  )}
                </div>

                <div className="border-t border-slate-100 pt-4">
                  <SectionLabel>Contact et pièce jointe</SectionLabel>
                  <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
                    <Field label="WhatsApp">
                      <input type="tel" className={inputCls} value={whatsapp} onChange={(e) => setWhatsapp(e.target.value)} />
                    </Field>
                    <Field label="Téléphone">
                      <input type="tel" className={inputCls} value={tel} onChange={(e) => setTel(e.target.value)} />
                    </Field>
                    <div className="col-span-2">
                      <label className="mb-1 block text-xs text-slate-500">Document (PDF)</label>
                      <label className="flex h-9 w-full cursor-pointer items-center gap-2 rounded-md border border-dashed border-slate-300 bg-slate-50 px-3 transition-colors hover:border-slate-400 hover:bg-slate-100">
                        <FiUpload size={14} className="shrink-0 text-slate-400" />
                        <span className="truncate text-xs text-slate-600">
                          {document ? document.name : editingInfo?.document ? 'Fichier existant — cliquer pour remplacer' : 'Choisir un PDF'}
                        </span>
                        <input type="file" accept=".pdf" className="hidden" onChange={(e) => e.target.files && setDocument(e.target.files[0])} />
                      </label>
                    </div>
                  </div>
                </div>
              </div>

              <div className="flex justify-end gap-2 border-t border-slate-100 bg-slate-50 px-5 py-3">
                {editingInfo && (
                  <button type="button" onClick={() => setEditingInfo(null)}
                    className="h-9 rounded-lg border border-slate-200 bg-white px-4 text-xs font-medium text-slate-600 hover:bg-slate-50">
                    Annuler
                  </button>
                )}
                <button type="submit" disabled={isSavingInfo || loadingInfoSave}
                  className="flex h-9 items-center gap-2 rounded-lg bg-slate-900 px-4 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-50">
                  {isSavingInfo || loadingInfoSave ? <FiLoader size={14} className="animate-spin" /> : <FiCheck size={14} />}
                  {editingInfo ? 'Enregistrer les modifications' : 'Enregistrer'}
                </button>
              </div>
            </form>

            {/* Historique des saisies */}
            <section className={carteCls}>
              <div className="border-b border-slate-100 px-5 py-3.5">
                <h2 className="text-sm font-semibold text-slate-900">
                  Historique des saisies <span className="ml-1 font-normal text-slate-400">{infosList.length}</span>
                </h2>
              </div>
              {loadingInfosList ? (
                <p className="py-8 text-center text-tableau text-slate-400">Chargement…</p>
              ) : infosList.length === 0 ? (
                <p className="py-8 text-center text-tableau text-slate-400">Aucune saisie enregistrée.</p>
              ) : (
                <ul className="divide-y divide-slate-100">
                  {infosList.map((info) => {
                    const v = etatValidite(info.dateValiditeDoc);
                    const enEdition = editingInfo?.id === info.id;
                    return (
                      <li key={info.id} className={`flex items-center gap-3 px-5 py-3 ${enEdition ? 'bg-amber-50/60' : 'hover:bg-slate-50'}`}>
                        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-slate-100 text-2xs font-semibold text-slate-600">
                          {`${info.prenom?.[0] ?? ''}${info.nom?.[0] ?? ''}`.toUpperCase()}
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-tableau font-medium text-slate-900">
                            {info.prenom} {info.nom}
                            {info.clientType && <span className="ml-2 text-xs font-normal text-slate-400">{CLIENT_TYPE_LABELS[info.clientType] ?? info.clientType}</span>}
                          </p>
                          <p className="truncate text-xs text-slate-500">
                            {DOC_LABEL[info.typeDoc] ?? info.typeDoc} <span className="font-mono">{info.referenceDoc}</span> · valide jusqu'au {formatDate(info.dateValiditeDoc)}
                          </p>
                        </div>
                        <span className={`${badge} hidden shrink-0 sm:inline-flex ${v.cls}`}>{v.texte}</span>
                        <div className="flex shrink-0 items-center gap-1">
                          {info.document && (
                            <a href={urlFichier(info.document)} target="_blank" rel="noopener noreferrer" title="Voir le document"
                              className="flex h-8 items-center gap-1 rounded-md px-2 text-xs font-medium text-slate-600 hover:bg-slate-100">
                              <FiFileText size={13} /> PDF
                            </a>
                          )}
                          <button type="button" onClick={() => handleEditInfo(info)}
                            className="h-8 rounded-md border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-600 hover:bg-slate-50">
                            Modifier
                          </button>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          </div>
        </div>
      </main>
    </div>
  );
}
