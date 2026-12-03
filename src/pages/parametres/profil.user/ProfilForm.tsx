import { useState, useMemo, type ReactNode } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { useNavigate, useParams } from 'react-router-dom';
import {
  updateProfil,
  assignPrivilegeToProfil,
  deactivatePrivilegeFromProfil,
  assignModuleToProfil,
  deactivateModuleFromProfil,
  assignUserToProfil,
  deactivateUserFromProfil,
  fetchProfiles,
} from '../../../app/back_office/profilesSlice';
import type { RootState, AppDispatch } from '../../../app/store';
import { FiArrowLeft, FiSearch, FiPlus, FiLoader, FiCheckCircle, FiX } from 'react-icons/fi';
import { fetchAutorisations } from '../../../app/back_office/autorisationsSlice';
import { formatStatut } from '../../../utils/statut';

const useAppDispatch = () => useDispatch<AppDispatch>();

// ── Styles et petits composants (même design que la fiche client facturé, ClientFactureForm.tsx) ──
// Déclarés hors du composant : recréés à chaque rendu, le champ de recherche perdrait le focus.
const carteCls = 'rounded-lg border border-slate-200 bg-white shadow-sm';
const titreCarteCls = 'text-sm font-semibold text-slate-900';
const champCls = 'h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-800 outline-none focus:ring-2 focus:ring-slate-200 disabled:opacity-50';
const rechercheCls = 'h-9 w-full rounded-md border border-slate-200 bg-slate-50 pl-8 pr-3 text-tableau outline-none focus:bg-white focus:ring-2 focus:ring-slate-200';

// Interrupteur actif / inactif d'une attribution
const Interrupteur = ({ actif, onClick, label, disabled }: { actif: boolean; onClick: () => void; label: string; disabled?: boolean }) => (
  <div className="flex shrink-0 items-center gap-2">
    <span className={`text-2xs font-medium ${actif ? 'text-emerald-700' : 'text-slate-400'}`}>{label}</span>
    <button
      type="button"
      role="switch"
      aria-checked={actif}
      onClick={onClick}
      disabled={disabled}
      className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors focus:outline-none focus:ring-2 focus:ring-slate-200 disabled:opacity-50 ${
        actif ? 'bg-emerald-500' : 'bg-slate-200'
      }`}
    >
      <span className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow-sm transition-transform ${actif ? 'translate-x-4.5' : 'translate-x-0.75'}`} />
    </button>
  </div>
);

// En-tête de carte avec compteur et bouton « Ajouter »
const EnteteCarte = ({ titre, nombre, ouvert, onToggle, libelleAjout }: {
  titre: string; nombre: number; ouvert: boolean; onToggle: () => void; libelleAjout: string;
}) => (
  <div className="flex items-center justify-between gap-3 border-b border-slate-100 px-5 py-3.5">
    <h2 className={titreCarteCls}>
      {titre} <span className="ml-1 font-normal text-slate-400">{nombre}</span>
    </h2>
    <button
      type="button"
      onClick={onToggle}
      className={`flex h-8 items-center gap-1.5 rounded-lg px-3 text-xs font-medium transition-colors ${
        ouvert ? 'bg-slate-100 text-slate-600 hover:bg-slate-200' : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
      }`}
    >
      {ouvert ? <FiX size={13} /> : <FiPlus size={13} />}
      {ouvert ? 'Fermer' : libelleAjout}
    </button>
  </div>
);

// Zone de recherche + liste des éléments à ajouter
const ZoneAjout = ({ valeur, onChange, placeholder, children }: {
  valeur: string; onChange: (v: string) => void; placeholder: string; children: ReactNode;
}) => (
  <div className="border-t border-dashed border-slate-200 bg-slate-50/50 px-5 py-4">
    <div className="relative mb-3">
      <FiSearch size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
      <input type="text" autoFocus value={valeur} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} className={rechercheCls} />
    </div>
    <ul className="max-h-52 divide-y divide-slate-100 overflow-y-auto rounded-md border border-slate-200 bg-white">
      {children}
    </ul>
  </div>
);


