// Aéroports, terminaux et escale d'une ligne (2026-12-10_ITINERAIRE_AEROPORTS_ESCALE_REPONSE §3).
// L'itinéraire choisi donne les valeurs par défaut : aéroports des villes de départ / d'arrivée (pré-sélectionnés
// s'il n'y en a qu'un), terminal (s'il n'y en a qu'un), durée de vol, escale et durée d'escale. Tout reste
// modifiable : aéroport hors paramètre en saisie libre, terminal choisi dans la liste ou tapé.
import { useEffect, useId, useState } from 'react';
import type { Itineraire } from '../../../../../app/front_office/parametre_ticketing/itineraireSlice';
import { creerAeroport, listerAeroports, messageAeroport, type AeroportResume } from '../../../../../app/front_office/parametre_ticketing/aeroportApi';
import { toast } from '../../../../../components/Toast/toast';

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
  /** Changement d'avion à l'escale (2026-12-16_ESCALE_CHANGEMENT_AVION) */
  changementAvion: boolean;
  avionCorrespondance: string;
  numeroVolCorrespondance: string;
}

export const aeroportsVides = (): ChampsAeroportsLigne => ({
  aeroportDepartId: '', aeroportDepart: '', terminalDepart: '',
  aeroportArriveeId: '', aeroportArrivee: '', terminalArrivee: '',
  aeroportEscaleId: '', aeroportEscale: '',
  changementAvion: false, avionCorrespondance: '', numeroVolCorrespondance: '',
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
    changementAvion: !!it?.aeroportEscale && !!it?.changementAvion,
    avionCorrespondance: '',
    numeroVolCorrespondance: '',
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
  ...versPayloadChangementAvion(a),
});

/** Escale renseignée (aéroport du paramètre ou texte libre) */
export const aUneEscale = (a: Partial<Pick<ChampsAeroportsLigne, 'aeroportEscaleId' | 'aeroportEscale'>>) =>
  !!(a.aeroportEscaleId || a.aeroportEscale?.trim());

/** Changement d'avion : envoyé seulement avec une escale (sinon le serveur le met à false) */
export const versPayloadChangementAvion = (a: Partial<ChampsAeroportsLigne>) => {
  if (!aUneEscale(a)) return {};
  const chgt = !!a.changementAvion;
  return {
    changementAvion: chgt,
    avionCorrespondance: chgt ? a.avionCorrespondance?.trim() || null : null,
    numeroVolCorrespondance: chgt ? a.numeroVolCorrespondance?.trim() || null : null,
  };
};

/**
 * Sous l'escale : « Changement d'avion », puis l'appareil et le n° de vol du 2e tronçon (escale → arrivée),
 * facultatifs. Rien sans escale. `sansCase` : retour (il suit le changement d'avion de son aller), seulement les champs.
 */
export function ChampChangementAvion({ escale, changementAvion, avionCorrespondance, numeroVolCorrespondance, onChange, inputCls, disabled, sansCase }: {
  escale: boolean;
  changementAvion: boolean;
  avionCorrespondance: string;
  numeroVolCorrespondance: string;
  onChange: (v: { changementAvion?: boolean; avionCorrespondance?: string; numeroVolCorrespondance?: string }) => void;
  inputCls: string;
  disabled?: boolean;
  sansCase?: boolean;
}) {
  if (!escale) return null;
  return (
    <div className="mt-1.5 flex flex-col gap-1">
      {!sansCase && (
        <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-medium text-slate-700">
          <input type="checkbox" checked={changementAvion} disabled={disabled}
            onChange={(e) => onChange({ changementAvion: e.target.checked, ...(e.target.checked ? {} : { avionCorrespondance: '', numeroVolCorrespondance: '' }) })}
            className="h-3.5 w-3.5 rounded border-slate-300 text-indigo-600" />
          Changement d'avion
        </label>
      )}
      {changementAvion && (
        <div className="grid grid-cols-2 gap-1">
          <input type="text" value={avionCorrespondance} maxLength={60} disabled={disabled} placeholder="2e avion"
            title="Appareil après l'escale (facultatif)" aria-label="Avion du 2e tronçon"
            onChange={(e) => onChange({ avionCorrespondance: e.target.value })} className={inputCls} />
          <input type="text" value={numeroVolCorrespondance} maxLength={20} disabled={disabled} placeholder="2e n° vol"
            title="N° de vol après l'escale, s'il change (facultatif)" aria-label="N° de vol du 2e tronçon"
            onChange={(e) => onChange({ numeroVolCorrespondance: e.target.value })} className={inputCls} />
        </div>
      )}
    </div>
  );
}

