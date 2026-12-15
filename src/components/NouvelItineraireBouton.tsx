// « + Nouvel itinéraire » depuis la saisie d'une ligne : ouvre la création (Paramètres › Itinéraires) par-dessus
// la saisie, puis sélectionne le trajet créé dans la cascade. Pays et villes restent ceux d'Odoo.
import { useState } from 'react';
import { createPortal } from 'react-dom';
import { Plus } from 'lucide-react';
import ItineraireModal from './modals/ItineraireModal';
import type { ItineraireCascade } from '../hooks/useItineraireCascade';

export default function NouvelItineraireBouton({ cascade, className = '' }: { cascade: ItineraireCascade; className?: string }) {
  const [ouvert, setOuvert] = useState(false);

  const apresCreation = async (cree?: { villeDepartId: string; villeArriveeId: string; statut?: string }) => {
    await cascade.rechargerPaysDepart();
    // Un itinéraire inactif n'est pas proposé dans la saisie
    if (cree?.villeDepartId && cree.villeArriveeId && cree.statut !== 'INACTIF') {
      await cascade.presetFromIds(cree.villeDepartId, cree.villeArriveeId);
    }
  };

  return (
    <>
      <button type="button" onClick={() => setOuvert(true)}
        className={`inline-flex items-center gap-1 text-2xs font-semibold text-indigo-600 hover:text-indigo-800 hover:underline ${className}`}>
        <Plus size={11} aria-hidden="true" /> Nouvel itinéraire
      </button>
      {/* Portail : la modal de saisie (flou d'arrière-plan, overflow) enfermerait sinon celle-ci */}
      {ouvert && createPortal(
        <ItineraireModal isOpen auDessus editingItineraire={null}
          onClose={() => setOuvert(false)} onSaved={(cree) => { void apresCreation(cree); }} />,
        document.body,
      )}
    </>
  );
}
