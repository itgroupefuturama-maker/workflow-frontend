import { useCallback, useMemo } from 'react';
import { useSelector } from 'react-redux';
import type { RootState } from '../../store';
import { codesDevises, infoTaux, tauxParametre, tauxPropose } from './tauxParDefaut';

/** Taux par défaut du paramètre « Devises et taux » (chargé au démarrage de l'application) */
export function useTauxParDefaut() {
  const devises = useSelector((s: RootState) => s.devise.items);
  return {
    /** Taux paramétré, ou null */
    parametre: useCallback((devise?: string | null) => tauxParametre(devises, devise), [devises]),
    /** Taux à proposer : paramètre, sinon l'ancienne valeur par défaut */
    propose: useCallback((devise?: string | null, secours?: number) => tauxPropose(devises, devise, secours), [devises]),
    info: useCallback((devise?: string | null) => infoTaux(devises, devise), [devises]),
    codes: useMemo(() => codesDevises(devises), [devises]),
  };
}
