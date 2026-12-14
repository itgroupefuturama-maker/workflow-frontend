// « Créer un rappel » depuis une ligne (onglet Devis) : le rappel apparaît dans « Rappels et Tâches » et dans le
// Suivi du dossier.
import { useState, type FormEvent } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { Bell } from 'lucide-react';
import type { AppDispatch, RootState } from '../../app/store';
import { fetchTodosByPrestation } from '../../app/front_office/todosSlice';
import { ModalAdmin } from '../admin';
import { toast } from '../Toast/toast';
import ChampsRappel from './ChampsRappel';
import { creerRappel, rappelValide, versDatetimeLocal, type SaisieRappel } from './rappel';

export default function RappelRapideModal({ prestationId, prospectionLigneId, objetDefaut, momentDefaut, sousTitre, onFermer }: {
  prestationId: string;
  prospectionLigneId?: string;
  objetDefaut: string;
  /** Valeur datetime-local ; par défaut demain à 9 h */
  momentDefaut?: string;
  sousTitre?: string;
  onFermer: () => void;
}) {
  const dispatch = useDispatch<AppDispatch>();
  const googleAccountId = useSelector((s: RootState) => s.user.data?.googleAccount?.[0]?.id);
  const [saisie, setSaisie] = useState<SaisieRappel>(() => {
    const demain = new Date();
    demain.setDate(demain.getDate() + 1);
    demain.setHours(9, 0, 0, 0);
    return { objet: objetDefaut, moment: momentDefaut || versDatetimeLocal(demain), type: 'NORMAL' };
  });
  const [enCours, setEnCours] = useState(false);

  const valider = async (e: FormEvent) => {
    e.preventDefault();
    if (enCours) return;
    if (!rappelValide(saisie)) { toast.warning("Renseignez l'objet et la date du rappel."); return; }
    setEnCours(true);
    try {
      await creerRappel(dispatch, { prestationId, saisie, prospectionLigneId, googleAccountId });
      dispatch(fetchTodosByPrestation(prestationId));
      toast.success('Rappel créé : il apparaît dans « Rappels et Tâches ».');
      onFermer();
    } catch {
      toast.error("Le rappel n'a pas été créé.");
    } finally {
      setEnCours(false);
    }
  };

  return (
    <ModalAdmin ouvert onFermer={onFermer} onSubmit={valider} enCours={enCours} largeur="max-w-lg"
      titre="Créer un rappel" sousTitre={sousTitre} icone={<Bell size={16} aria-hidden="true" />} libelleValider="Créer le rappel">
      <ChampsRappel valeur={saisie} onChange={setSaisie} />
    </ModalAdmin>
  );
}
