import { useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { 
  createUser, 
  assignProfileToUser, 
  activateUser, 
  deactivateUser, 
  deleteUser, 
  updateUser 
} from '../../app/back_office/usersSlice';
import type { RootState, AppDispatch } from '../../app/store';
import type { User } from '../../app/back_office/usersSlice';
import AuditModal from '../../components/AuditModal';
import { FiUserPlus, FiUsers, FiMapPin, FiEyeOff, FiEye, FiEdit2, FiPower, FiActivity, FiTrash2 } from 'react-icons/fi';
import ConfirmDialog from '../../components/ConfirmDialog';
import { ActionsLigne, BadgeStatut, BoutonAdmin, ChampAdmin, MessageAdmin, ModalAdmin, PageAdmin, TableauAdmin, inputAdmin, type ColonneAdmin } from '../../components/admin';

const useAppDispatch = () => useDispatch<AppDispatch>();

const Utilisateur = () => {
  const dispatch = useAppDispatch();

  const { data: users, error: globalError, loading: usersLoading } = useSelector((state: RootState) => state.users);
  const { data: profiles } = useSelector((state: RootState) => state.profiles);

  const [showPassword, setShowPassword] = useState(false);

  // UI States
  const [activeModal, setActiveModal] = useState<'none' | 'create' | 'assign' | 'edit'>('none');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [message, setMessage] = useState({ text: '', isError: false });

  // Form states (Création / Édition)
  const [email, setEmail] = useState('');
  const [motDePasse, setMotDePasse] = useState('');
  const [nom, setNom] = useState('');
  const [prenom, setPrenom] = useState('');
  const [pseudo, setPseudo] = useState('');
  const [departement, setDepartement] = useState('');
  const [editStatus, setEditStatus] = useState('');
  // Proposé comme responsable de dossier (2026-12-14_UTILISATEUR_RESPONSABLE_DOSSIER) ; décoché : profil et droits gardés
  const [responsableDossier, setResponsableDossier] = useState(true);
  const [responsableDossierInitial, setResponsableDossierInitial] = useState(true);
  // Case affichée seulement si le serveur connaît le champ (backend à jour) : sinon le PATCH le refuserait
  const [champResponsableConnu, setChampResponsableConnu] = useState(false);
  const [editingUserId, setEditingUserId] = useState('');

  // Assignation
  const [selectedUserId, setSelectedUserId] = useState('');
  const [selectedProfileId, setSelectedProfileId] = useState('');

  // Audit
  const [auditEntityId, setAuditEntityId] = useState<string | null>(null);
  const [auditEntityName, setAuditEntityName] = useState('');
  const [aSupprimer, setASupprimer] = useState<User | null>(null);

  const closeModals = () => {
    setActiveModal('none');
    setMessage({ text: '', isError: false });
    setEditingUserId('');
    // Reset form fields
    setEmail(''); setMotDePasse(''); setNom(''); setPrenom(''); setPseudo(''); setDepartement('');
  };

  const handleAction = async (actionFn: any, payload: any) => {
    setIsSubmitting(true);
    await dispatch(actionFn(payload));
    setIsSubmitting(false);
  };

  const handleSubmitCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    const result = await dispatch(createUser({ email, motDePasse, nom, prenom, pseudo, departement }));
    if (createUser.fulfilled.match(result)) {
      setMessage({ text: 'Utilisateur créé. Activez-le (menu Actions › Activer) pour qu’il puisse se connecter.', isError: false });
      setTimeout(closeModals, 3500);
    } else {
      setMessage({ text: (() => { const p = (result as { payload?: unknown }).payload; return typeof p === 'string' && p ? p : null; })() || 'Erreur lors de la création', isError: true });
    }
    setIsSubmitting(false);
  };

  const handleSubmitEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingUserId) return;
    setIsSubmitting(true);
    const result = await dispatch(updateUser({
      id: editingUserId, email, nom, prenom, pseudo, departement, status: editStatus,
      // Envoyé seulement s'il change (absent = inchangé côté serveur)
      ...(responsableDossier !== responsableDossierInitial ? { responsableDossier } : {}),
    }));
    if (updateUser.fulfilled.match(result)) {
      setMessage({ text: 'Utilisateur mis à jour !', isError: false });
      setTimeout(closeModals, 1500);
    } else {
      setMessage({ text: 'Erreur de modification', isError: true });
    }
    setIsSubmitting(false);
  };

  const handleSubmitAssign = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    const result = await dispatch(assignProfileToUser({ userId: selectedUserId, profileId: selectedProfileId }));
    if (assignProfileToUser.fulfilled.match(result)) {
      setMessage({ text: 'Profil assigné avec succès !', isError: false });
      setTimeout(closeModals, 1500);
    } else {
      setMessage({ text: "Erreur lors de l'assignation", isError: true });
    }
    setIsSubmitting(false);
  };

  const openEdit = (user: User) => {
    setEditingUserId(user.id);
    setPrenom(user.prenom);
    setNom(user.nom);
    setEmail(user.email);
    setPseudo(user.pseudo);
    setDepartement(user.departement);
    setEditStatus(user.status);
    setResponsableDossier(user.responsableDossier !== false);
    setResponsableDossierInitial(user.responsableDossier !== false);
    setChampResponsableConnu(typeof user.responsableDossier === 'boolean');
    setActiveModal('edit');
  };

  const colonnes: ColonneAdmin<User>[] = [
    {
      cle: 'utilisateur', titre: 'Utilisateur',
      rendu: (u) => (
        <div className="flex items-center gap-3">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-linear-to-br from-marine to-marine-clair text-2xs font-bold text-white">
            {(u.prenom?.[0] ?? '').toUpperCase()}{(u.nom?.[0] ?? '').toUpperCase()}
          </span>
          <div className="min-w-0">
            <p className="truncate font-medium text-slate-900">{u.prenom} {u.nom}</p>
            <p className="truncate text-xs text-slate-500">{u.email}{u.pseudo && <span className="text-slate-400"> · {u.pseudo}</span>}</p>
            {u.responsableDossier === false && (
              <span className="mt-0.5 inline-flex rounded-full bg-slate-100 px-2 py-0.5 text-2xs font-medium text-slate-600" title="Pas proposé comme responsable de dossier">
                Non proposé comme responsable
              </span>
            )}
          </div>
        </div>
      ),
    },
    {
      cle: 'departement', titre: 'Département',
      rendu: (u) => u.departement
        ? <span className="inline-flex items-center gap-1.5 text-slate-600"><FiMapPin size={12} className="text-slate-400" /> {u.departement}</span>
        : <span className="italic text-slate-300">—</span>,
    },
    {
      cle: 'statut', titre: 'Statut', className: 'w-28',
      // Compte créé mais jamais activé : il ne peut pas se connecter tant qu'un admin ne l'active pas
      rendu: (u) => u.status !== 'ACTIF' && !u.dateActivation
        ? <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-2 py-0.5 text-2xs font-semibold text-amber-700 ring-1 ring-amber-200"
            title="Compte jamais activé : la connexion est refusée tant qu'il n'est pas activé">
            <span className="h-1.5 w-1.5 rounded-full bg-current opacity-80" aria-hidden="true" /> À activer
          </span>
        : <BadgeStatut statut={u.status} />,
    },
    {
      cle: 'actions', titre: <span className="sr-only">Actions</span>, align: 'droite', className: 'w-40',
      rendu: (u) => (
        <ActionsLigne actions={[
          { libelle: 'Modifier', icone: <FiEdit2 size={14} />, onClick: () => openEdit(u) },
          {
            libelle: u.status === 'ACTIF' ? 'Désactiver' : 'Activer', icone: <FiPower size={14} />,
            ton: u.status === 'ACTIF' ? 'alerte' : 'succes', desactive: isSubmitting,
            onClick: () => handleAction(u.status === 'ACTIF' ? deactivateUser : activateUser, { userId: u.id }),
          },
          { libelle: 'Historique des modifications', icone: <FiActivity size={14} />, onClick: () => { setAuditEntityId(u.id); setAuditEntityName(`${u.prenom} ${u.nom}`); } },
          { libelle: 'Supprimer', icone: <FiTrash2 size={14} />, ton: 'danger', onClick: () => setASupprimer(u) },
        ]} />
      ),
    },
  ];

  const titreModal = activeModal === 'create' ? 'Nouvel utilisateur' : activeModal === 'edit' ? "Modifier l'utilisateur" : 'Assigner un profil';

  return (
    <PageAdmin
      surtitre="Accès & Sécurité"
      titre="Utilisateurs"
      description="Comptes des agents, accès et départements."
      icone={<FiUsers size={16} />}
      accent="marine"
      actions={<BoutonAdmin icone={<FiUserPlus size={15} />} onClick={() => setActiveModal('create')}>Nouvel utilisateur</BoutonAdmin>}
    >
      <MessageAdmin texte={globalError} erreur />

      <TableauAdmin
        colonnes={colonnes}
        lignes={users}
        cleLigne={(u) => u.id}
        chargement={usersLoading}
        texteRecherche={(u) => `${u.prenom} ${u.nom} ${u.email} ${u.pseudo ?? ''} ${u.departement ?? ''}`}
        placeholderRecherche="Nom, e-mail, pseudo, département…"
        libelleCompte="utilisateur"
        vide="Aucun utilisateur."
      />

      <ModalAdmin
        ouvert={activeModal !== 'none'}
        titre={titreModal}
        sousTitre={activeModal === 'edit' ? `${prenom} ${nom}` : 'Accès & Sécurité'}
        icone={activeModal === 'assign' ? <FiUsers size={15} /> : <FiUserPlus size={15} />}
        onFermer={closeModals}
        onSubmit={activeModal === 'create' ? handleSubmitCreate : activeModal === 'edit' ? handleSubmitEdit : handleSubmitAssign}
        enCours={isSubmitting}
        largeur="max-w-2xl"
      >
        {activeModal === 'assign' ? (
          <>
            <ChampAdmin libelle="Utilisateur" requis>
              <select value={selectedUserId} onChange={(e) => setSelectedUserId(e.target.value)} required className={inputAdmin}>
                <option value="">Choisir un utilisateur…</option>
                {users.map((u) => <option key={u.id} value={u.id}>{u.prenom} {u.nom} — {u.email}</option>)}
              </select>
            </ChampAdmin>
            <ChampAdmin libelle="Profil à attribuer" requis>
              <select value={selectedProfileId} onChange={(e) => setSelectedProfileId(e.target.value)} required className={inputAdmin}>
                <option value="">Choisir un profil…</option>
                {profiles.map((p) => <option key={p.id} value={p.id}>{p.profil}</option>)}
              </select>
            </ChampAdmin>
          </>
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <ChampAdmin libelle="Prénom" requis>
              <input type="text" value={prenom} onChange={(e) => setPrenom(e.target.value)} required className={inputAdmin} />
            </ChampAdmin>
            <ChampAdmin libelle="Nom" requis>
              <input type="text" value={nom} onChange={(e) => setNom(e.target.value)} required className={inputAdmin} />
            </ChampAdmin>
            <ChampAdmin libelle="E-mail professionnel" requis>
              <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required className={inputAdmin} placeholder="prenom.nom@…" />
            </ChampAdmin>
            <ChampAdmin libelle="Pseudo / identifiant" requis>
              <input type="text" value={pseudo} onChange={(e) => setPseudo(e.target.value)} required className={inputAdmin} />
            </ChampAdmin>
            {activeModal === 'create' && (
              <ChampAdmin libelle="Mot de passe" requis>
                <div className="relative">
                  <input type={showPassword ? 'text' : 'password'} value={motDePasse} onChange={(e) => setMotDePasse(e.target.value)} required
                    autoComplete="new-password" className={`${inputAdmin} pr-10`} />
                  <button type="button" onClick={() => setShowPassword(!showPassword)} aria-label={showPassword ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-marine">
                    {showPassword ? <FiEyeOff size={16} /> : <FiEye size={16} />}
                  </button>
                </div>
              </ChampAdmin>
            )}
            <ChampAdmin libelle="Département" requis>
              <input type="text" value={departement} onChange={(e) => setDepartement(e.target.value)} required className={inputAdmin} />
            </ChampAdmin>
            {activeModal === 'edit' && (
              <ChampAdmin libelle="Statut du compte">
                <select value={editStatus} onChange={(e) => setEditStatus(e.target.value)} className={inputAdmin}>
                  <option value="ACTIF">Actif</option>
                  <option value="INACTIF">Inactif</option>
                </select>
              </ChampAdmin>
            )}
            {activeModal === 'edit' && champResponsableConnu && (
              <label className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-slate-200 px-3 py-2.5 sm:col-span-2">
                <input type="checkbox" checked={responsableDossier} onChange={(e) => setResponsableDossier(e.target.checked)} className="mt-0.5" />
                <span>
                  <span className="block text-sm font-medium text-slate-800">Peut être responsable de dossier</span>
                  <span className="block text-xs text-slate-500">
                    Décoché : le compte n’est plus proposé comme responsable (création de dossier, client facturé, demande d’hôtel).
                    Son profil et ses droits ne changent pas ; les dossiers dont il est déjà responsable restent inchangés.
                  </span>
                </span>
              </label>
            )}
          </div>
        )}
        <MessageAdmin texte={message.text} erreur={message.isError} />
      </ModalAdmin>

      <ConfirmDialog
        isOpen={!!aSupprimer}
        title="Supprimer l'utilisateur"
        message={aSupprimer ? `Supprimer le compte de ${aSupprimer.prenom} ${aSupprimer.nom} (${aSupprimer.email}) ?` : ''}
        confirmLabel="Supprimer"
        isLoading={isSubmitting}
        onClose={() => setASupprimer(null)}
        onConfirm={async () => { if (aSupprimer) await handleAction(deleteUser, { userId: aSupprimer.id }); setASupprimer(null); }}
      />

      <AuditModal
        entity="USER"
        entityId={auditEntityId}
        entityName={auditEntityName}
        isOpen={!!auditEntityId}
        onClose={() => setAuditEntityId(null)}
      />
    </PageAdmin>
  );
};

export default Utilisateur;
