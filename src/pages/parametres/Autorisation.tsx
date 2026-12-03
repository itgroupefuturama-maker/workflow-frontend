import { useEffect, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { fetchAutorisations } from '../../app/back_office/autorisationsSlice';
import type { RootState, AppDispatch } from '../../app/store';
import { FiClock, FiList, FiSettings, FiEdit2, FiLoader } from 'react-icons/fi';
import { useNavigate } from 'react-router-dom';
import type { Profil } from '../../app/back_office/profilesSlice';
import { ActionsLigne, BadgeStatut, BoutonAdmin, ModalAdmin, PageAdmin, TableauAdmin, type ColonneAdmin } from '../../components/admin';

const useAppDispatch = () => useDispatch<AppDispatch>();

const AutorisationPage = () => {
  const navigate = useNavigate();
  const dispatch = useAppDispatch();
  const { data: autorisations, loading,} = useSelector((state: RootState) => state.autorisations);
  const { data: profiles } = useSelector((state: RootState) => state.profiles);

  const [activeTab, setActiveTab] = useState<'modules' | 'users'>('modules');
  const [showHistory, setShowHistory] = useState(false);

  // Dans AutorisationPage.tsx
  useEffect(() => {
    // On lance systématiquement le fetch pour synchroniser les données
    // sans bloquer l'affichage des données déjà présentes dans le store.
    dispatch(fetchAutorisations());
  }, [dispatch]);

  // On récupère le PREMIER élément du tableau pour le panneau
  const firstAuth = autorisations.length > 0 ? autorisations[0] : null;

  const dateHeure = (iso: string) =>
    `${new Date(iso).toLocaleDateString('fr-FR')} à ${new Date(iso).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}`;
  const pastilles = (items: { id: string; texte: string }[], cls: string) =>
    items.length === 0 ? <span className="text-slate-300">—</span> : (
      <div className="flex max-w-md flex-wrap gap-1">
        {items.map((it) => <span key={it.id} className={`rounded-full px-2 py-0.5 text-2xs font-medium ring-1 ${cls}`}>{it.texte}</span>)}
      </div>
    );
  const ouvrirProfil = (id: string) => navigate(`/parametre/profil/${id}`);

  const colonnes: ColonneAdmin<Profil>[] = [
    { cle: 'profil', titre: 'Profil', rendu: (prof) => <span className="font-semibold uppercase text-slate-900">{prof.profil}</span> },
    ...(activeTab === 'modules' ? [
      { cle: 'modules', titre: 'Modules', rendu: (prof: Profil) => pastilles((prof.modules ?? []).map((m) => ({ id: m.module.id, texte: m.module.nom })), 'bg-blue-50 text-marine ring-blue-100') },
      {
        cle: 'fonctionnalite', titre: 'Fonctionnalité',
        rendu: (prof: Profil) => {
          const t = (prof.modules ?? []).map((m) => m.module.description).filter(Boolean).join(', ');
          return t ? <span className="block max-w-xs truncate text-xs text-slate-500" title={t}>{t}</span> : <span className="text-slate-300">—</span>;
        },
      },
      { cle: 'privileges', titre: 'Privilèges', rendu: (prof: Profil) => pastilles((prof.privileges ?? []).map((p) => ({ id: p.privilege.id, texte: p.privilege.privilege })), 'bg-slate-100 text-slate-600 ring-slate-200') },
    ] : [
      { cle: 'users', titre: 'Utilisateurs', rendu: (prof: Profil) => pastilles((prof.users ?? []).map((u) => ({ id: u.user.id, texte: `${u.user.nom} ${u.user.prenom}` })), 'bg-emerald-50 text-emerald-700 ring-emerald-100') },
    ]),
    {
      cle: 'actions', titre: <span className="sr-only">Actions</span>, align: 'droite' as const, className: 'w-16',
      rendu: (prof: Profil) => <ActionsLigne actions={[{ libelle: 'Modifier le profil', icone: <FiEdit2 size={14} />, onClick: () => ouvrirProfil(prof.id) }]} />,
    },
  ];

  return (
    <PageAdmin
      surtitre="Accès & Sécurité"
      titre="Autorisations"
      description="Modules, privilèges et utilisateurs de chaque profil."
      icone={<FiSettings size={16} />}
      accent="marine"
      actions={autorisations.length > 0 && (
        <BoutonAdmin variante="secondaire" icone={<FiList size={15} />} onClick={() => setShowHistory(true)}>
          Historique ({autorisations.length})
        </BoutonAdmin>
      )}
    >
      {/* Autorisation en vigueur */}
      {firstAuth && (
        <section className="flex flex-wrap items-center gap-4 rounded-xl border border-slate-200 bg-white px-5 py-4 shadow-sm">
          <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-blue-50 text-marine ring-1 ring-blue-100"><FiClock size={18} /></span>
          <div className="min-w-0 flex-1">
            <p className="text-2xs font-semibold uppercase tracking-wider text-slate-400">Autorisation en vigueur</p>
            <p className="text-base font-semibold text-slate-900">N° {firstAuth.numero}</p>
            <p className="text-xs text-slate-500">
              Activée le {dateHeure(firstAuth.date)}
              {firstAuth.dateDesactivation && <> · désactivée le {dateHeure(firstAuth.dateDesactivation)}</>}
            </p>
          </div>
          {loading && <FiLoader className="animate-spin text-slate-400" size={15} aria-label="Mise à jour" />}
          <BadgeStatut statut={firstAuth.status} />
        </section>
      )}

      <TableauAdmin
        colonnes={colonnes}
        lignes={profiles}
        cleLigne={(p) => p.id}
        chargement={loading && autorisations.length === 0}
        texteRecherche={(p) => `${p.profil} ${(p.modules ?? []).map((m) => m.module.nom).join(' ')} ${(p.users ?? []).map((u) => `${u.user.nom} ${u.user.prenom}`).join(' ')}`}
        placeholderRecherche="Profil, module ou utilisateur…"
        libelleCompte="profil"
        vide="Aucun profil."
        filtres={
          <div role="tablist" className="inline-flex rounded-lg bg-slate-100 p-0.5">
            {([['modules', 'Profil / Module'], ['users', 'Profil / Utilisateur']] as const).map(([v, l]) => (
              <button key={v} type="button" role="tab" aria-selected={activeTab === v} onClick={() => setActiveTab(v)}
                className={`h-8 rounded-md px-3 text-xs font-medium transition-colors ${activeTab === v ? 'bg-white text-marine shadow-sm' : 'text-slate-500 hover:text-slate-800'}`}>
                {l}
              </button>
            ))}
          </div>
        }
      />

      <ModalAdmin
        ouvert={showHistory}
        titre="Historique des autorisations"
        sousTitre={`${autorisations.length} autorisation${autorisations.length > 1 ? 's' : ''}`}
        icone={<FiClock size={15} />}
        onFermer={() => setShowHistory(false)}
        largeur="max-w-2xl"
        pied={<BoutonAdmin variante="secondaire" onClick={() => setShowHistory(false)}>Fermer</BoutonAdmin>}
      >
        <ol className="flex flex-col gap-2">
          {autorisations.map((auth, index) => (
            <li key={auth.id}
              className={`flex items-start justify-between gap-3 rounded-lg border px-4 py-3 ${index === 0 ? 'border-blue-200 bg-ciel-clair/40' : 'border-slate-200'}`}>
              <div>
                <p className="flex items-center gap-2 text-2xs font-semibold uppercase tracking-wider text-marine">
                  N° {auth.numero}
                  {index === 0 && <span className="rounded-full bg-marine px-1.5 py-0.5 text-2xs text-white">Actuelle</span>}
                </p>
                <p className="text-sm text-slate-800">Activée le {dateHeure(auth.date)}</p>
                {auth.dateDesactivation && <p className="text-xs text-slate-500">Désactivée le {dateHeure(auth.dateDesactivation)}</p>}
              </div>
              <BadgeStatut statut={auth.status} />
            </li>
          ))}
        </ol>
      </ModalAdmin>
    </PageAdmin>
  );
};

export default AutorisationPage;
