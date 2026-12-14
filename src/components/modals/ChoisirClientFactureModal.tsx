// Choix du vrai client facturé d'un dossier créé avec « Client à définir » (2026-12-10_CLIENT_FACTURE_TEMPORAIRE_REPONSE §2).
// Obligatoire avant tout envoi à Odoo. Le serveur lie les passagers au client (la commission ne dépend plus du
// client : grille de commission) ; le crédit du client choisi est affiché pour information.
import { useEffect, useState, type FormEvent } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { FiUserCheck } from 'react-icons/fi';
import type { AppDispatch, RootState } from '../../app/store';
import { fetchClientFactures } from '../../app/back_office/clientFacturesSlice';
import { setCurrentClientFactureId, type DossierCommun } from '../../app/front_office/dossierCommunSlice';
import {
  choisirClientFactureDossier,
  ErreurChoixClient,
  estClientTemporaire,
  type ResultatChoixClient,
} from '../../app/front_office/clientTemporaire';
import { useCreditClient } from '../clientPanel/credit/credit';
import AlerteCreditCreation from '../clientPanel/credit/AlerteCreditCreation';
import ClientFactureSelect from '../ClientFactureSelect';
import { ModalAdmin, ChampAdmin } from '../admin';
import { toast } from '../Toast/toast';

export default function ChoisirClientFactureModal({ dossier, raison, onFermer, onChoisi }: {
  dossier: DossierCommun;
  /** Pourquoi on le demande maintenant (ex. « avant l'envoi à Odoo ») */
  raison?: string;
  onFermer: () => void;
  onChoisi: (resultat: ResultatChoixClient) => void;
}) {
  const dispatch = useDispatch<AppDispatch>();
  const clients = useSelector((s: RootState) => s.clientFactures.data);
  const [clientId, setClientId] = useState<string | null>(null);
  const [enCours, setEnCours] = useState(false);
  const credit = useCreditClient(clientId);

  useEffect(() => {
    if (clients.length === 0) dispatch(fetchClientFactures());
  }, [clients.length, dispatch]);

  const valider = async (e: FormEvent) => {
    e.preventDefault();
    if (enCours) return;
    if (!clientId) {
      toast.warning('Choisissez le client facturé.');
      return;
    }
    setEnCours(true);
    try {
      const r = await choisirClientFactureDossier(dossier.id, clientId);
      // Dossier actif mis à jour : bandeau, crédit, bénéficiaires du client
      dispatch(setCurrentClientFactureId({ ...dossier, ...r.dossier }));
      const details = [
        r.beneficiairesLies > 0 && `${r.beneficiairesLies} passager${r.beneficiairesLies > 1 ? 's' : ''} lié${r.beneficiairesLies > 1 ? 's' : ''} au client`,
        r.commissionsRecalculees.length > 0
          && `commission recalculée sur ${r.commissionsRecalculees.length} ligne${r.commissionsRecalculees.length > 1 ? 's' : ''} (${r.commissionsRecalculees.map((c) => c.numeroDosRef).join(', ')})`,
      ].filter(Boolean);
      toast.success(`Client facturé : ${r.dossier.clientfacture?.libelle ?? ''}.${details.length ? ` ${details.join(' ; ')}.` : ''}`);
      onChoisi(r);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Le client facturé n’a pas été enregistré');
      if (err instanceof ErreurChoixClient && err.code === 'CLIENT_FACTURE_DEJA_DEFINI') onFermer();
    } finally {
      setEnCours(false);
    }
  };

  return (
    <ModalAdmin ouvert onFermer={onFermer} onSubmit={valider} enCours={enCours} largeur="max-w-lg"
      titre="Choisir le client facturé" sousTitre={`Dossier n° ${dossier.numero} : « Client à définir »`}
      icone={<FiUserCheck size={16} aria-hidden="true" />} libelleValider="Enregistrer le client">
      <p className="text-sm text-slate-700">
        {raison ?? 'Le dossier a été créé sans client facturé.'} Le client choisi ne pourra plus être changé ensuite.
      </p>
      <ChampAdmin libelle="Client facturé" requis>
        <ClientFactureSelect clients={clients.filter((c) => !estClientTemporaire(c))} value={clientId} onChange={setClientId} />
      </ChampAdmin>
      {clientId && <AlerteCreditCreation etat={credit} compact />}
      <ul className="list-disc space-y-0.5 pl-5 text-xs text-slate-500">
        <li>Les passagers déjà choisis sur les lignes sont liés à ce client.</li>
      </ul>
    </ModalAdmin>
  );
}
