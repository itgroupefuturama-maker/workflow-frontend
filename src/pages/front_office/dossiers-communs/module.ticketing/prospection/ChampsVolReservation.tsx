// Vol d'une ligne réservée, modifiable tant que la vente n'est pas chez Odoo
// (2026-12-18_MODIFIER_LIGNE_RESERVEE_AVANT_ODOO_REPONSE) : mêmes champs qu'en prospection, pour l'aller ou le retour.
// Seuls les champs changés sont envoyés (absent = inchangé côté serveur).
import { ChampAeroportTerminal, ChampChangementAvion, ChampEscale, aUneEscale, useAeroportsDeVille } from './AeroportsLigne';
import { versSaisieLocale } from './retour';
import { OPTIONS_CLASSE_VOL } from '../../../../../app/front_office/classeVol';

const OPTIONS_PASSAGER = [
  { value: 'ADULTE', label: 'Adulte' }, { value: 'JEUNE', label: 'Jeune' }, { value: 'ENFANT', label: 'Enfant' }, { value: 'BEBE', label: 'Bébé' },
];

export interface SaisieVolResa {
  dateHeureDepart: string;
  dateHeureArrive: string;
  numeroVol: string;
  avion: string;
  dureeVol: string;
  dureeEscale: string;
  classe: string;
  typePassager: string;
  aeroportDepartId: string;
  aeroportDepart: string;
  terminalDepart: string;
  aeroportArriveeId: string;
  aeroportArrivee: string;
  terminalArrivee: string;
  aeroportEscaleId: string;
  aeroportEscale: string;
  changementAvion: string; // 'true' | 'false'
  avionCorrespondance: string;
  numeroVolCorrespondance: string;
}

/** Ligne de prospection (forme lâche : celle portée par la ligne de billet) */
type LigneVol = Record<string, unknown> & {
  departId?: string | null; destinationId?: string | null;
  departVoyage?: { ville?: string } | null; destinationVoyage?: { ville?: string } | null;
};

const s = (v: unknown) => (v === null || v === undefined ? '' : String(v));

export const saisieVolDeLigne = (pl: LigneVol | null | undefined): SaisieVolResa => ({
  dateHeureDepart: versSaisieLocale(pl?.dateHeureDepart as string), dateHeureArrive: versSaisieLocale(pl?.dateHeureArrive as string),
  numeroVol: s(pl?.numeroVol), avion: s(pl?.avion), dureeVol: s(pl?.dureeVol), dureeEscale: s(pl?.dureeEscale),
  classe: s(pl?.classe), typePassager: s(pl?.typePassager),
  aeroportDepartId: s(pl?.aeroportDepartId), aeroportDepart: s(pl?.aeroportDepart), terminalDepart: s(pl?.terminalDepart),
  aeroportArriveeId: s(pl?.aeroportArriveeId), aeroportArrivee: s(pl?.aeroportArrivee), terminalArrivee: s(pl?.terminalArrivee),
  aeroportEscaleId: s(pl?.aeroportEscaleId), aeroportEscale: s(pl?.aeroportEscale),
  changementAvion: pl?.changementAvion ? 'true' : 'false',
  avionCorrespondance: s(pl?.avionCorrespondance), numeroVolCorrespondance: s(pl?.numeroVolCorrespondance),
});

/** Champs changés, au format de l'API (dates ISO ; aéroport : id et texte ensemble). Retour : sans changementAvion. */
export function changementsVol(v: SaisieVolResa, init: SaisieVolResa, retour = false): Record<string, string> {
  const r: Record<string, string> = {};
  (Object.keys(v) as (keyof SaisieVolResa)[]).forEach((k) => {
    if (v[k] === init[k]) return;
    if (retour && k === 'changementAvion') return;
    if (k === 'dateHeureDepart' || k === 'dateHeureArrive') { r[k] = v[k] ? new Date(v[k]).toISOString() : ''; return; }
    r[k] = v[k].trim();
  });
  // Aéroport changé : id et texte envoyés ensemble (id vide = saisie libre)
  if ('aeroportDepart' in r || 'aeroportDepartId' in r) { r.aeroportDepart = v.aeroportDepart.trim(); r.aeroportDepartId = v.aeroportDepartId; }
  if ('aeroportArrivee' in r || 'aeroportArriveeId' in r) { r.aeroportArrivee = v.aeroportArrivee.trim(); r.aeroportArriveeId = v.aeroportArriveeId; }
  if ('aeroportEscale' in r || 'aeroportEscaleId' in r) { r.aeroportEscale = v.aeroportEscale.trim(); r.aeroportEscaleId = v.aeroportEscaleId; }
  return r;
}

/** Contrôles avant envoi ; message d'erreur ou null */
export function erreurVol(v: SaisieVolResa, libelle: string): string | null {
  if (!v.numeroVol.trim() || !v.avion.trim()) return `${libelle} : n° de vol et appareil obligatoires`;
  if (!v.dateHeureDepart || !v.dateHeureArrive) return `${libelle} : dates de départ et d'arrivée obligatoires`;
  if (new Date(v.dateHeureArrive) <= new Date(v.dateHeureDepart)) return `${libelle} : l'arrivée doit être après le départ`;
  return null;
}

const focusCls = 'focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20';
const inputCls = `h-9 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400 disabled:bg-slate-50 ${focusCls}`;
const labelCls = 'mb-1 block text-2xs font-medium uppercase tracking-wide text-slate-500';

