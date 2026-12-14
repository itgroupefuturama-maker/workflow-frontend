// Commission proposée par la grille (2026-12-10_GRILLE_COMMISSION_PROPOSEE_REPONSE) : type de vol + passager + classe
// + tranche du tarif billet compagnie d'un passager (en Ariary) + délai de paiement (crédit) donnent le taux.
// Aperçu pendant la saisie (GET /commission-regles/taux) ; la commission appliquée est initialisée avec la proposée
// tant que l'agent ne l'a pas changée. Le serveur refait le calcul à l'enregistrement.
import { useEffect, useRef, useState } from 'react';
import axios from '../../../../../service/Axios';
import type { ConditionsLigne } from './conditionsLigne';

export interface ApercuProposee {
  taux: number | null;
  /** Pourquoi il n'y a pas de taux (prix manquant, aucune règle, règles multiples) */
  motif: string | null;
  chargement: boolean;
}

export interface CriteresGrille {
  typeVol?: string | null;
  typePassager?: string | null;
  classe?: string | null;
  credit?: string | null;
  puBilletCompagnieDevise?: number | string | null;
  tauxEchange?: number | string | null;
}

export const MOTIF_PRIX = 'Saisissez le prix pour calculer la commission';

/** Taux proposé par la grille pour ces critères ; recalculé (avec un court délai) à chaque changement */
export function useCommissionProposee(c: CriteresGrille, actif = true): ApercuProposee {
  const prix = Number(c.puBilletCompagnieDevise) || 0;
  const taux = Number(c.tauxEchange) || 0;
  const complet = !!(c.typeVol && c.typePassager && c.classe && c.credit);
  const cle = actif && complet && prix > 0 && taux > 0
    ? [c.typeVol, c.typePassager, c.classe, c.credit, prix, taux].join('|') : null;
  const [res, setRes] = useState<{ cle: string; taux: number | null; motif: string | null } | null>(null);

  useEffect(() => {
    if (!cle) return;
    let annule = false;
    const t = setTimeout(() => {
      axios.get('/commission-regles/taux', {
        params: { typeVol: c.typeVol, typePassager: c.typePassager, classe: c.classe, credit: c.credit, puBilletCompagnieDevise: prix, tauxEchange: taux },
      })
        .then((r) => {
          if (annule) return;
          const d = (r.data?.data ?? r.data) as { taux?: number };
          setRes({ cle, taux: d?.taux ?? null, motif: d?.taux == null ? 'Taux introuvable' : null });
        })
        .catch((err) => {
          if (annule) return;
          const corps = (err as { response?: { data?: { code?: string; message?: string } } }).response?.data;
          setRes({ cle, taux: null, motif: corps?.code === 'PRIX_MANQUANT' ? MOTIF_PRIX : corps?.message || 'Commission proposée indisponible' });
        });
    }, 350);
    return () => { annule = true; clearTimeout(t); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cle]);

  if (!actif) return { taux: null, motif: null, chargement: false };
  if (!cle) return { taux: null, motif: complet ? MOTIF_PRIX : null, chargement: false };
  if (res?.cle !== cle) return { taux: res?.taux ?? null, motif: null, chargement: true };
  return { taux: res.taux, motif: res.motif, chargement: false };
}

/**
 * Commission appliquée initialisée avec la proposée : suit la proposée tant que l'agent ne l'a pas changée
 * (champ vide ou égal à la dernière valeur proposée).
 */
export function useAppliqueeSuitProposee(
  apercu: ApercuProposee,
  conditions: ConditionsLigne | null | undefined,
  setConditions: (maj: (c: ConditionsLigne) => ConditionsLigne) => void,
) {
  const derniere = useRef('');
  const actuelle = conditions?.commissionAppliquer ?? '';
  useEffect(() => {
    if (apercu.chargement || !conditions) return;
    const proposee = apercu.taux == null ? '' : String(apercu.taux);
    const suit = actuelle.trim() === '' || actuelle === derniere.current;
    derniere.current = proposee;
    if (suit && actuelle !== proposee) setConditions((c) => ({ ...c, commissionAppliquer: proposee, commissionPropose: proposee }));
    else if (conditions.commissionPropose !== proposee) setConditions((c) => ({ ...c, commissionPropose: proposee }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [apercu.taux, apercu.chargement]);
}
