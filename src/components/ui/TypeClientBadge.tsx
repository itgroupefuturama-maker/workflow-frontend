// Badge du type de client (facturé ou bénéficiaire), mêmes 6 valeurs des deux côtés.
// Couleurs alignées sur PreferencesBeneficiairePanneau.tsx / BeneficiaireListPageForClientFacture.tsx.
// PLAN_FICHE_CLIENT.md étape 8 : à terme, remplacer les copies locales par ce composant.

const STYLES: Record<string, string> = {
  SIMPLE:    'bg-blue-50 text-blue-700 border-blue-200',
  BRONZE:    'bg-orange-50 text-orange-700 border-orange-200',
  SILVER:    'bg-slate-100 text-slate-600 border-slate-300',
  GOLD:      'bg-yellow-50 text-yellow-700 border-yellow-300',
  VIP:       'bg-purple-50 text-purple-700 border-purple-200',
  PLATINIUM: 'bg-slate-700 text-white border-slate-700',
};

export default function TypeClientBadge({ type, className = '' }: { type?: string | null; className?: string }) {
  const t = type || 'SIMPLE';
  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded-full border text-2xs font-bold uppercase tracking-wide ${STYLES[t] ?? STYLES.SIMPLE} ${className}`}
    >
      {t}
    </span>
  );
}
