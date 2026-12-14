// Aéroports, terminaux et escale d'une ligne (2026-12-10_ITINERAIRE_AEROPORTS_ESCALE_REPONSE §3).
// L'itinéraire choisi donne les valeurs par défaut : aéroports des villes de départ / d'arrivée (pré-sélectionnés
// s'il n'y en a qu'un), terminal (s'il n'y en a qu'un), durée de vol, escale et durée d'escale. Tout reste
// modifiable : aéroport hors paramètre en saisie libre, terminal choisi dans la liste ou tapé.
import { useEffect, useId, useState } from 'react';
import type { Itineraire } from '../../../../../app/front_office/parametre_ticketing/itineraireSlice';
import { listerAeroports, type AeroportResume } from '../../../../../app/front_office/parametre_ticketing/aeroportApi';

/** Champs « aéroports » d'une ligne en cours de saisie (texte = code quand un aéroport du paramètre est choisi) */
export interface ChampsAeroportsLigne {
  aeroportDepartId: string;
  aeroportDepart: string;
  terminalDepart: string;
  aeroportArriveeId: string;
  aeroportArrivee: string;
  terminalArrivee: string;
  aeroportEscaleId: string;
  aeroportEscale: string;
}

export const aeroportsVides = (): ChampsAeroportsLigne => ({
  aeroportDepartId: '', aeroportDepart: '', terminalDepart: '',
  aeroportArriveeId: '', aeroportArrivee: '', terminalArrivee: '',
  aeroportEscaleId: '', aeroportEscale: '',
});

const seul = <T,>(l?: T[] | null): T | null => (l && l.length === 1 ? l[0] : null);

/**
 * Valeurs par défaut tirées de l'itinéraire choisi. Les durées ne sont renvoyées que si l'itinéraire en a
 * (sinon on garde ce que l'agent ou une suggestion a déjà rempli).
 */
export function defautsItineraire(it: Itineraire | null | undefined): ChampsAeroportsLigne & { dureeVol?: string; dureeEscale?: string } {
  const dep = seul(it?.aeroportsDepart);
  const arr = seul(it?.aeroportsArrivee);
  return {
    aeroportDepartId: dep?.id ?? '',
    aeroportDepart: dep?.code ?? '',
    terminalDepart: seul(dep?.terminaux) ?? '',
    aeroportArriveeId: arr?.id ?? '',
    aeroportArrivee: arr?.code ?? '',
    terminalArrivee: seul(arr?.terminaux) ?? '',
    aeroportEscaleId: it?.aeroportEscale?.id ?? '',
    aeroportEscale: it?.aeroportEscale?.code ?? '',
    ...(it?.dureeVol ? { dureeVol: it.dureeVol } : {}),
    ...(it?.aeroportEscale && it.dureeEscale ? { dureeEscale: it.dureeEscale } : {}),
  };
}

/** Champs envoyés au serveur : un id présent prime sur le texte (le serveur y met le code) */
export const versPayloadAeroports = (a: Partial<ChampsAeroportsLigne>) => ({
  aeroportDepartId: a.aeroportDepartId || null,
  aeroportDepart: a.aeroportDepart?.trim() || null,
  terminalDepart: a.terminalDepart?.trim() || null,
  aeroportArriveeId: a.aeroportArriveeId || null,
  aeroportArrivee: a.aeroportArrivee?.trim() || null,
  terminalArrivee: a.terminalArrivee?.trim() || null,
  aeroportEscaleId: a.aeroportEscaleId || null,
  aeroportEscale: a.aeroportEscale?.trim() || null,
});

const AUTRE = '__autre__';

/**
 * Aéroport (liste des aéroports de la ville, ou saisie libre) + terminal (terminaux de l'aéroport proposés,
 * saisie libre permise). Sans aéroport paramétré pour la ville : saisie libre directe, comme avant.
 */
