// Teintes du kit back office (mêmes valeurs que la page d'accueil de l'administration).
export type AccentAdmin = 'marine' | 'ciel' | 'emeraude' | 'ambre' | 'orange';

export const ACCENTS_ADMIN: Record<AccentAdmin, { trait: string; icone: string }> = {
  marine:   { trait: 'from-marine to-ciel',              icone: 'bg-blue-50 text-marine ring-blue-100' },
  ciel:     { trait: 'from-ciel to-cyan-300',            icone: 'bg-ciel-clair text-cyan-700 ring-cyan-100' },
  emeraude: { trait: 'from-emerald-500 to-emerald-300',  icone: 'bg-emerald-50 text-emerald-700 ring-emerald-100' },
  ambre:    { trait: 'from-amber-500 to-amber-300',      icone: 'bg-amber-50 text-amber-700 ring-amber-100' },
  orange:   { trait: 'from-orange-500 to-amber-300',     icone: 'bg-orange-50 text-orange-700 ring-orange-100' },
};
