// Contexte « dossier ouvert » du panneau Fiche client (PLAN_FICHE_CLIENT.md étape 4).
// On est « dans un dossier » quand l'URL est celle d'un module (/dossiers-communs/<module>/…)
// et qu'un dossier commun est sélectionné (state.dossierCommun.currentClientFactureId, rempli
// par la Sidebar, les notifications ou la création rapide).
import { useLocation } from 'react-router-dom';
import { useSelector } from 'react-redux';
import type { RootState } from '../../app/store';
import { estClientTemporaire } from '../../app/front_office/clientTemporaire';

const MODULES = ['ticketing', 'attestation', 'hotel', 'visa', 'assurance'] as const;
const REGEX_MODULE = new RegExp(`^/dossiers-communs/(${MODULES.join('|')})(/|$)`);

export interface ContexteDossier {
  module: (typeof MODULES)[number];
  dossierId: string;
  numero: number;
  clientFactureId: string;
  clientLibelle: string;
}

export function useContexteDossier(): ContexteDossier | null {
  const { pathname } = useLocation();
  const dossier = useSelector((state: RootState) => state.dossierCommun.currentClientFactureId);
  const m = pathname.match(REGEX_MODULE);
  // « Client à définir » : pas de fiche client à ouvrir tant que le vrai client n'est pas choisi
  if (!m || !dossier?.clientfacture?.id || estClientTemporaire(dossier.clientfacture)) return null;
  return {
    module: m[1] as ContexteDossier['module'],
    dossierId: dossier.id,
    numero: dossier.numero,
    clientFactureId: dossier.clientfacture.id,
    clientLibelle: dossier.clientfacture.libelle,
  };
}