const AUTRE = '__autre__';

/**
 * Aéroport (liste des aéroports de la ville, ou saisie libre) + terminal (terminaux de l'aéroport proposés,
 * saisie libre permise). Sans aéroport paramétré pour la ville : saisie libre directe, comme avant.
 * Avec `villeId` : « + Nouvel aéroport » sous le champ crée l'aéroport dans Paramètres › Aéroports pour cette ville
 * (code IATA de 3 lettres + nom complet), sans quitter la saisie ; il est alors choisi et proposé ensuite.
 * `desactive` : grisé (itinéraire pas choisi).
 */
export function ChampAeroportTerminal({ options, id, texte, terminal, onChange, inputCls, placeholder, villeId, villeNom, desactive }: {
  options: AeroportResume[];
  id: string;
  texte: string;
  terminal: string;
  onChange: (v: { id: string; texte: string; terminal: string }) => void;
  inputCls: string;
  placeholder?: string;
  villeId?: string | null;
  villeNom?: string | null;
  desactive?: boolean;
}) {
  const listeId = useId();
  // Aéroports créés depuis ce champ (l'itinéraire chargé ne les contient pas encore)
  const [ajoutes, setAjoutes] = useState<AeroportResume[]>([]);
  const toutes = [...options, ...ajoutes.filter((a) => !options.some((o) => o.id === a.id))];
  const choisi = toutes.find((a) => a.id === id) ?? null;
  const [libre, setLibre] = useState(!id && !!texte);
  const enSaisieLibre = toutes.length === 0 || libre;
  const terminaux = choisi?.terminaux ?? [];
  const cls = `${inputCls} disabled:cursor-not-allowed disabled:border-slate-200 disabled:bg-slate-100 disabled:text-slate-400`;

  // Création d'un aéroport (code IATA 3 lettres + nom complet) pour la ville du trajet
  const [creation, setCreation] = useState<{ code: string; nom: string } | null>(null);
  const [enCours, setEnCours] = useState(false);
  const peutCreer = !!villeId && !desactive;
  const ouvrirCreation = () => {
    // Ce qui est déjà tapé va dans le bon champ : 3 lettres = code, sinon = nom
    const t = texte.trim();
    setCreation(/^[A-Za-z]{3}$/.test(t) ? { code: t.toUpperCase(), nom: '' } : { code: '', nom: t });
  };
  const enregistrer = async () => {
    if (!villeId || !creation) return;
    const code = creation.code.trim().toUpperCase();
    if (!/^[A-Z]{3}$/.test(code)) { toast.error('Code IATA : 3 lettres (ex. TNR)'); return; }
    if (!creation.nom.trim()) { toast.error("Saisissez le nom de l'aéroport (ex. Aéroport d'Ivato)"); return; }
    if (toutes.some((a) => a.code.toUpperCase() === code)) { toast.error(`${code} est déjà dans la liste`); return; }
    setEnCours(true);
    try {
      const a = await creerAeroport({ code, nom: creation.nom.trim(), villeId, terminaux: terminal.trim() ? [terminal.trim()] : [] });
      cacheAeroports = null; // la liste des escales le proposera aussi
      setAjoutes((l) => [...l, a]);
      setLibre(false);
      setCreation(null);
      onChange({ id: a.id, texte: a.code, terminal });
      toast.success(`Aéroport ${a.code} enregistré${villeNom ? ` pour ${villeNom}` : ''}`);
    } catch (err) {
      toast.error(messageAeroport(err, "L'aéroport n'a pas pu être enregistré"), 'Aéroport');
    } finally {
      setEnCours(false);
    }
  };
  const miniCls = 'h-7 w-full rounded-md border border-slate-300 px-2 text-xs focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 disabled:bg-slate-50';

  return (
    <div className="flex min-w-[150px] flex-col gap-1">
      {enSaisieLibre ? (
        <div className="flex items-center gap-1">
          <input type="text" value={texte} disabled={desactive} className={cls}
            placeholder={desactive ? "Choisir l'itinéraire d'abord" : placeholder ?? 'ex: CDG'}
            onChange={(e) => onChange({ id: '', texte: e.target.value, terminal })} />
          {toutes.length > 0 && (
            <button type="button" onClick={() => { setLibre(false); onChange({ id: '', texte: '', terminal: '' }); }}
              className="shrink-0 text-2xs text-blue-600 hover:underline" title="Revenir à la liste des aéroports de la ville">Liste</button>
          )}
        </div>
      ) : (
        <select value={id} className={cls} disabled={desactive}
          onChange={(e) => {
            if (e.target.value === AUTRE) { setLibre(true); onChange({ id: '', texte: '', terminal: '' }); return; }
            const a = toutes.find((x) => x.id === e.target.value);
            onChange({ id: a?.id ?? '', texte: a?.code ?? '', terminal: a ? seul(a.terminaux) ?? '' : '' });
          }}>
          <option value="">— Aéroport —</option>
          {toutes.map((a) => <option key={a.id} value={a.id}>{a.code} · {a.nom}</option>)}
          <option value={AUTRE}>Autre (saisie libre)…</option>
        </select>
      )}
      <input type="text" value={terminal} maxLength={10} list={terminaux.length ? listeId : undefined} disabled={desactive}
        placeholder={terminaux.length ? `Terminal (${terminaux.join(', ')})` : 'Terminal (facultatif)'}
        onChange={(e) => onChange({ id, texte, terminal: e.target.value })} className={cls} />
      {terminaux.length > 0 && (
        <datalist id={listeId}>{terminaux.map((t) => <option key={t} value={t} />)}</datalist>
      )}
      {peutCreer && !creation && (
        <button type="button" onClick={ouvrirCreation}
          className="self-start text-2xs font-semibold text-indigo-600 hover:text-indigo-800 hover:underline"
          title={`Ajouter un aéroport aux paramètres${villeNom ? ` pour ${villeNom}` : ' pour cette ville'}`}>
          + Nouvel aéroport
        </button>
      )}
      {peutCreer && creation && (
        <div data-echap-local className="flex flex-col gap-1 rounded-md border border-indigo-200 bg-indigo-50/50 p-1.5"
          onKeyDown={(e) => {
            if (e.key === 'Enter') { e.preventDefault(); void enregistrer(); }
            if (e.key === 'Escape') { e.stopPropagation(); setCreation(null); }
          }}>
          <input type="text" value={creation.code} maxLength={3} placeholder="Code IATA (ex. TNR)" aria-label="Code IATA" disabled={enCours}
            autoFocus={!creation.code}
            onChange={(e) => setCreation((c) => c && { ...c, code: e.target.value.replace(/[^a-zA-Z]/g, '').toUpperCase() })}
            className={`${miniCls} uppercase placeholder:normal-case`} />
          <input type="text" value={creation.nom} maxLength={100} placeholder="Nom (ex. Aéroport d'Ivato)" aria-label="Nom de l'aéroport" disabled={enCours}
            autoFocus={!!creation.code}
            onChange={(e) => setCreation((c) => c && { ...c, nom: e.target.value })}
            className={miniCls} />
          <div className="flex items-center gap-2">
            <button type="button" onClick={() => void enregistrer()} disabled={enCours}
              className="rounded-md bg-indigo-600 px-2 py-1 text-2xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50">
              {enCours ? '…' : 'Enregistrer'}
            </button>
            <button type="button" onClick={() => setCreation(null)} disabled={enCours} className="text-2xs text-slate-500 hover:underline">Annuler</button>
          </div>
        </div>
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
