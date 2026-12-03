// Libellés d'affichage des packages billet (partagés par le paramétrage et les écrans de dossier)
import type { TypeArticlePackage } from '../../../../../app/front_office/packageTypes';

export const LIBELLE_TYPE_ARTICLE: Record<TypeArticlePackage, string> = {
  BILLET: 'Billet',
  SERVICE: 'Service',
  TOTAL: 'Prix total',
};

export const CLASSE_LABEL: Record<string, string> = { ECONOMIE: 'Économie', PREMIUM: 'Premium', BUSINESS: 'Business', FIRST: 'First' };
export const PASSAGER_LABEL: Record<string, string> = { ADULTE: 'Adulte', ENFANT: 'Enfant', BEBE: 'Bébé', JEUNE: 'Jeune', CONJOINT: 'Conjoint' };
