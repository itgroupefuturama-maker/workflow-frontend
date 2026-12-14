// Ligne de vol d'un rappel rattaché à une ligne (2026-12-12_EBILLET_LIEN_ET_RAPPELS_LIGNE_REPONSE §3) :
// vol, trajet, date de départ et PNR, sous l'objet du rappel. Rien pour un rappel du dossier.
import { Plane } from 'lucide-react';
import type { Todo } from '../../app/front_office/todosSlice';

export default function LigneDuRappel({ ligne }: { ligne?: Todo['prospectionLigne'] }) {
  if (!ligne) return null;
  const depart = ligne.dateHeureDepart
    ? new Date(ligne.dateHeureDepart).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short' }) : null;
  const texte = [ligne.numeroVol, ligne.itineraire, depart, ligne.numeroReservation && `PNR ${ligne.numeroReservation}`]
    .filter(Boolean).join(' · ');
  if (!texte) return null;
  return (
    <span className="mt-0.5 flex items-center gap-1 text-2xs font-normal not-italic text-sky-700" title="Ligne concernée par le rappel">
      <Plane size={10} aria-hidden="true" className="shrink-0" />
      <span className="truncate">{texte}</span>
    </span>
  );
}
