import { useState, useEffect, useMemo } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import {
  fetchProfiles,
  createProfil,
  updateProfil,
} from '../../app/back_office/profilesSlice';
import type { RootState, AppDispatch } from '../../app/store';
import type { Profil } from '../../app/back_office/profilesSlice';
import { FiPlus, FiShield, FiEdit2 } from 'react-icons/fi';
import { ActionsLigne, BadgeStatut, BoutonAdmin, ChampAdmin, MessageAdmin, ModalAdmin, PageAdmin, TableauAdmin, inputAdmin, type ColonneAdmin } from '../../components/admin';
import { useNavigate } from 'react-router-dom';

const useAppDispatch = () => useDispatch<AppDispatch>();

// ── Liste de pastilles repliable ──────────────────────────────────────────────
const BadgeList = ({ items }: { items: string[] }) => {
  const [expanded, setExpanded] = useState(false);
  const LIMIT = 2;
  const visible = expanded ? items : items.slice(0, LIMIT);
  const rest = items.length - LIMIT;

  if (items.length === 0) return <span className="text-slate-300">—</span>;

  return (
    <div className="flex max-w-[260px] flex-wrap gap-1" onClick={(e) => e.stopPropagation()}>
      {visible.map((label, i) => (
        <span key={i} title={label}
          className="max-w-[140px] truncate rounded-full bg-slate-100 px-2 py-0.5 text-2xs font-medium text-slate-600 ring-1 ring-slate-200/70">
          {label}
        </span>
      ))}
      {rest > 0 && (
        <button type="button" onClick={() => setExpanded(!expanded)}
          title={expanded ? undefined : items.slice(LIMIT).join(', ')}
          className="rounded-full px-1.5 py-0.5 text-2xs font-medium text-slate-500 hover:text-slate-900">
          {expanded ? 'Réduire' : `+${rest}`}
        </button>
      )}
    </div>
  );
};

