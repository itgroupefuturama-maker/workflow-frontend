import { useState, useEffect } from 'react';
// import { useMemo } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { useNavigate, useParams } from 'react-router-dom';
// Gestion des clients facturés désormais assurée par l'équipe Odoo :
// cette page n'est plus qu'un écran d'affichage. Les actions de création/modification
// du client et d'ajout/suppression de bénéficiaire sont conservées en commentaire
// ci-dessous pour une éventuelle réactivation future.
// Seule l'assignation du responsable reste gérée dans notre application.
import {
  assignUserToClientFacture,
  updateTypeClientFacture,
  TYPES_CLIENT,
  type TypeClient,
} from '../../../app/back_office/clientFacturesSlice';
import TypeClientBadge from '../../../components/ui/TypeClientBadge';
// import {
//   createClientFacture,
//   updateClientFacture,
//   addBeneficiaireToClientFacture,
//   removeBeneficiaireFromClientFacture,
//   fetchClientFactures,
// } from '../../../app/back_office/clientFacturesSlice';
import type { RootState, AppDispatch } from '../../../app/store';
import { FiArrowLeft, FiLoader, FiSearch, FiX } from 'react-icons/fi';
// import { FiTrash2, FiUserPlus } from 'react-icons/fi';
import { toast } from '../../../components/Toast/toast';
import { peutEtreResponsable } from '../../../utils/responsableDossier';

const useAppDispatch = () => useDispatch<AppDispatch>();

const PROFIL_RISQUE_LABELS: Record<string, string> = {
  FAIBLE: 'Faible',
  MOYEN: 'Moyen',
  ELEVE: 'Élevé',
  TRES_ELEVE: 'Très élevé',
};

const CREDIT_DEFAULT_LABELS: Record<string, string> = {
  CREDIT_0: 'Au comptant (0j)',
  CREDIT_15: 'Crédit 15 jours',
  CREDIT_30: 'Crédit 30 jours',
  CREDIT_60: 'Crédit 60 jours',
  CREDIT_90: 'Crédit 90 jours',
};

