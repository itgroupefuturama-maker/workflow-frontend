// Devis fictif pour l'aperçu des modèles (Paramètres > Documents PDF) : un vol, trois propositions de prix.
import type { DevisLigne, DevisListItem } from '../types/devis.types';

const dans = (jours: number, heure: string) => {
  const d = new Date();
  d.setDate(d.getDate() + jours);
  return `${d.toISOString().slice(0, 10)}T${heure}:00`;
};

const ligne = (o: Partial<DevisLigne> & { id: string }): DevisLigne => ({
  numeroDosRef: '', fournisseur: { libelle: 'Air France' }, numeroVol: 'AF 935', avion: 'Boeing 777', itineraire: null,
  classe: 'ECONOMIE', typePassager: 'ADULTE', nombre: 1,
  dateHeureDepart: dans(30, '01:30'), dateHeureArrive: dans(30, '11:10'), dureeVol: '11h40', dureeEscale: null,
  aeroportDepart: 'Ivato (TNR)', aeroportArrivee: 'Charles de Gaulle (CDG)', conditionModif: null, conditionAnnul: null,
  conditionModification: 'MODIFIABLE_AVEC_PENALITE', conditionRemboursement: 'NON_REMBOURSABLE',
  franchiseBagageType: 'PIECE', franchiseBagageValeur: 1, franchiseBagagePoids: 23,
  typeTrajet: 'SIMPLE', ligneAllerId: null,
  devise: 'EUR', tauxEchange: 5000, puBilletCompagnieDevise: 0, puServiceCompagnieDevise: 0, puPenaliteCompagnieDevise: 0,
  montantBilletCompagnieAriary: 0, montantServiceCompagnieAriary: 0,
  montantBilletClientAriary: 0, montantServiceClientAriary: 0, montantBilletClientDevise: 0, montantServiceClientDevise: 0,
  montantPenaliteClientAriary: 0, montantPenaliteClientDevise: 0, commissionEnDevise: 0, commissionEnAriary: 0,
  destinationVoyage: { ville: 'Paris' },
  serviceProspectionLigne: [],
  ...o,
} as unknown as DevisLigne);

const retour = { numeroVol: 'AF 934', dateHeureDepart: dans(45, '10:30'), dateHeureArrive: dans(45, '23:20'),
  aeroportDepart: 'Charles de Gaulle (CDG)', aeroportArrivee: 'Ivato (TNR)', typeTrajet: 'RETOUR' as const };

export const DEVIS_EXEMPLE = {
  id: 'exemple', reference: 'DV-EXEMPLE', createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(),
  totalGeneral: 18_686_440, statut: 'BROUILLON', url: null, urlPdfCom: null, prospectionEnteteId: '',
  prospectionEntete: { prestation: { id: '', numeroDos: 'DOS-0001', status: '' } },
  prospectionLigne: [
    ligne({ id: 'a', montantBilletClientAriary: 3_500_000 }),
    ligne({ id: 'b', conditionModification: 'MODIFIABLE', franchiseBagageValeur: 2, montantBilletClientAriary: 2_600_000, typePassager: 'ENFANT' }),
    ligne({ id: 'c', typeTrajet: 'ALLER_RETOUR', nombre: 2, montantBilletClientAriary: 12_586_440 }),
    ligne({ id: 'c-r', ...retour, ligneAllerId: 'c', nombre: 2 }),
  ],
} as unknown as DevisListItem;
