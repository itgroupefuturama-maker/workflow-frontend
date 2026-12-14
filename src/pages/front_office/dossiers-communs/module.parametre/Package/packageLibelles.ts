// Libellés d'affichage des packages billet (partagés par le paramétrage et les écrans de dossier)
import type { TypeArticlePackage } from '../../../../../app/front_office/packageTypes';
import { LIBELLE_CLASSE_VOL } from '../../../../../app/front_office/classeVol';

export const LIBELLE_TYPE_ARTICLE: Record<TypeArticlePackage, string> = {
  BILLET: 'Billet',
  SERVICE: 'Service',
  TOTAL: 'Prix total',
};

export const CLASSE_LABEL: Record<string, string> = LIBELLE_CLASSE_VOL;
export const PASSAGER_LABEL: Record<string, string> = { ADULTE: 'Adulte', ENFANT: 'Enfant', BEBE: 'Bébé', JEUNE: 'Jeune', CONJOINT: 'Conjoint' };