const ClientFactureFormPage = () => {
  const { id } = useParams<{ id?: string }>();
  const navigate = useNavigate();
  const dispatch = useAppDispatch();

  const { data: clients } = useSelector((state: RootState) => state.clientFactures);
  // const { data: allBeneficiaires } = useSelector((state: RootState) => state.clientBeneficiaires);
  const { data: users } = useSelector((state: RootState) => state.users);

  const isEdit = !!id;
  const currentClient = clients.find(c => c.id === id);

  // Filtre local de la liste des bénéficiaires rattachés
  const [rechercheBenef, setRechercheBenef] = useState('');

  // const [isSubmitting, setIsSubmitting] = useState(false);
  // const [message, setMessage] = useState({ text: '', isError: false });
  // const [searchTerm, setSearchTerm] = useState('');
  const [selectedUserId, setSelectedUserId] = useState<string | null>(null);
  const [isSavingResponsable, setIsSavingResponsable] = useState(false);
  // Type de client (PLAN_FICHE_CLIENT.md étape 8) — seul champ commercial modifiable ici avec le responsable.
  const [selectedType, setSelectedType] = useState<TypeClient>('SIMPLE');
  const [isSavingType, setIsSavingType] = useState(false);

  const [formData, setFormData] = useState({
    code: 'CLT-001',
    libelle: '',
    profilRisque: 'FAIBLE' as 'FAIBLE' | 'MOYEN' | 'ELEVE' | 'TRES_ELEVE',
    creditdefault: 'CREDIT_0' as 'CREDIT_0' | 'CREDIT_15' | 'CREDIT_30' | 'CREDIT_60' | 'CREDIT_90',
    tauxBase: 0,
    volDomestique: 3,
    volRegional: 2,
    longCourrier: 1,
    auComptant: 0,
    credit15jrs: 0.5,
    credit30jrs: 1,
    credit60jrs: 2,
    credit90jrs: 3,
    statut: 'ACTIF' as 'ACTIF' | 'INACTIF'
  });

  // const hasChanges = useMemo(() => {
  //   if (!isEdit || !currentClient) return true;

  //   const responsableChanged = (currentClient.user?.id || null) !== (selectedUserId || null);
  //   return (
  //     formData.code !== currentClient.code ||
  //     formData.libelle !== currentClient.libelle ||
  //     formData.profilRisque !== currentClient.profilRisque ||
  //     formData.creditdefault !== currentClient.creditdefault ||
  //     formData.tauxBase !== currentClient.tauxBase ||
  //     formData.volDomestique !== currentClient.volDomestique ||
  //     formData.volRegional !== currentClient.volRegional ||
  //     formData.longCourrier !== currentClient.longCourrier ||
  //     formData.auComptant !== currentClient.auComptant ||
  //     formData.credit15jrs !== currentClient.credit15jrs ||
  //     formData.credit30jrs !== currentClient.credit30jrs ||
  //     formData.credit60jrs !== currentClient.credit60jrs ||
  //     formData.credit90jrs !== currentClient.credit90jrs ||
  //     formData.statut !== currentClient.statut ||
  //     responsableChanged
  //   );
  // }, [formData, currentClient, isEdit, selectedUserId]);

  // const isFormInvalid = !formData.libelle.trim() || !formData.code.trim();

  useEffect(() => {
    if (isEdit && currentClient) {
      setFormData({
        code: currentClient.code,
        libelle: currentClient.libelle,
        profilRisque: currentClient.profilRisque,
        // ClientFacture.creditdefault est typé `string` côté slice (src/app/back_office/clientFacturesSlice.ts),
        // mais le domaine réel n'a que ces 5 valeurs — ce sont les seules jamais écrites par ce formulaire
        // (voir les <option> du <select> "Crédit par défaut" plus bas) et donc les seules que l'API peut renvoyer ici.
        creditdefault: currentClient.creditdefault as
          | 'CREDIT_0' | 'CREDIT_15' | 'CREDIT_30' | 'CREDIT_60' | 'CREDIT_90',
        tauxBase: currentClient.tauxBase,
        volDomestique: currentClient.volDomestique,
        volRegional: currentClient.volRegional,
        longCourrier: currentClient.longCourrier,
        auComptant: currentClient.auComptant,
        credit15jrs: currentClient.credit15jrs,
        credit30jrs: currentClient.credit30jrs,
        credit60jrs: currentClient.credit60jrs,
        credit90jrs: currentClient.credit90jrs,
        statut: currentClient.statut
      });
      if (currentClient.user?.id) {
        setSelectedUserId(currentClient.user.id);
      }
      setSelectedType(currentClient.typeClient ?? 'SIMPLE');
    }
  }, [isEdit, currentClient]);

  const typeActuel: TypeClient = currentClient?.typeClient ?? 'SIMPLE';
  const typeChanged = selectedType !== typeActuel;

  const handleUpdateType = async () => {
    if (!isEdit || !id || !typeChanged) return;
    setIsSavingType(true);
    try {
      const res = await dispatch(updateTypeClientFacture({ id, typeClient: selectedType }));
      if (updateTypeClientFacture.fulfilled.match(res)) toast.success('Type de client enregistré');
      else toast.error(res.payload ?? "Le type de client n'a pas pu être enregistré");
    } finally {
      setIsSavingType(false);
    }
  };

  // const handleSubmit = async () => {
  //   setIsSubmitting(true);
  //   setMessage({ text: '', isError: false });

  //   try {
  //     if (isEdit && currentClient) {
  //       await dispatch(updateClientFacture({ id, ...formData }));

  //       const currentResponsibleId = currentClient.user?.id || null;
  //       if (selectedUserId !== currentResponsibleId) {
  //         if (selectedUserId) {
  //           await dispatch(assignUserToClientFacture({ id: id!, userId: selectedUserId }));
  //         }
  //       }

  //       setMessage({ text: 'Client facturé mis à jour avec succès !', isError: false });
  //     } else {
  //       await dispatch(createClientFacture({ ...formData, dateApplication: new Date().toISOString() }));
  //       setMessage({ text: 'Client facturé créé avec succès !', isError: false });
  //     }

  //     setTimeout(() => navigate(-1), 1500);
  //   } catch (err) {
  //     setMessage({ text: 'Erreur lors de l\'enregistrement.', isError: true });
  //   } finally {
  //     setIsSubmitting(false);
  //   }
  // };

  const responsableChanged = (currentClient?.user?.id || null) !== (selectedUserId || null);

  const handleUpdateResponsable = async () => {
    if (!isEdit || !id || !responsableChanged) return;
    setIsSavingResponsable(true);
    try {
      if (selectedUserId) {
        const res = await dispatch(assignUserToClientFacture({ id, userId: selectedUserId }));
        if (assignUserToClientFacture.fulfilled.match(res)) toast.success('Responsable enregistré');
        else toast.error("Le responsable n'a pas pu être enregistré");
      }
    } finally {
      setIsSavingResponsable(false);
    }
  };

  // const handleAddBeneficiaire = async (beneficiaireId: string) => {
  //   if (isEdit) {
  //     setIsSubmitting(true);
  //     const result = await dispatch(addBeneficiaireToClientFacture({ id: id!, beneficiaireId }));
  //     if (addBeneficiaireToClientFacture.fulfilled.match(result)) {
  //       setMessage({ text: 'Bénéficiaire ajouté !', isError: false });
  //       setTimeout(() => setMessage({ text: '', isError: false }), 2000);
  //     }
  //     await dispatch(fetchClientFactures());
  //     setIsSubmitting(false);
  //   }
  // };

  // const handleRemoveBeneficiaire = async (beneficiaireId: string) => {
  //   if (isEdit) {
  //     setIsSubmitting(true);
  //     const result = await dispatch(removeBeneficiaireFromClientFacture({ id: id!, beneficiaireId }));
  //     if (removeBeneficiaireFromClientFacture.fulfilled.match(result)) {
  //       setMessage({ text: 'Bénéficiaire supprimé !', isError: false });
  //       setTimeout(() => setMessage({ text: '', isError: false }), 2000);
  //     }
  //     await dispatch(fetchClientFactures());
  //     setIsSubmitting(false);
  //   }
  // };

  // const availableBeneficiaires = useMemo(() => {
  //   return allBeneficiaires.filter(ben =>
  //     !currentClient?.beneficiaires.some(l => l.clientBeneficiaireId === ben.id) &&
  //     (ben.libelle.toLowerCase().includes(searchTerm.toLowerCase()) || ben.code.toLowerCase().includes(searchTerm.toLowerCase()))
  //   );
  // }, [allBeneficiaires, currentClient, searchTerm]);

  // ── Affichage (lecture seule : les données du client sont gérées dans Odoo) ──
  // Les anciens formulaires de création / modification et d'ajout de bénéficiaires sont dans l'historique git.
  const pct = (v: number | null | undefined) =>
    v === null || v === undefined ? '—' : `${Number(v).toLocaleString('fr-FR', { maximumFractionDigits: 2 })} %`;
  const beneficiaires = currentClient?.beneficiaires ?? [];
  const qB = rechercheBenef.trim().toLowerCase();
  const beneficiairesFiltres = qB
    ? beneficiaires.filter((l) => `${l.clientBeneficiaire?.libelle ?? ''} ${l.clientBeneficiaire?.code ?? ''}`.toLowerCase().includes(qB))
    : beneficiaires;
  const responsable = users.find((u) => u.id === selectedUserId);

  const TAUX_VOL = [
    { id: 'tauxBase', label: 'Taux de base', fort: true },
    { id: 'volDomestique', label: 'Vol domestique' },
    { id: 'volRegional', label: 'Vol régional' },
    { id: 'longCourrier', label: 'Long courrier' },
  ] as const;
  const TAUX_CREDIT = [
    { id: 'auComptant', label: 'Au comptant', credit: 'CREDIT_0' },
    { id: 'credit15jrs', label: '15 jours', credit: 'CREDIT_15' },
    { id: 'credit30jrs', label: '30 jours', credit: 'CREDIT_30' },
    { id: 'credit60jrs', label: '60 jours', credit: 'CREDIT_60' },
    { id: 'credit90jrs', label: '90 jours', credit: 'CREDIT_90' },
  ] as const;

  const carteCls = 'rounded-lg border border-slate-200 bg-white shadow-sm';
  const titreCarteCls = 'text-sm font-semibold text-slate-900';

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
                <h1 className="truncate text-lg font-semibold tracking-tight text-slate-900">
                  {isEdit ? (formData.libelle || 'Client facturé') : 'Nouveau client'}
                </h1>
                {isEdit && formData.code && (
                  <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-2xs font-medium text-slate-600">{formData.code}</span>
                )}
                {isEdit && currentClient && (
                  <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-2xs font-medium ring-1 ring-inset ${
                    formData.statut === 'ACTIF' ? 'bg-emerald-50 text-emerald-700 ring-emerald-200' : 'bg-slate-100 text-slate-500 ring-slate-200'}`}>
                    {formData.statut === 'ACTIF' ? 'Actif' : 'Inactif'}
                  </span>
                )}
                {isEdit && currentClient && <TypeClientBadge type={typeActuel} />}
              </div>
              <p className="text-xs text-slate-500">Paramètres commerciaux et bénéficiaires du client.</p>
            </div>
          </div>
          <p className="rounded-md bg-slate-50 px-3 py-1.5 text-xs text-slate-500 ring-1 ring-inset ring-slate-200">
            Données gérées dans Odoo : seuls le type de client et le responsable se modifient ici.
          </p>
        </div>
      </header>

      <main className="min-h-0 flex-1 overflow-y-auto px-6 py-6">
        {isEdit && !currentClient ? (
          <div className="mx-auto max-w-6xl rounded-lg border border-dashed border-slate-300 bg-white py-16 text-center text-slate-400">
            <p className="text-tableau">Client introuvable. Revenez à la liste et ouvrez-le de nouveau.</p>
          </div>
        ) : (
        <div className="mx-auto grid max-w-6xl grid-cols-1 gap-6 lg:grid-cols-3">

          {/* ── Colonne principale ── */}
          <div className="space-y-6 lg:col-span-2">

            {/* Identité */}
            <section className={carteCls}>
              <div className="border-b border-slate-100 px-5 py-3.5"><h2 className={titreCarteCls}>Identité</h2></div>
              <dl className="grid grid-cols-1 gap-x-6 gap-y-4 px-5 py-4 sm:grid-cols-3">
                <div>
                  <dt className="text-xs text-slate-500">Nom (libellé)</dt>
                  <dd className="mt-0.5 font-medium text-slate-900">{formData.libelle || '—'}</dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-500">Profil de risque</dt>
                  <dd className="mt-0.5">
                    <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700">
                      {PROFIL_RISQUE_LABELS[formData.profilRisque] ?? formData.profilRisque ?? '—'}
                    </span>
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-500">Crédit par défaut</dt>
                  <dd className="mt-0.5 font-medium text-slate-900">{CREDIT_DEFAULT_LABELS[formData.creditdefault] ?? formData.creditdefault ?? '—'}</dd>
                </div>
                {/* Coordonnées : lecture seule, Odoo fait foi (lot 1 §2) */}
                {([
                  ['Téléphone', currentClient?.telephone],
                  ['WhatsApp', currentClient?.whatsapp],
                  ['Email', currentClient?.email],
                ] as const).map(([label, valeur]) => (
                  <div key={label}>
                    <dt className="text-xs text-slate-500">{label}</dt>
                    <dd className={`mt-0.5 break-all ${valeur ? 'font-medium text-slate-900' : 'text-xs italic text-slate-400'}`}>{valeur || 'Non renseigné'}</dd>
                  </div>
                ))}
                <div className="sm:col-span-3">
                  <dt className="text-xs text-slate-500">Adresse</dt>
                  <dd className={`mt-0.5 ${currentClient?.adresse ? 'font-medium text-slate-900' : 'text-xs italic text-slate-400'}`}>{currentClient?.adresse || 'Non renseignée'}</dd>
                </div>
              </dl>
            </section>

            {/* Type de client */}
            {isEdit && (
              <section className={carteCls}>
                <div className="border-b border-slate-100 px-5 py-3.5">
                  <h2 className={titreCarteCls}>Type de client</h2>
                  <p className="text-xs text-slate-500">Niveau du client, affiché dans la fiche client et les listes.</p>
                </div>
                <div className="flex flex-wrap items-center gap-2 px-5 py-4">
                  <select
                    value={selectedType}
                    onChange={(e) => setSelectedType(e.target.value as TypeClient)}
                    disabled={isSavingType}
                    aria-label="Type de client"
                    className="h-10 min-w-50 flex-1 rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-800 outline-none focus:ring-2 focus:ring-slate-200 disabled:opacity-50"
                  >
                    {TYPES_CLIENT.map((t) => <option key={t} value={t}>{t}</option>)}
                  </select>
                  <TypeClientBadge type={selectedType} />
                  <button type="button" onClick={handleUpdateType}
                    disabled={!typeChanged || isSavingType}
                    className="flex h-10 items-center gap-2 rounded-lg bg-slate-900 px-4 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-40">
                    {isSavingType && <FiLoader className="animate-spin" size={14} />}
                    {isSavingType ? 'Enregistrement…' : 'Enregistrer'}
                  </button>
                </div>
              </section>
            )}

            {/* Configuration commerciale */}
            <section className={carteCls}>
              <div className="border-b border-slate-100 px-5 py-3.5"><h2 className={titreCarteCls}>Configuration commerciale</h2></div>
              <div className="grid grid-cols-1 gap-6 px-5 py-4 md:grid-cols-2">
                <div>
                  <p className="mb-2 flex items-center gap-1.5 text-2xs font-semibold uppercase tracking-wide" style={{ color: '#4f46e5' }}>
                    <span className="h-1.5 w-1.5 rounded-full bg-indigo-600" /> Commission par type de vol
                  </p>
                  <dl className="divide-y divide-slate-100 rounded-md border border-slate-200">
                    {TAUX_VOL.map((t) => (
                      <div key={t.id} className="flex items-center justify-between px-3 py-2">
                        <dt className="text-tableau text-slate-600">{t.label}</dt>
                        <dd className={`tabular-nums text-tableau ${'fort' in t ? 'font-semibold text-slate-900' : 'text-slate-800'}`}>{pct(formData[t.id])}</dd>
                      </div>
                    ))}
                  </dl>
                </div>
                <div>
                  <p className="mb-2 flex items-center gap-1.5 text-2xs font-semibold uppercase tracking-wide" style={{ color: '#d97706' }}>
                    <span className="h-1.5 w-1.5 rounded-full bg-amber-600" /> Commission par crédit
                  </p>
                  <dl className="divide-y divide-slate-100 rounded-md border border-slate-200">
                    {TAUX_CREDIT.map((t) => {
                      const parDefaut = formData.creditdefault === t.credit;
                      return (
                        <div key={t.id} className={`flex items-center justify-between px-3 py-2 ${parDefaut ? 'bg-amber-50/60' : ''}`}>
                          <dt className="flex items-center gap-2 text-tableau text-slate-600">
                            {t.label}
                            {parDefaut && <span className="rounded-full bg-amber-100 px-1.5 py-0.5 text-2xs font-semibold text-amber-800">par défaut</span>}
                          </dt>
                          <dd className="tabular-nums text-tableau text-slate-800">{pct(formData[t.id])}</dd>
                        </div>
                      );
                    })}
                  </dl>
                </div>
              </div>
            </section>

            {/* Responsable */}
            <section className={carteCls}>
              <div className="border-b border-slate-100 px-5 py-3.5">
                <h2 className={titreCarteCls}>Responsable du client</h2>
                <p className="text-xs text-slate-500">Agent qui suit ce client dans l'application.</p>
              </div>
              <div className="px-5 py-4">
                {responsable && (
                  <div className="mb-4 flex items-center gap-3">
                    <span className="flex h-9 w-9 items-center justify-center rounded-full bg-slate-900 text-xs font-semibold text-white">
                      {responsable.prenom?.[0]}{responsable.nom?.[0]}
                    </span>
                    <div className="min-w-0">
                      <p className="text-tableau font-medium text-slate-900">{responsable.prenom} {responsable.nom}</p>
                      <p className="truncate text-xs text-slate-500">{responsable.email}</p>
                    </div>
                  </div>
                )}
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={selectedUserId || ''}
                    onChange={(e) => setSelectedUserId(e.target.value || null)}
                    disabled={!isEdit || isSavingResponsable}
                    className="h-10 min-w-[260px] flex-1 rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-800 outline-none focus:ring-2 focus:ring-slate-200 disabled:opacity-50"
                  >
                    <option value="">— Aucun responsable —</option>
                    {users.filter((u) => peutEtreResponsable(u) || u.id === currentClient?.user?.id).map((user) => (
                      <option key={user.id} value={user.id}>{user.prenom} {user.nom} · {user.email}</option>
                    ))}
                  </select>
                  {isEdit && (
                    <button type="button" onClick={handleUpdateResponsable}
                      disabled={!responsableChanged || isSavingResponsable}
                      className="flex h-10 items-center gap-2 rounded-lg bg-slate-900 px-4 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-40">
                      {isSavingResponsable && <FiLoader className="animate-spin" size={14} />}
                      {isSavingResponsable ? 'Enregistrement…' : 'Enregistrer'}
                    </button>
                  )}
                </div>
              </div>
            </section>
          </div>

          {/* ── Bénéficiaires ── */}
          <aside className={`${carteCls} flex flex-col self-start lg:sticky lg:top-0`}>
            <div className="border-b border-slate-100 px-5 py-3.5">
              <h2 className={titreCarteCls}>
                Bénéficiaires <span className="ml-1 font-normal text-slate-400">{beneficiaires.length}</span>
              </h2>
            </div>
            {isEdit ? (
              <>
                {beneficiaires.length > 5 && (
                  <div className="relative px-5 pt-3">
                    <FiSearch size={14} className="pointer-events-none absolute left-8 top-1/2 mt-1.5 -translate-y-1/2 text-slate-400" />
                    <input type="text" value={rechercheBenef} onChange={(e) => setRechercheBenef(e.target.value)}
                      placeholder="Filtrer…"
                      className="h-9 w-full rounded-md border border-slate-200 bg-slate-50 pl-8 pr-8 text-tableau outline-none focus:bg-white focus:ring-2 focus:ring-slate-200" />
                    {rechercheBenef && (
                      <button type="button" onClick={() => setRechercheBenef('')} title="Effacer"
                        className="absolute right-8 top-1/2 mt-1.5 -translate-y-1/2 text-slate-400 hover:text-slate-700"><FiX size={13} /></button>
                    )}
                  </div>
                )}
                <ul className="max-h-[480px] divide-y divide-slate-100 overflow-y-auto px-2 py-2">
                  {beneficiairesFiltres.map((link) => (
                    <li key={link.clientBeneficiaireId} className="flex items-center gap-3 rounded-md px-3 py-2 hover:bg-slate-50">
                      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-slate-100 text-2xs font-semibold text-slate-600">
                        {(link.clientBeneficiaire?.libelle ?? '?').slice(0, 1).toUpperCase()}
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-tableau font-medium text-slate-900" title={link.clientBeneficiaire?.libelle}>{link.clientBeneficiaire?.libelle ?? '—'}</p>
                        <p className="font-mono text-2xs text-slate-400">{link.clientBeneficiaire?.code}</p>
                      </div>
                    </li>
                  ))}
                  {beneficiairesFiltres.length === 0 && (
                    <li className="py-8 text-center text-tableau text-slate-400">
                      {qB ? 'Aucun bénéficiaire ne correspond.' : 'Aucun bénéficiaire rattaché.'}
                    </li>
                  )}
                </ul>
              </>
            ) : (
              <p className="px-5 py-10 text-center text-tableau text-slate-400">Les bénéficiaires pourront être ajoutés après la création du client.</p>
            )}
          </aside>
        </div>
        )}
      </main>
    </div>
  );
};

export default ClientFactureFormPage;