export function ChampAeroportTerminal({ options, id, texte, terminal, onChange, inputCls, placeholder }: {
  options: AeroportResume[];
  id: string;
  texte: string;
  terminal: string;
  onChange: (v: { id: string; texte: string; terminal: string }) => void;
  inputCls: string;
  placeholder?: string;
}) {
  const listeId = useId();
  const choisi = options.find((a) => a.id === id) ?? null;
  const [libre, setLibre] = useState(!id && !!texte);
  const enSaisieLibre = options.length === 0 || libre;
  const terminaux = choisi?.terminaux ?? [];

  return (
    <div className="flex min-w-[150px] flex-col gap-1">
      {enSaisieLibre ? (
        <div className="flex items-center gap-1">
          <input type="text" value={texte} placeholder={placeholder ?? 'ex: CDG'} className={inputCls}
            onChange={(e) => onChange({ id: '', texte: e.target.value, terminal })} />
          {options.length > 0 && (
            <button type="button" onClick={() => { setLibre(false); onChange({ id: '', texte: '', terminal: '' }); }}
              className="shrink-0 text-2xs text-blue-600 hover:underline" title="Revenir à la liste des aéroports de la ville">Liste</button>
          )}
        </div>
      ) : (
        <select value={id} className={inputCls}
          onChange={(e) => {
            if (e.target.value === AUTRE) { setLibre(true); onChange({ id: '', texte: '', terminal: '' }); return; }
            const a = options.find((x) => x.id === e.target.value);
            onChange({ id: a?.id ?? '', texte: a?.code ?? '', terminal: a ? seul(a.terminaux) ?? '' : '' });
          }}>
          <option value="">— Aéroport —</option>
          {options.map((a) => <option key={a.id} value={a.id}>{a.code} · {a.nom}</option>)}
          <option value={AUTRE}>Autre (saisie libre)…</option>
        </select>
      )}
      <input type="text" value={terminal} maxLength={10} list={terminaux.length ? listeId : undefined}
        placeholder={terminaux.length ? `Terminal (${terminaux.join(', ')})` : 'Terminal (facultatif)'}
        onChange={(e) => onChange({ id, texte, terminal: e.target.value })} className={inputCls} />
      {terminaux.length > 0 && (
        <datalist id={listeId}>{terminaux.map((t) => <option key={t} value={t} />)}</datalist>
      )}
    </div>
  );
}

/** Aéroports actifs, chargés une fois pour la liste des escales */
let cacheAeroports: Promise<AeroportResume[]> | null = null;
export function useAeroportsActifs(): AeroportResume[] {
  const [liste, setListe] = useState<AeroportResume[]>([]);
  useEffect(() => {
    let actif = true;
    cacheAeroports ??= listerAeroports({ statut: 'ACTIF' }).catch(() => { cacheAeroports = null; return []; });
    cacheAeroports.then((l) => { if (actif) setListe(l); });
    return () => { actif = false; };
  }, []);
  return liste;
}

/** Aéroports actifs d'une ville (ex. ville de départ du retour) ; sans ville : aucun (saisie libre) */
export function useAeroportsDeVille(villeId: string | null | undefined): AeroportResume[] {
  const tous = useAeroportsActifs() as (AeroportResume & { villeId?: string })[];
  return villeId ? tous.filter((a) => a.villeId === villeId) : [];
}

/** Aéroport d'escale : n'importe quel aéroport actif ; « Direct » = pas d'escale */
export function ChampEscale({ id, texte, onChange, inputCls }: {
  id: string;
  texte: string;
  onChange: (v: { id: string; texte: string }) => void;
  inputCls: string;
}) {
  const aeroports = useAeroportsActifs();
  return (
    <select value={id || (texte ? AUTRE : '')} className={inputCls}
      onChange={(e) => {
        const a = aeroports.find((x) => x.id === e.target.value);
        onChange({ id: a?.id ?? '', texte: a?.code ?? '' });
      }}>
      <option value="">Direct (pas d'escale)</option>
      {!id && texte && <option value={AUTRE}>{texte}</option>}
      {aeroports.map((a) => <option key={a.id} value={a.id}>Escale {a.code} · {a.nom}</option>)}
    </select>
  );
}
