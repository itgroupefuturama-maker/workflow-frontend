import { useState, useEffect } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import {
  createDossier,
  fetchDossiers,
  resetDossier,
  resetAllDossiers,
} from '../../app/back_office/numerotationSlice';
import type { RootState, AppDispatch } from '../../app/store';
import type { Dossier } from '../../app/back_office/numerotationSlice';
import { FiPlus, FiHash, FiRefreshCw, FiLoader, FiRotateCcw } from 'react-icons/fi';
import ConfirmDialog from '../../components/ConfirmDialog';
import { ActionsLigne, BoutonAdmin, ChampAdmin, MessageAdmin, ModalAdmin, PageAdmin, TableauAdmin, inputAdmin, type ColonneAdmin } from '../../components/admin';

const Numerotation = () => {
  const dispatch = useDispatch<AppDispatch>();

  const { data: dossiers, loading: globalLoading, error: globalError } = useSelector(
    (state: RootState) => state.numerotation
  );
  const { data: modules, loading: modulesLoading } = useSelector(
    (state: RootState) => state.modules
  );

  // States UI
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  // États formulaire – AJOUT DE moduleId
  const [formData, setFormData] = useState({
    perimetre: '',
    type: 'DOSSIER',
    suffixe: '',
    moduleId: '', // Nouveau champ obligatoire
  });

  useEffect(() => {
    dispatch(fetchDossiers());
  }, [dispatch]);

  const resetForm = () => {
    setFormData({ perimetre: '', type: 'DOSSIER', suffixe: '', moduleId: '' });
    setError('');
    setSuccess('');
    setIsModalOpen(false);
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!formData.moduleId) {
      setError('Veuillez sélectionner un module.');
      return;
    }

    setIsSubmitting(true);
    setError('');
    setSuccess('');

    const payload = {
      perimetre: formData.perimetre.trim(),
      type: formData.type,
      suffixe: formData.suffixe.trim().toUpperCase(),
      moduleId: formData.moduleId,
    };

    const result = await dispatch(createDossier(payload));

    if (createDossier.fulfilled.match(result)) {
      setSuccess('Configuration de dossier créée avec succès !');

      // On reset le formulaire et on referme la modale
      setTimeout(() => {
        resetForm(); // ferme la modale + reset champs

        // 🔄 On recharge les dossiers APRÈS la fermeture pour éviter les conflits de référence
        dispatch(fetchDossiers());
      }, 800); // un peu plus court, plus fluide

    } else if (createDossier.rejected.match(result)) {
      const errorMessage = result.error.message || 'Erreur inconnue lors de la création';
      console.error('❌ Erreur création dossier :', result.error);
      setError(`Échec : ${errorMessage}`);
    } else {
      // This handles any other case (shouldn't happen with createAsyncThunk)
      setError('Une erreur inattendue est survenue');
    }

    setIsSubmitting(false);
  };

  // Remise à zéro : un périmètre (id) ou tous ('TOUS') — confirmée via ConfirmDialog
  const [aReinitialiser, setAReinitialiser] = useState<Dossier | 'TOUS' | null>(null);

  const handleReset = async (id: string) => {
    setIsSubmitting(true);
    await dispatch(resetDossier({ id }));
    setIsSubmitting(false);
  };

  const handleResetAll = async () => {
    setIsSubmitting(true);
    await dispatch(resetAllDossiers());
    setIsSubmitting(false);
  };

  const colonnes: ColonneAdmin<Dossier>[] = [
    {
      cle: 'perimetre', titre: 'Périmètre',
      rendu: (d) => (
        <div className="leading-tight">
          <p className="font-medium uppercase text-slate-900">{d.perimetre}</p>
          <p className="text-2xs text-slate-400">Créé le {new Date(d.dateCreation).toLocaleDateString()}</p>
        </div>
      ),
    },
    {
      cle: 'type', titre: 'Type', className: 'w-28',
      rendu: (d) => <span className="rounded-full bg-slate-100 px-2 py-0.5 text-2xs font-semibold text-slate-600 ring-1 ring-slate-200">{d.type}</span>,
    },
    {
      cle: 'suffixe', titre: 'Suffixe', className: 'w-32',
      rendu: (d) => <span className="rounded-md bg-slate-100 px-2 py-0.5 font-mono text-xs font-semibold text-slate-700">{d.suffixe}</span>,
    },
    {
      cle: 'numero', titre: 'Numéro actuel', align: 'droite', className: 'w-32',
      rendu: (d) => <span className="font-mono text-base font-semibold tabular-nums text-slate-900">{d.numero}</span>,
    },
    {
      cle: 'actions', titre: <span className="sr-only">Actions</span>, align: 'droite', className: 'w-20',
      rendu: (d) => (
        <ActionsLigne actions={[
          { libelle: 'Remettre à zéro la numérotation', icone: <FiRotateCcw size={14} />, ton: 'alerte', desactive: isSubmitting, onClick: () => setAReinitialiser(d) },
        ]} />
      ),
    },
  ];

  return (
    <PageAdmin
      surtitre="Exploitation"
      titre="Numérotation"
      description="Compteurs et formats de dossiers par périmètre et module."
      icone={<FiHash size={16} />}
      accent="ambre"
      actions={<>
        <BoutonAdmin variante="secondaire" icone={<FiRefreshCw size={15} />} onClick={() => setAReinitialiser('TOUS')} disabled={isSubmitting}
          className="text-red-600! hover:bg-red-50!">
          Reset global
        </BoutonAdmin>
        <BoutonAdmin icone={<FiPlus size={15} />} onClick={() => setIsModalOpen(true)}>
          Nouveau dossier
        </BoutonAdmin>
      </>}
    >
      <MessageAdmin texte={globalError} erreur />

      <TableauAdmin
        colonnes={colonnes}
        lignes={dossiers}
        cleLigne={(d) => d.id}
        chargement={globalLoading}
        texteRecherche={(d) => `${d.perimetre} ${d.type} ${d.suffixe}`}
        placeholderRecherche="Périmètre, type ou suffixe…"
        libelleCompte="format"
        vide="Aucun format de dossier. Créez le premier avec « Nouveau dossier »."
      />

      <ModalAdmin
        ouvert={isModalOpen}
        titre="Nouveau format de dossier"
        sousTitre="Paramètres › Exploitation"
        icone={<FiHash size={15} />}
        onFermer={resetForm}
        onSubmit={handleCreate}
        enCours={isSubmitting}
        pied={<>
          <BoutonAdmin variante="secondaire" onClick={resetForm} disabled={isSubmitting}>Annuler</BoutonAdmin>
          <BoutonAdmin type="submit" disabled={isSubmitting || modulesLoading || modules.length === 0}
            icone={isSubmitting ? <FiLoader className="animate-spin" size={14} /> : undefined}>
            {isSubmitting ? 'Enregistrement…' : 'Créer le format'}
          </BoutonAdmin>
        </>}
      >
        <ChampAdmin libelle="Module" requis>
          {modulesLoading ? (
            <span className="flex h-9 items-center gap-2 rounded-lg bg-slate-50 px-3 text-sm text-slate-500">
              <FiLoader className="animate-spin" size={14} /> Chargement des modules…
            </span>
          ) : modules.length === 0 ? (
            <span className="flex h-9 items-center rounded-lg border border-red-200 bg-red-50 px-3 text-sm text-red-700">Aucun module disponible</span>
          ) : (
            <select value={formData.moduleId} onChange={(e) => setFormData({ ...formData, moduleId: e.target.value })} className={inputAdmin} required>
              <option value="">— Choisir un module —</option>
              {[...modules] // ✅ On crée une copie superficielle pour ne pas toucher au store
                .sort((a, b) => a.nom.localeCompare(b.nom))
                .map((mod) => (
                  <option key={mod.id} value={mod.id}>{mod.nom} ({mod.code})</option>
                ))}
            </select>
          )}
        </ChampAdmin>

        <ChampAdmin libelle="Périmètre" requis>
          <input type="text" value={formData.perimetre} onChange={(e) => setFormData({ ...formData, perimetre: e.target.value })}
            placeholder="Ex: Dossier Visa" className={inputAdmin} required />
        </ChampAdmin>

        <div className="grid grid-cols-2 gap-4">
          <ChampAdmin libelle="Suffixe" requis>
            <input type="text" value={formData.suffixe} onChange={(e) => setFormData({ ...formData, suffixe: e.target.value.toUpperCase() })}
              placeholder="Ex: DOSVIS" className={`${inputAdmin} font-mono uppercase`} required />
          </ChampAdmin>
          <ChampAdmin libelle="Type">
            <select value={formData.type} onChange={(e) => setFormData({ ...formData, type: e.target.value })} className={inputAdmin}>
              <option value="DOSSIER">DOSSIER</option>
              <option value="DEVIS">DEVIS</option>
            </select>
          </ChampAdmin>
        </div>

        <MessageAdmin texte={error} erreur />
        <MessageAdmin texte={success} />
      </ModalAdmin>

      <ConfirmDialog
        isOpen={!!aReinitialiser}
        title={aReinitialiser === 'TOUS' ? 'Reset global de la numérotation' : 'Remettre à zéro la numérotation'}
        message={aReinitialiser === 'TOUS'
          ? 'ATTENTION : Reset la numérotation pour TOUS les dossiers ?'
          : aReinitialiser ? `Voulez-vous vraiment remettre à zéro la numérotation du périmètre « ${aReinitialiser.perimetre} » ?` : ''}
        confirmLabel="Remettre à zéro"
        tone={aReinitialiser === 'TOUS' ? 'danger' : 'warning'}
        isLoading={isSubmitting}
        onClose={() => setAReinitialiser(null)}
        onConfirm={async () => {
          if (aReinitialiser === 'TOUS') await handleResetAll();
          else if (aReinitialiser) await handleReset(aReinitialiser.id);
          setAReinitialiser(null);
        }}
      />
    </PageAdmin>
  );
};

export default Numerotation;