const ProfilPage = () => {
  const navigate = useNavigate();
  const dispatch = useAppDispatch();
  const { data: profiles, loading, error: globalError } = useSelector((state: RootState) => state.profiles);

  useEffect(() => {
    dispatch(fetchProfiles());
  }, [dispatch]);

  const [activeModal, setActiveModal] = useState<'none' | 'form'>('none');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [editingProfil, setEditingProfil] = useState<Profil | null>(null);
  const [message, setMessage] = useState({ text: '', isError: false });
  const [nomProfil, setNomProfil] = useState('');

  // Filtre de statut (la recherche est faite par TableauAdmin ; liste courte, côté client)
  const [statutFilter, setStatutFilter] = useState<'' | 'ACTIF' | 'INACTIF'>('');
  const profilsFiltres = useMemo(
    () => profiles.filter((p) => !statutFilter || p.status === statutFilter),
    [profiles, statutFilter],
  );

  const closeModal = () => {
    setActiveModal('none');
    setEditingProfil(null);
    setNomProfil('');
    setMessage({ text: '', isError: false });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    const payload = { profil: nomProfil };

    if (editingProfil) {
      const result = await dispatch(updateProfil({ id: editingProfil.id, ...payload }));
      if (updateProfil.fulfilled.match(result)) {
        setMessage({ text: 'Profil mis à jour !', isError: false });
        setTimeout(closeModal, 1500);
      } else {
        setMessage({ text: 'Erreur lors de la mise à jour.', isError: true });
      }
    } else {
      const result = await dispatch(createProfil(payload));
      if (createProfil.fulfilled.match(result)) {
        setMessage({ text: 'Profil créé !', isError: false });
        setTimeout(closeModal, 1500);
      } else {
        setMessage({ text: 'Erreur lors de la création.', isError: true });
      }
    }
    setIsSubmitting(false);
  };

  const ouvrirProfil = (id: string) => navigate(`/parametre/profil/${id}`);

  const colonnes: ColonneAdmin<Profil>[] = [
    {
      cle: 'profil', titre: 'Profil',
      rendu: (prof) => (
        <div className="flex items-center gap-2.5 whitespace-nowrap">
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-blue-50 text-marine ring-1 ring-blue-100"><FiShield size={13} /></span>
          <span className="font-semibold uppercase text-slate-900">{prof.profil}</span>
        </div>
      ),
    },
    { cle: 'privileges', titre: 'Privilèges', rendu: (prof) => <BadgeList items={prof.privileges?.map((p) => p.privilege.privilege) ?? []} /> },
    { cle: 'modules', titre: 'Modules', rendu: (prof) => <BadgeList items={prof.modules?.map((p) => p.module.nom) ?? []} /> },
    { cle: 'users', titre: 'Utilisateurs', rendu: (prof) => <BadgeList items={prof.users?.map((p) => `${p.user.prenom} ${p.user.nom}`) ?? []} /> },
    { cle: 'statut', titre: 'Statut', className: 'w-28', rendu: (prof) => <BadgeStatut statut={prof.status} /> },
    {
      cle: 'creation', titre: 'Créé le', className: 'whitespace-nowrap',
      rendu: (prof) => <span className="text-slate-500">{prof.dateCreation
        ? new Date(prof.dateCreation).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric' })
        : '—'}</span>,
    },
    {
      cle: 'actions', titre: <span className="sr-only">Actions</span>, align: 'droite', className: 'w-16',
      rendu: (prof) => <ActionsLigne actions={[{ libelle: 'Ouvrir le profil (privilèges, modules, utilisateurs)', icone: <FiEdit2 size={14} />, onClick: () => ouvrirProfil(prof.id) }]} />,
    },
  ];

  return (
    <PageAdmin
      surtitre="Accès & Sécurité"
      titre="Profils"
      description="Rôles et permissions : privilèges, modules et utilisateurs rattachés. Cliquez sur une ligne pour l'ouvrir."
      icone={<FiShield size={16} />}
      accent="marine"
      actions={<BoutonAdmin icone={<FiPlus size={15} />} onClick={() => setActiveModal('form')}>Nouveau profil</BoutonAdmin>}
    >
      <MessageAdmin texte={globalError} erreur />

      <TableauAdmin
        colonnes={colonnes}
        lignes={profilsFiltres}
        cleLigne={(p) => p.id}
        chargement={loading}
        onClicLigne={(p) => ouvrirProfil(p.id)}
        texteRecherche={(p) => p.profil}
        placeholderRecherche="Rechercher un profil…"
        libelleCompte="profil"
        vide={statutFilter ? 'Aucun profil avec ce statut.' : 'Aucun profil.'}
        filtres={
          <div className="inline-flex rounded-lg bg-slate-100 p-0.5">
            {([['', 'Tous'], ['ACTIF', 'Actifs'], ['INACTIF', 'Inactifs']] as const).map(([v, l]) => (
              <button key={v} type="button" onClick={() => setStatutFilter(v)}
                className={`h-8 rounded-md px-3 text-xs font-medium transition-colors ${statutFilter === v ? 'bg-white text-marine shadow-sm' : 'text-slate-500 hover:text-slate-800'}`}>
                {l}
              </button>
            ))}
          </div>
        }
      />

      <ModalAdmin
        ouvert={activeModal === 'form'}
        titre={editingProfil ? 'Modifier le profil' : 'Nouveau profil'}
        sousTitre="Accès & Sécurité"
        icone={<FiShield size={15} />}
        onFermer={closeModal}
        onSubmit={handleSubmit}
        enCours={isSubmitting}
        libelleValider={editingProfil ? 'Enregistrer' : 'Créer le profil'}
      >
        <ChampAdmin libelle="Nom du profil" requis aide="Ex. ADMIN, AGENT, MANAGER. Privilèges et modules se règlent ensuite dans la fiche du profil.">
          <input type="text" autoFocus placeholder="ADMIN" value={nomProfil} onChange={(e) => setNomProfil(e.target.value.toUpperCase())} required
            className={`${inputAdmin} font-medium uppercase placeholder:normal-case`} />
        </ChampAdmin>
        <MessageAdmin texte={message.text} erreur={message.isError} />
      </ModalAdmin>
    </PageAdmin>
  );
};

export default ProfilPage;
