// Règles des documents d'identité (2026-12-18_DOCUMENTS_CIN_ET_LAISSEZ_PASSER) :
// - date de naissance toujours obligatoire ;
// - dates de délivrance et de validité obligatoires, sauf pour une CIN (souvent sans ces dates) ;
// - laissez-passer : mêmes règles que le passeport pour l'instant.

/** Les dates de délivrance / validité sont-elles obligatoires pour ce type de document ? */
export const datesDocumentObligatoires = (typeDoc?: string | null) => typeDoc !== 'CIN';

/** Champs manquants (libellés) d'une identité ; [] = complet */
export function champsManquantsIdentite(i: {
  prenom?: string; nom?: string; nationalite?: string; referenceDoc?: string; typeDoc?: string | null;
  dateNaissance?: string; dateDelivranceDoc?: string; dateValiditeDoc?: string;
}): string[] {
  const dates = datesDocumentObligatoires(i.typeDoc);
  return [
    i.prenom !== undefined && !i.prenom.trim() && 'prénom',
    i.nom !== undefined && !i.nom.trim() && 'nom',
    i.nationalite !== undefined && !i.nationalite.trim() && 'nationalité',
    i.referenceDoc !== undefined && !i.referenceDoc.trim() && 'n° du document',
    !i.dateNaissance && 'date de naissance',
    dates && !i.dateDelivranceDoc && 'date de délivrance',
    dates && !i.dateValiditeDoc && 'date de validité',
  ].filter(Boolean) as string[];
}
