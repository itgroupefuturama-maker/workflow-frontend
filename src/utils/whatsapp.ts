// Liens WhatsApp (wa.me) : le numéro doit être au format international, chiffres seuls, sans « + » ni espaces.
// Les numéros sont saisis librement (dossier, bénéficiaire) : « 034 12 345 67 », « +261 34… », « 00261… ».

/** Numéro saisi → numéro wa.me (ex. 261341234567), ou null s'il n'est pas utilisable */
export function numeroWhatsapp(saisie?: string | null): string | null {
  if (!saisie) return null;
  let n = saisie.trim().replace(/[^\d+]/g, '');
  if (n.startsWith('+')) n = n.slice(1);
  else if (n.startsWith('00')) n = n.slice(2);
  // Madagascar : 03X XX XXX XX (mobile) ou 020 XX XXX XX (fixe) → 261…
  else if (/^0[23]\d{8}$/.test(n)) n = `261${n.slice(1)}`;
  // Saisi sans le 0 : 34 12 345 67
  else if (/^3\d{8}$/.test(n)) n = `261${n}`;
  n = n.replace(/\D/g, '');
  return n.length >= 8 && n.length <= 15 ? n : null;
}

/** Lien wa.me vers la conversation, avec un texte pré-rempli facultatif */
export function lienWhatsapp(numero: string, texte?: string): string {
  return `https://wa.me/${numero}${texte ? `?text=${encodeURIComponent(texte)}` : ''}`;
}

/** Lien wa.me depuis un numéro saisi librement, ou null si le numéro est inutilisable */
export function lienWhatsappSaisi(saisie?: string | null, texte?: string): string | null {
  const n = numeroWhatsapp(saisie);
  return n ? lienWhatsapp(n, texte) : null;
}
