// Conditions tarifaires d'une ligne de billet (2026-12-15_CONDITIONS_TARIFAIRES_LIGNE_REPONSE) :
// informations en plus, sans effet sur les prix. Modifiables jusqu'à l'émission ; un retour suit son aller.
import type {
  ConditionModification, ConditionRemboursement, ConditionsTarifairesPayload, FranchiseBagageType,
} from '../../../../../app/front_office/prospectionsLignesSlice';

/** Saisie dans les formulaires (la valeur du bagage reste du texte tant qu'on tape) */
export interface ConditionsTarifaires {
  conditionRemboursement: ConditionRemboursement | null;
  conditionModification: ConditionModification | null;
  franchiseBagageType: FranchiseBagageType | null;
  franchiseBagageValeur: string;
  billetPerduNoShow: boolean;
}

export const REMBOURSEMENTS: { value: ConditionRemboursement; label: string }[] = [
  { value: 'NON_REMBOURSABLE', label: 'Non remboursable' },
  { value: 'REMBOURSABLE_AVEC_PENALITE', label: 'Remboursable avec pénalité' },
];

export const MODIFICATIONS: { value: ConditionModification; label: string }[] = [
  { value: 'MODIFIABLE', label: 'Modifiable' },
  { value: 'MODIFIABLE_AVEC_PENALITE', label: 'Modifiable avec pénalité' },
  { value: 'NON_MODIFIABLE', label: 'Non modifiable' },
];

export const BAGAGES: { value: FranchiseBagageType; label: string; unite: string; max: number }[] = [
  { value: 'PIECE', label: 'Pièces', unite: 'PC', max: 10 },
  { value: 'KILO', label: 'Kilos', unite: 'kg', max: 100 },
];

export const conditionsTarifairesVides = (): ConditionsTarifaires => ({
  conditionRemboursement: null,
  conditionModification: null,
  franchiseBagageType: null,
  franchiseBagageValeur: '',
  billetPerduNoShow: false,
});

export const conditionsTarifairesDeLigne = (l: ConditionsTarifairesPayload): ConditionsTarifaires => ({
  conditionRemboursement: l.conditionRemboursement ?? null,
  conditionModification: l.conditionModification ?? null,
  franchiseBagageType: l.franchiseBagageType ?? null,
  franchiseBagageValeur: l.franchiseBagageValeur ? String(l.franchiseBagageValeur) : '',
  billetPerduNoShow: !!l.billetPerduNoShow,
});

/** Mêmes contrôles que le serveur (FRANCHISE_BAGAGE_INCOMPLETE / INVALIDE) ; false = message déjà affiché */
export function validerConditionsTarifaires(c: ConditionsTarifaires, erreur: (m: string) => void): boolean {
  const saisie = c.franchiseBagageValeur.trim();
  if (!c.franchiseBagageType && !saisie) return true;
  if (!c.franchiseBagageType) { erreur('Bagage : choisissez pièces ou kilos'); return false; }
  const b = BAGAGES.find((x) => x.value === c.franchiseBagageType)!;
  if (!saisie) { erreur(`Bagage : saisissez le nombre de ${b.label.toLowerCase()}`); return false; }
  const n = Number(saisie);
  if (!Number.isInteger(n) || n <= 0 || n > b.max) {
    erreur(`Bagage : nombre entier de 1 à ${b.max} ${b.unite}`);
    return false;
  }
  return true;
}

/** Les 5 champs à envoyer (null = non renseigné / effacé) */
export const versPayloadConditionsTarifaires = (c: ConditionsTarifaires): Required<ConditionsTarifairesPayload> => {
  const valeur = Number(c.franchiseBagageValeur.trim());
  const avecBagage = !!c.franchiseBagageType && Number.isInteger(valeur) && valeur > 0;
  return {
    conditionRemboursement: c.conditionRemboursement,
    conditionModification: c.conditionModification,
    franchiseBagageType: avecBagage ? c.franchiseBagageType : null,
    franchiseBagageValeur: avecBagage ? valeur : null,
    billetPerduNoShow: c.billetPerduNoShow,
  };
};

/** « Non remboursable », « Bagage 2 PC »… dans l'ordre d'affichage ([] si rien n'est renseigné) */
export const resumeConditionsTarifaires = (l: ConditionsTarifairesPayload): string[] => {
  const b = BAGAGES.find((x) => x.value === l.franchiseBagageType);
  return [
    REMBOURSEMENTS.find((x) => x.value === l.conditionRemboursement)?.label,
    MODIFICATIONS.find((x) => x.value === l.conditionModification)?.label,
    b && l.franchiseBagageValeur ? `Bagage ${l.franchiseBagageValeur} ${b.unite}` : undefined,
    l.billetPerduNoShow ? 'Billet perdu en cas de no show' : undefined,
  ].filter((x): x is string => !!x);
};
