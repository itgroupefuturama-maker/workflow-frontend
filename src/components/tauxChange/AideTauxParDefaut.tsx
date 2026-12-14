// Sous un champ « taux de change » : rappelle le taux paramétré de la devise et permet de le reprendre
// quand l'agent a saisi une autre valeur (2026-12-14_TAUX_CHANGE_PAR_DEFAUT).
import { useTauxParDefaut } from '../../app/front_office/tauxChange/useTauxParDefaut';

type Props = {
  devise?: string | null;
  /** Taux saisi dans le champ */
  taux: number | string | null | undefined;
  onReprendre: (taux: number) => void;
  disabled?: boolean;
  className?: string;
};

export default function AideTauxParDefaut({ devise, taux, onReprendre, disabled, className = '' }: Props) {
  const { info } = useTauxParDefaut();
  const i = info(devise);
  if (!i) return null;
  const different = Number(taux) !== i.taux;
  return (
    <p className={`mt-1 text-2xs text-slate-500 ${className}`}>
      Taux du jour : {i.taux.toLocaleString('fr-FR')} Ar{i.le ? ` (${new Date(i.le).toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit' })})` : ''}
      {different && !disabled && (
        <button type="button" onClick={() => onReprendre(i.taux)} className="ml-1.5 font-medium text-indigo-600 hover:underline">
          Reprendre
        </button>
      )}
    </p>
  );
}