const ProfilFormPage = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const dispatch = useAppDispatch();

  const { data: profiles } = useSelector((state: RootState) => state.profiles);
  const { data: privileges } = useSelector((state: RootState) => state.privileges);
  const { data: modules } = useSelector((state: RootState) => state.modules);
  const { data: users } = useSelector((state: RootState) => state.users);

  const [showAddPrivilege, setShowAddPrivilege] = useState(false);
  const [showAddModule, setShowAddModule] = useState(false);
  const [showAddUser, setShowAddUser] = useState(false);

  const currentProfil = profiles.find(p => p.id === id);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [message, setMessage] = useState({ text: '', isError: false });

  const [nomProfil, setNomProfil] = useState('');
  const [statut, setStatut] = useState<'ACTIF' | 'INACTIF'>('ACTIF');

  const [searchPrivilege, setSearchPrivilege] = useState('');
  const [searchModule, setSearchModule] = useState('');
  const [searchUser, setSearchUser] = useState('');

//   useEffect(() => {
//     if (currentProfil) {
//         setNomProfil(currentProfil.profil);
//         setStatut(currentProfil.status);
//     }
//     }, [id, currentProfil]);
  const hasChanges = useMemo(() => {
    if (!currentProfil) return false;
    // On compare avec les valeurs initiales du profil
    const nameChanged = nomProfil !== '' && nomProfil !== currentProfil.profil;
    const statusChanged = statut !== currentProfil.status;
    return nameChanged || statusChanged;
  }, [nomProfil, statut, currentProfil]);

  const isFormInvalid = nomProfil.trim() === '' && currentProfil?.profil === '';

  const handleSave = async () => {
    if (!currentProfil) return;
    setIsSubmitting(true);
    const result = await dispatch(updateProfil({ id: currentProfil.id, profil: nomProfil || currentProfil.profil, status: statut }));
    if (updateProfil.fulfilled.match(result)) {
      setMessage({ text: 'Profil mis à jour avec succès !', isError: false });
      dispatch(fetchAutorisations());
      setTimeout(() => navigate(-1), 1500);
    } else {
      setMessage({ text: 'Erreur lors de la sauvegarde.', isError: true });
    }
    setIsSubmitting(false);
  };

  // Gestion des attributions
  const handleAssignPrivilege = async (privilegeId: string) => {
    setIsSubmitting(true);
    const result = await dispatch(assignPrivilegeToProfil({ profilId: id!, privilegeId }));
    if (assignPrivilegeToProfil.fulfilled.match(result)) {
      setMessage({ text: 'Privilège accordé avec succès !', isError: false });
      setTimeout(() => setMessage({ text: '', isError: false }), 2000); // Notification éphémère
    }
    await dispatch(fetchProfiles());
    setIsSubmitting(false);
  };

  const handleDeactivatePrivilege = async (privilegeId: string) => {
    setIsSubmitting(true);
    await dispatch(deactivatePrivilegeFromProfil({ profilId: id!, privilegeId }));
    await dispatch(fetchProfiles());
    setIsSubmitting(false);
  };

  const handleAssignModule = async (moduleId: string) => {
    setIsSubmitting(true);
    await dispatch(assignModuleToProfil({ profilId: id!, moduleId }));
    await dispatch(fetchProfiles());
    setIsSubmitting(false);
  };

  const handleDeactivateModule = async (moduleId: string) => {
    setIsSubmitting(true);
    await dispatch(deactivateModuleFromProfil({ profilId: id!, moduleId }));
    await dispatch(fetchProfiles());
    setIsSubmitting(false);
  };

  const handleAssignUser = async (userId: string) => {
    setIsSubmitting(true);
    await dispatch(assignUserToProfil({ profilId: id!, userId }));
    await dispatch(fetchProfiles());
    setIsSubmitting(false);
  };

  const handleDeactivateUser = async (userId: string) => {
    setIsSubmitting(true);
    await dispatch(deactivateUserFromProfil({ profilId: id!, userId }));
    await dispatch(fetchProfiles());
    setIsSubmitting(false);
  };


  // Filtres disponibles
  const availablePrivileges = useMemo(() => {
    const assignedIds = currentProfil?.privileges.map(p => p.privilege.id) || [];
    return privileges.filter(p => 
      !assignedIds.includes(p.id) &&
      (p.privilege.toLowerCase().includes(searchPrivilege.toLowerCase()) || 
       p.fonctionnalite.toLowerCase().includes(searchPrivilege.toLowerCase()))
    );
  }, [privileges, currentProfil, searchPrivilege]);

  const availableModules = useMemo(() => {
    const assignedIds = currentProfil?.modules.map(m => m.module.id) || [];
    return modules.filter(m => 
      !assignedIds.includes(m.id) &&
      m.nom.toLowerCase().includes(searchModule.toLowerCase())
    );
  }, [modules, currentProfil, searchModule]);

  const availableUsers = useMemo(() => {
    const assignedIds = currentProfil?.users.map(u => u.user.id) || [];
    return users.filter(u => 
      !assignedIds.includes(u.id) &&
      (u.email.toLowerCase().includes(searchUser.toLowerCase()) || 
       `${u.prenom} ${u.nom}`.toLowerCase().includes(searchUser.toLowerCase()))
    );
  }, [users, currentProfil, searchUser]);

  const ligneAjoutCls = 'flex w-full items-center justify-between gap-3 px-3 py-2 text-left hover:bg-slate-50 disabled:opacity-50';
  const videCls = 'py-6 text-center text-tableau text-slate-400';

  if (!currentProfil) {
    return (
      <div className="flex h-full items-center justify-center bg-slate-50 text-tableau text-slate-400">
        <FiLoader className="mr-2 animate-spin" size={14} /> Chargement du profil…
      </div>
    );
  }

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
                <h1 className="truncate text-lg font-semibold tracking-tight text-slate-900">{currentProfil.profil}</h1>
                <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-2xs font-medium ring-1 ring-inset ${
                  currentProfil.status === 'ACTIF' ? 'bg-emerald-50 text-emerald-700 ring-emerald-200' : 'bg-slate-100 text-slate-500 ring-slate-200'}`}>
                  {currentProfil.status === 'ACTIF' ? 'Actif' : 'Inactif'}
                </span>
              </div>
              <p className="text-xs text-slate-500">Édition du profil : privilèges, modules et utilisateurs rattachés.</p>
            </div>
          </div>
          {message.text && (
            <p className={`flex items-center gap-2 rounded-md px-3 py-1.5 text-xs font-medium ring-1 ring-inset ${
              message.isError ? 'bg-red-50 text-red-700 ring-red-200' : 'bg-emerald-50 text-emerald-700 ring-emerald-200'}`}>
              {message.isError ? <FiX size={13} /> : <FiCheckCircle size={13} />}
              {message.text}
            </p>
          )}
        </div>
      </header>

      <main className="min-h-0 flex-1 overflow-y-auto px-6 py-6">
        <div className="mx-auto grid max-w-6xl grid-cols-1 gap-6 lg:grid-cols-3">

          {/* ── Colonne principale : attributions ── */}
          <div className="space-y-6 lg:col-span-2">

            {/* Privilèges */}
            <section className={carteCls}>
              <EnteteCarte titre="Privilèges" nombre={currentProfil.privileges.length}
                ouvert={showAddPrivilege} onToggle={() => setShowAddPrivilege(!showAddPrivilege)} libelleAjout="Ajouter" />
              <ul className="divide-y divide-slate-100">
                {currentProfil.privileges.map((p) => (
                  <li key={p.privilege.id} className="flex items-center justify-between gap-3 px-5 py-3">
                    <div className="min-w-0">
                      <p className="truncate text-tableau font-medium text-slate-900">{p.privilege.privilege}</p>
                      <p className="truncate text-xs text-slate-500">{p.privilege.fonctionnalite}</p>
                    </div>
                    <Interrupteur actif={p.status === 'ACTIF'} label={formatStatut(p.status)} onClick={() => handleDeactivatePrivilege(p.privilege.id)} disabled={isSubmitting} />
                  </li>
                ))}
                {currentProfil.privileges.length === 0 && <li className={videCls}>Aucun privilège accordé à ce profil.</li>}
              </ul>
              {showAddPrivilege && (
                <ZoneAjout valeur={searchPrivilege} onChange={setSearchPrivilege} placeholder="Rechercher un privilège à ajouter…">
                  {availablePrivileges.length > 0 ? availablePrivileges.map((p) => (
                    <li key={p.id}>
                      <button type="button" onClick={() => handleAssignPrivilege(p.id)} disabled={isSubmitting} className={ligneAjoutCls}>
                        <span className="min-w-0">
                          <span className="block truncate text-tableau font-medium text-slate-800">{p.privilege}</span>
                          <span className="block truncate text-2xs text-slate-400">{p.fonctionnalite}</span>
                        </span>
                        <FiPlus size={14} className="shrink-0 text-slate-400" />
                      </button>
                    </li>
                  )) : <li className={videCls}>Aucun résultat.</li>}
                </ZoneAjout>
              )}
            </section>

            {/* Modules */}
            <section className={carteCls}>
              <EnteteCarte titre="Modules" nombre={currentProfil.modules.length}
                ouvert={showAddModule} onToggle={() => setShowAddModule(!showAddModule)} libelleAjout="Activer un module" />
              <ul className="divide-y divide-slate-100">
                {currentProfil.modules.map((m) => (
                  <li key={m.module.id} className="flex items-center justify-between gap-3 px-5 py-3">
                    <div className="flex min-w-0 items-center gap-2">
                      <p className="truncate text-tableau font-medium text-slate-900">{m.module.nom}</p>
                      <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-2xs font-medium text-slate-600">{m.module.code}</span>
                    </div>
                    <Interrupteur actif={m.status === 'ACTIF'} label={formatStatut(m.status)} onClick={() => handleDeactivateModule(m.module.id)} disabled={isSubmitting} />
                  </li>
                ))}
                {currentProfil.modules.length === 0 && <li className={videCls}>Aucun module assigné à ce profil.</li>}
              </ul>
              {showAddModule && (
                <ZoneAjout valeur={searchModule} onChange={setSearchModule} placeholder="Rechercher un module à activer…">
                  {availableModules.length > 0 ? availableModules.map((m) => (
                    <li key={m.id}>
                      <button type="button" onClick={() => handleAssignModule(m.id)} disabled={isSubmitting} className={ligneAjoutCls}>
                        <span className="flex min-w-0 items-center gap-2">
                          <span className="truncate text-tableau font-medium text-slate-800">{m.nom}</span>
                          <span className="font-mono text-2xs text-slate-400">{m.code}</span>
                        </span>
                        <FiPlus size={14} className="shrink-0 text-slate-400" />
                      </button>
                    </li>
                  )) : <li className={videCls}>Tous les modules sont déjà activés ou aucun ne correspond.</li>}
                </ZoneAjout>
              )}
            </section>

            {/* Utilisateurs */}
            <section className={carteCls}>
              <EnteteCarte titre="Utilisateurs rattachés" nombre={currentProfil.users.length}
                ouvert={showAddUser} onToggle={() => setShowAddUser(!showAddUser)} libelleAjout="Rattacher un membre" />
              <ul className="divide-y divide-slate-100">
                {currentProfil.users.map((u) => (
                  <li key={u.user.id} className="flex items-center justify-between gap-3 px-5 py-3">
                    <div className="flex min-w-0 items-center gap-3">
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-slate-900 text-2xs font-semibold text-white">
                        {u.user.prenom?.[0]}{u.user.nom?.[0]}
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-tableau font-medium text-slate-900">{u.user.prenom} {u.user.nom}</p>
                        <p className="truncate text-xs text-slate-500">
                          {u.user.email}{u.user.departement && <> · <span className="uppercase">{u.user.departement}</span></>}
                        </p>
                      </div>
                    </div>
                    <Interrupteur actif={u.status === 'ACTIF'} label={formatStatut(u.status)} onClick={() => handleDeactivateUser(u.user.id)} disabled={isSubmitting} />
                  </li>
                ))}
                {currentProfil.users.length === 0 && <li className={videCls}>Aucun utilisateur rattaché à ce profil.</li>}
              </ul>
              {showAddUser && (
                <ZoneAjout valeur={searchUser} onChange={setSearchUser} placeholder="Rechercher par nom ou email…">
                  {availableUsers.length > 0 ? availableUsers.map((u) => (
                    <li key={u.id}>
                      <button type="button" onClick={() => handleAssignUser(u.id)} disabled={isSubmitting} className={ligneAjoutCls}>
                        <span className="flex min-w-0 items-center gap-3">
                          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-slate-100 text-2xs font-semibold text-slate-600">
                            {u.prenom?.[0]}{u.nom?.[0]}
                          </span>
                          <span className="min-w-0">
                            <span className="block truncate text-tableau font-medium text-slate-800">{u.prenom} {u.nom}</span>
                            <span className="block truncate text-2xs text-slate-400">{u.email}</span>
                          </span>
                        </span>
                        <FiPlus size={14} className="shrink-0 text-slate-400" />
                      </button>
                    </li>
                  )) : <li className={videCls}>Tout le monde est déjà assigné.</li>}
                </ZoneAjout>
              )}
            </section>
          </div>

          {/* ── Configuration générale ── */}
          <aside className={`${carteCls} flex flex-col self-start lg:sticky lg:top-0`}>
            <div className="border-b border-slate-100 px-5 py-3.5">
              <h2 className={titreCarteCls}>Configuration générale</h2>
              <p className="text-xs text-slate-500">Nom et état du profil.</p>
            </div>
            <div className="space-y-4 px-5 py-4">
              <div>
                <label htmlFor="profil-nom" className="mb-1 block text-xs text-slate-500">Désignation du rôle</label>
                <input
                  id="profil-nom"
                  type="text"
                  value={nomProfil || currentProfil.profil}
                  onChange={(e) => setNomProfil(e.target.value.toUpperCase())}
                  placeholder="EX : ADMINISTRATEUR"
                  className={`${champCls} font-medium uppercase placeholder:text-slate-300`}
                />
              </div>
              <div>
                <label htmlFor="profil-statut" className="mb-1 block text-xs text-slate-500">État d'activation</label>
                <select
                  id="profil-statut"
                  value={statut}
                  onChange={(e) => setStatut(e.target.value as 'ACTIF' | 'INACTIF')}
                  className={champCls}
                >
                  <option value="ACTIF">Actif</option>
                  <option value="INACTIF">Inactif</option>
                </select>
              </div>
              <p className="rounded-md bg-slate-50 px-3 py-2 text-xs text-slate-500 ring-1 ring-inset ring-slate-200">
                Toute modification du nom ou du statut s'applique immédiatement aux accès des utilisateurs rattachés.
              </p>
            </div>
            <div className="flex items-center justify-end gap-2 border-t border-slate-100 px-5 py-3.5">
              <button type="button" onClick={() => navigate(-1)}
                className="h-10 rounded-lg border border-slate-200 bg-white px-4 text-sm font-medium text-slate-700 hover:bg-slate-50">
                Annuler
              </button>
              <button type="button" onClick={handleSave}
                disabled={isSubmitting || !hasChanges || isFormInvalid}
                className="flex h-10 items-center gap-2 rounded-lg bg-slate-900 px-4 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-40">
                {isSubmitting && <FiLoader className="animate-spin" size={14} />}
                {isSubmitting ? 'Enregistrement…' : 'Enregistrer'}
              </button>
            </div>
          </aside>
        </div>
      </main>
    </div>
  );
};

export default ProfilFormPage;
