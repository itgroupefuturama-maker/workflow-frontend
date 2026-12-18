// Modification des conditions tarifaires d'une ligne (2026-12-15_CONDITIONS_TARIFAIRES_LIGNE_REPONSE) :
// possible jusqu'à l'émission, même en devis ou en réservation ; le retour a ses propres conditions (il suit l'aller tant qu'il a les mêmes).
import { useEffect, useState, type FormEvent } from 'react';
import { BadgeCheck } from 'lucide-react';
import { ModalAdmin } from '../../../../../components/admin';
import { toast } from '../../../../../components/Toast/toast';
import { messageErreurApi } from '../../../../../components/modals/commissionEntete';
import type { ProspectionLigne } from '../../../../../app/front_office/prospectionsLignesSlice';
import { modifierConditionsTarifairesLigne } from '../../../../../app/front_office/prospectionLigneApi';
import ChampsConditionsTarifaires from './ChampsConditionsTarifaires';
import {
  conditionsTarifairesDeLigne, conditionsTarifairesVides, validerConditionsTarifaires, versPayloadConditionsTarifaires,
  type ConditionsTarifaires,
} from './conditionsTarifaires';

export default function ConditionsTarifairesModal({ ligne, onFermer, onModifiee }: {
  ligne: ProspectionLigne | null;
  onFermer: () => void;
  onModifiee: () => void;
}) {
  const [valeur, setValeur] = useState<ConditionsTarifaires>(conditionsTarifairesVides());
  const [enCours, setEnCours] = useState(false);

  useEffect(() => {
    if (ligne) setValeur(conditionsTarifairesDeLigne(ligne));
  }, [ligne]);

  if (!ligne) return null;

  const valider = async (e: FormEvent) => {
    e.preventDefault();
    if (!validerConditionsTarifaires(valeur, (m) => toast.error(m))) return;
    setEnCours(true);
    try {
      await modifierConditionsTarifairesLigne(ligne.id, versPayloadConditionsTarifaires(valeur));
      toast.success(`Conditions tarifaires de ${ligne.numeroDosRef} enregistrées`);
      onModifiee();
      onFermer();
    } catch (err) {
      toast.error(messageErreurApi(err, 'Les conditions n’ont pas pu être enregistrées'), 'Conditions tarifaires');
    } finally {
      setEnCours(false);
    }
  };

  return (
    <ModalAdmin ouvert onFermer={onFermer} onSubmit={valider} enCours={enCours}
      titre={`Conditions tarifaires de ${ligne.numeroDosRef}`}
      sousTitre={`${ligne.fournisseur?.libelle ?? 'Compagnie'} · ${ligne.numeroVol || '—'}${ligne.ligneRetour ? " · le retour suit s'il a les mêmes" : ligne.ligneAllerId ? ' · conditions propres au retour' : ''} · affichées au client sous le prix`}
      icone={<BadgeCheck size={16} aria-hidden="true" />} largeur="max-w-2xl">
      <ChampsConditionsTarifaires value={valeur} onChange={setValeur} disabled={enCours} />
    </ModalAdmin>
  );
}