export default function ChampsVolReservation({ ligne, value, initiale, onChange, retour = false, changementAvionAller = false, finAller, disabled }: {
  ligne: LigneVol;
  value: SaisieVolResa;
  initiale: SaisieVolResa;
  onChange: (v: SaisieVolResa) => void;
  /** Retour : le changement d'avion est celui de l'aller (seul le 2e tronçon est propre au retour) */
  retour?: boolean;
  changementAvionAller?: boolean;
  /** Arrivée de l'aller (datetime-local) : le retour ne part pas avant */
  finAller?: string;
  disabled?: boolean;
}) {
  const aeroportsDepart = useAeroportsDeVille(ligne.departId);
  const aeroportsArrivee = useAeroportsDeVille(ligne.destinationId);
  const set = (p: Partial<SaisieVolResa>) => onChange({ ...value, ...p });
  const change = (k: keyof SaisieVolResa) => value[k] !== initiale[k];
  const cls = (k: keyof SaisieVolResa) => `${inputCls}${change(k) ? ' border-indigo-400 bg-indigo-50/30' : ''}`;
  const departTropTot = retour && !!finAller && !!value.dateHeureDepart && value.dateHeureDepart < finAller;
  const texte = (label: string, k: keyof SaisieVolResa, props: { type?: string; placeholder?: string; min?: string } = {}) => (
    <div>
      <label className={labelCls}>{label}</label>
      <input type={props.type ?? 'text'} value={value[k]} min={props.min} placeholder={props.placeholder} disabled={disabled}
        onChange={(e) => set({ [k]: e.target.value } as Partial<SaisieVolResa>)} className={cls(k)} />
    </div>
  );
  const escale = aUneEscale(value);
  const changementAvion = retour ? changementAvionAller : value.changementAvion === 'true';

  return (
    <div className="@container">
      <p className="mb-2 text-xs text-slate-500">
        {ligne.departVoyage?.ville ?? '—'} → {ligne.destinationVoyage?.ville ?? '—'}
        <span className="text-slate-400"> · villes inchangées ; les champs modifiés sont surlignés</span>
      </p>
      <div className="grid grid-cols-1 gap-x-4 gap-y-3 @sm:grid-cols-2 @2xl:grid-cols-4">
        {texte('N° de vol', 'numeroVol', { placeholder: 'MD050' })}
        {texte('Appareil', 'avion', { placeholder: 'A320' })}
        <div>
          {texte('Départ', 'dateHeureDepart', { type: 'datetime-local', min: retour ? finAller : undefined })}
          {departTropTot && <p className="mt-1 text-2xs text-red-600">Avant l'arrivée de l'aller</p>}
        </div>
        {texte('Arrivée', 'dateHeureArrive', { type: 'datetime-local' })}
        <div>
          <label className={labelCls}>Classe</label>
          <select value={value.classe} disabled={disabled} onChange={(e) => set({ classe: e.target.value })} className={cls('classe')}>
            {OPTIONS_CLASSE_VOL.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
          </select>
        </div>
        <div>
          <label className={labelCls}>Type de passager</label>
          <select value={value.typePassager} disabled={disabled} onChange={(e) => set({ typePassager: e.target.value })} className={cls('typePassager')}>
            {value.typePassager && !OPTIONS_PASSAGER.some((o) => o.value === value.typePassager) && <option value={value.typePassager}>{value.typePassager}</option>}
            {OPTIONS_PASSAGER.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
          </select>
        </div>
        {texte('Durée vol', 'dureeVol', { placeholder: '5h40' })}
        {texte('Durée escale', 'dureeEscale', { placeholder: '0h00' })}
        <div>
          <label className={labelCls}>Aéroport départ · terminal</label>
          <ChampAeroportTerminal options={aeroportsDepart} inputCls={inputCls} placeholder="TNR"
            villeId={ligne.departId ?? null} villeNom={ligne.departVoyage?.ville}
            id={value.aeroportDepartId} texte={value.aeroportDepart} terminal={value.terminalDepart}
            onChange={(a) => set({ aeroportDepartId: a.id, aeroportDepart: a.texte, terminalDepart: a.terminal })} />
        </div>
        <div>
          <label className={labelCls}>Aéroport arrivée · terminal</label>
          <ChampAeroportTerminal options={aeroportsArrivee} inputCls={inputCls} placeholder="CDG"
            villeId={ligne.destinationId ?? null} villeNom={ligne.destinationVoyage?.ville}
            id={value.aeroportArriveeId} texte={value.aeroportArrivee} terminal={value.terminalArrivee}
            onChange={(a) => set({ aeroportArriveeId: a.id, aeroportArrivee: a.texte, terminalArrivee: a.terminal })} />
        </div>
        <div className="@sm:col-span-2">
          <label className={labelCls}>Escale</label>
          <ChampEscale id={value.aeroportEscaleId} texte={value.aeroportEscale} inputCls={inputCls}
            onChange={(a) => set({ aeroportEscaleId: a.id, aeroportEscale: a.texte, ...(a.id || a.texte ? {} : { dureeEscale: '' }) })} />
          <ChampChangementAvion escale={escale} changementAvion={changementAvion} disabled={disabled} sansCase={retour}
            avionCorrespondance={value.avionCorrespondance} numeroVolCorrespondance={value.numeroVolCorrespondance} inputCls={inputCls}
            onChange={(v) => set({
              ...(v.changementAvion !== undefined && !retour ? { changementAvion: v.changementAvion ? 'true' : 'false' } : {}),
              ...(v.avionCorrespondance !== undefined ? { avionCorrespondance: v.avionCorrespondance } : {}),
              ...(v.numeroVolCorrespondance !== undefined ? { numeroVolCorrespondance: v.numeroVolCorrespondance } : {}),
            })} />
          {retour && <p className="mt-1 text-2xs text-slate-400">Changement d'avion : celui de l'aller</p>}
        </div>
      </div>
    </div>
  );
}
