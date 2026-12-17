// « Envoyer au client » (ordre du 2026-12-11) : avant Odoo, l'agent produit le document (WhatsApp, PDF ou image) des
// lignes confirmées, puis le serveur enregistre l'envoi (lignes PRETE → ENVOYEE_CLIENT). Le client donne ensuite son
// accord (« Accord du client »), et seulement alors la vente part à Odoo.
import { useDispatch } from 'react-redux';
import { toast } from '../../../../../../components/Toast/toast';
import type { AppDispatch } from '../../../../../../app/store';
import { envoyerReservationClient, type BilletEntete, type BilletLigne } from '../../../../../../app/front_office/billetSlice';
import type { DevisListItem } from '../../../module.pdf/pdf.generation/types/devis.types';
import EnvoiDocumentModal from './EnvoiDocumentModal';

const TAILLE_MAX_DOCUMENT = 5 * 1024 * 1024;

export default function EnvoiClientModal({ reservation, lignes, document, onFermer, onEnvoye }: {
  reservation: BilletEntete;
  /** Lignes envoyées : confirmées (ou déjà envoyées, pour un nouvel envoi) */
  lignes: BilletLigne[];
  /** Document de ces lignes seulement */
  document: DevisListItem;
  onFermer: () => void;
  onEnvoye: () => void;
}) {
  const dispatch = useDispatch<AppDispatch>();
  const renvoi = lignes.every((l) => l.etape === 'ENVOYEE_CLIENT');
  const n = lignes.length;

  const enregistrer = async (fichier: File | null) => {
    // Document gardé sur les lignes et joint à la vente Odoo (2026-12-17_DOCUMENT_CLIENT_VERS_ODOO_REPONSE) ;
    // au-delà de 5 Mo le serveur le refuserait : l'envoi est alors enregistré sans le document
    let documentClient = fichier;
    if (documentClient && documentClient.size > TAILLE_MAX_DOCUMENT) {
      toast.warning('Document trop lourd (plus de 5 Mo) : l’envoi est enregistré sans lui. Choisissez « Simple » pour un document plus léger.');
      documentClient = null;
    }
    const res = await dispatch(envoyerReservationClient({ billetId: reservation.id, billetLigneIds: lignes.map((l) => l.id), documentClient }));
    if (envoyerReservationClient.rejected.match(res)) {
      toast.error(`${res.payload?.message ?? "L'envoi n'a pas été enregistré"}. Le document est prêt : réessayez pour enregistrer l'envoi.`, 'Envoi au client');
      return false;
    }
    toast.success(`${n} ligne${n > 1 ? 's' : ''} marquée${n > 1 ? 's' : ''} « envoyée au client ». Quand le client confirme, cliquez sur « Accord du client ».`);
    return true;
  };

  return (
    <EnvoiDocumentModal
      titre={`${renvoi ? 'Renvoyer' : 'Envoyer'} la réservation ${reservation.numeroBillet} au client`}
      sousTitre={`${n} ligne${n > 1 ? 's' : ''} confirmée${n > 1 ? 's' : ''}, à faire accepter par le client`}
      document={document}
      nomFichier={`${reservation.numeroBillet}.pdf`}
      messageDefaut={`Bonjour, voici le récapitulatif de votre réservation ${reservation.numeroBillet}.`}
      enregistrer={enregistrer}
      garderDocument
      note="L’envoi au client se fait hors de l’application (WhatsApp, e-mail). Ce bouton produit le document et enregistre l’envoi ; le document est gardé sur les lignes et joint à la vente envoyée à Odoo."
      onFermer={onFermer}
      onTermine={onEnvoye}
      resume={
        <ul className="mb-3 space-y-1 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-700">
          {lignes.map((l) => (
            <li key={l.id} className="flex flex-wrap items-center gap-2">
              <span className="font-mono font-semibold">{l.referenceLine}</span>
              <span className="text-slate-500">{l.prospectionLigne?.fournisseur?.libelle ?? ''}</span>
              <span className="text-slate-500">{l.prospectionLigne?.numeroVol} {l.prospectionLigne?.itineraire ?? ''}</span>
              {l.reservation && <span className="font-mono text-slate-400">PNR {l.reservation}</span>}
            </li>
          ))}
        </ul>
      }
    />
  );
}
