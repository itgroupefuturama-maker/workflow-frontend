// Saisie du billet retour (2026-12-08_BILLET_RETOUR_PROSPECTION_REPONSE.md).
// Le retour reprend l'aller avec le trajet inversé : l'agent saisit les dates, le n° de vol, l'avion et les durées.
// Les villes restent celles de l'aller inversées ; les aéroports et terminaux (repris de l'aller inversé) peuvent
// changer, ex. retour par un autre terminal.
// Son prix est celui de l'aller (prix aller-retour) : le retour est à 0 dans tous les totaux.
import type { ReactNode } from 'react';
import { ArrowRight } from 'lucide-react';
import { controlerDatesVol, minArrivee } from './datesVol';
import { versSaisieLocale, type SaisieRetour } from './retour';
import { ChampAeroportTerminal, ChampChangementAvion, useAeroportsDeVille } from './AeroportsLigne';
import { OPTIONS_CLASSE_VOL } from '../../../../../app/front_office/classeVol';
import { useSelector } from 'react-redux';
import { selectServicesByType } from '../../../../../app/front_office/parametre_ticketing/serviceSpecifiqueSlice';
import ChampsServicesLigne, { serviceChoisi, type ValeurService } from '../../../../../components/ChampsServicesLigne';
import ChampsConditionsTarifaires from './ChampsConditionsTarifaires';
import { resumeConditionsTarifaires, versPayloadConditionsTarifaires, type ConditionsTarifaires } from './conditionsTarifaires';

const OPTIONS_PASSAGER = [
  { value: 'ADULTE', label: 'Adulte' }, { value: 'ENFANT', label: 'Enfant' }, { value: 'BEBE', label: 'Bébé' },
];

/** Trajet du retour, déjà inversé par rapport à l'aller */
export interface TrajetRetour {
  villeDepart?: string | null;
  villeArrivee?: string | null;
  /** Villes (DestinationVoyage) : aéroports proposés ; absentes = saisie libre */
  villeDepartId?: string | null;
  villeArriveeId?: string | null;
  aeroportDepart?: string | null;
  aeroportArrivee?: string | null;
}

interface Props {
  value: SaisieRetour;
  onChange: (v: SaisieRetour) => void;
  trajet: TrajetRetour;
  /** Arrivée (sinon départ) de l'aller, ISO ou datetime-local : départ du retour au plus tôt */
  finAller?: string | null;
  disabled?: boolean;
  /** L'aller a un changement d'avion à l'escale : le retour saisit son propre 2e tronçon */
  changementAvion?: boolean;
  /** Classe et type de passager de l'aller : signalés quand ceux du retour en diffèrent */
  classeAller?: string | null;
  typePassagerAller?: string | null;
  /** Services de l'aller : affiche « Services du retour » (identiques par défaut, modifiables) */
  servicesAller?: ValeurService[];
  /** Conditions tarifaires de l'aller : affiche « Conditions du retour » (identiques par défaut, modifiables) */
  conditionsAller?: ConditionsTarifaires;
}

const focusCls = 'focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20';
const inputCls = `h-9 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400 disabled:bg-slate-50 ${focusCls}`;
const labelCls = 'mb-1 block text-2xs font-medium uppercase tracking-wide text-slate-500';
const requis = <span className="text-red-500">*</span>;

export default function ChampsRetour({ value, onChange, trajet, finAller, disabled, changementAvion, classeAller, typePassagerAller, servicesAller, conditionsAller }: Props) {
  const servicesDisponibles = useSelector(selectServicesByType('TICKET'));
  const set = (champ: keyof SaisieRetour, v: string) => onChange({ ...value, [champ]: v });
  const ctrl = controlerDatesVol(value.dateHeureDepart, value.dateHeureArrive);
  // ISO du backend → heure locale ; une valeur datetime-local (« AAAA-MM-JJTHH:mm ») est déjà au bon format
  const minDepart = finAller ? (finAller.length > 16 ? versSaisieLocale(finAller) : finAller) : undefined;
  const departTropTot = !!minDepart && !!value.dateHeureDepart && value.dateHeureDepart < minDepart;
  const optionsDepart = useAeroportsDeVille(trajet.villeDepartId);
  const optionsArrivee = useAeroportsDeVille(trajet.villeArriveeId);

  return (
    <div className="@container space-y-3">
      <div className="flex flex-wrap items-center gap-2 text-sm text-slate-700">
        <span className="font-medium">{trajet.villeDepart || '—'}</span>
        <ArrowRight size={14} className="text-slate-400" aria-hidden="true" />
        <span className="font-medium">{trajet.villeArrivee || '—'}</span>
        <span className="text-xs text-slate-400">· trajet inversé de l'aller ; passagers repris de l'aller</span>
      </div>
      {/* Colonnes selon la largeur du bloc (modal étroite ou large), pas celle de l'écran */}
      <div className="grid grid-cols-1 gap-x-4 gap-y-3 @sm:grid-cols-2 @2xl:grid-cols-4">
        <div>
          <label className={labelCls}>N° vol retour {requis}</label>
          <input type="text" value={value.numeroVol} disabled={disabled} onChange={(e) => set('numeroVol', e.target.value)} placeholder="EK707" className={inputCls} />
        </div>
        <div>
          <label className={labelCls}>Avion {requis}</label>
          <input type="text" value={value.avion} disabled={disabled} onChange={(e) => set('avion', e.target.value)} placeholder="Boeing 777" className={inputCls} />
        </div>
        <div>
          <label className={labelCls}>Départ retour {requis}</label>
          <input type="datetime-local" value={value.dateHeureDepart} min={minDepart} disabled={disabled}
            onChange={(e) => set('dateHeureDepart', e.target.value)}
            className={`${inputCls} ${departTropTot ? 'border-red-400 ring-2 ring-red-500/15' : ''}`} />
          {departTropTot && <p className="mt-1 text-2xs text-red-600">Avant l'arrivée de l'aller</p>}
        </div>
        <div>
          <label className={labelCls}>Arrivée retour {requis}</label>
          <input type="datetime-local" value={value.dateHeureArrive} min={minArrivee(value.dateHeureDepart)} disabled={disabled}
            onChange={(e) => set('dateHeureArrive', e.target.value)}
            className={`${inputCls} ${ctrl.niveau === 'erreur' ? 'border-red-400 ring-2 ring-red-500/15' : ctrl.niveau === 'alerte' ? 'border-amber-400 ring-2 ring-amber-500/15' : ''}`} />
          {ctrl.niveau !== 'ok' && (
            <p className={`mt-1 text-2xs ${ctrl.niveau === 'erreur' ? 'text-red-600' : 'text-amber-700'}`}>{ctrl.message}</p>
          )}
        </div>
        <div>
          <label className={labelCls}>Classe du retour</label>
          <select value={value.classe} disabled={disabled} onChange={(e) => set('classe', e.target.value)} className={inputCls}>
            {!value.classe && <option value="">Comme l'aller</option>}
            {OPTIONS_CLASSE_VOL.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
          </select>
          {!!classeAller && !!value.classe && value.classe !== classeAller && <p className="mt-1 text-2xs text-amber-700">Différente de l'aller</p>}
        </div>
        <div>
          <label className={labelCls}>Passager du retour</label>
          <select value={value.typePassager} disabled={disabled} onChange={(e) => set('typePassager', e.target.value)} className={inputCls}>
            {!value.typePassager && <option value="">Comme l'aller</option>}
            {/* Type propre à la ligne (ex. JEUNE) gardé même s'il n'est pas dans la liste courte */}
            {value.typePassager && !OPTIONS_PASSAGER.some((o) => o.value === value.typePassager) && <option value={value.typePassager}>{value.typePassager}</option>}
            {OPTIONS_PASSAGER.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
          </select>
          {!!typePassagerAller && !!value.typePassager && value.typePassager !== typePassagerAller && <p className="mt-1 text-2xs text-amber-700">Différent de l'aller</p>}
        </div>
        <div>
          <label className={labelCls}>Aéroport départ retour</label>
          <ChampAeroportTerminal key={`dep-${trajet.villeDepartId ?? ''}`} villeId={trajet.villeDepartId ?? null} options={optionsDepart} inputCls={inputCls}
            id={value.aeroportDepartId} texte={value.aeroportDepart} terminal={value.terminalDepart}
            onChange={(a) => onChange({ ...value, aeroportDepartId: a.id, aeroportDepart: a.texte, terminalDepart: a.terminal })} />
        </div>
        <div>
          <label className={labelCls}>Aéroport arrivée retour</label>
          <ChampAeroportTerminal key={`arr-${trajet.villeArriveeId ?? ''}`} villeId={trajet.villeArriveeId ?? null} options={optionsArrivee} inputCls={inputCls}
            id={value.aeroportArriveeId} texte={value.aeroportArrivee} terminal={value.terminalArrivee}
            onChange={(a) => onChange({ ...value, aeroportArriveeId: a.id, aeroportArrivee: a.texte, terminalArrivee: a.terminal })} />
        </div>
        <div>
          <label className={labelCls}>Durée vol</label>
          <input type="text" value={value.dureeVol} disabled={disabled} onChange={(e) => set('dureeVol', e.target.value)} placeholder="5h40" className={inputCls} />
        </div>
        <div>
          <label className={labelCls}>Durée escale</label>
          <input type="text" value={value.dureeEscale} disabled={disabled} onChange={(e) => set('dureeEscale', e.target.value)} placeholder="0h00" className={inputCls} />
          <p className="mt-1 text-2xs text-slate-400">Aéroport d'escale : celui de l'aller{changementAvion ? ', avec changement d\'avion' : ''}</p>
        </div>
        {changementAvion && (
          <div className="@sm:col-span-2">
            <label className={labelCls}>2e tronçon du retour (après l'escale)</label>
            <ChampChangementAvion escale sansCase changementAvion disabled={disabled} inputCls={inputCls}
              avionCorrespondance={value.avionCorrespondance} numeroVolCorrespondance={value.numeroVolCorrespondance}
              onChange={(v) => onChange({ ...value, ...v })} />
          </div>
        )}
      </div>

      {/* Services et conditions propres au retour (2026-12-17_SERVICES_CONDITIONS_DU_RETOUR_REPONSE) */}
      {servicesAller && (
        <BlocPropreAuRetour
          titre="Services du retour"
          identique={value.services == null}
          resumeAller={servicesAller.filter((s) => serviceChoisi(s.valeur))
            .map((s) => servicesDisponibles.find((x) => x.id === s.serviceSpecifiqueId)?.libelle ?? '—').join(', ') || 'aucun service'}
          disabled={disabled}
          onIdentique={(oui) => onChange({ ...value, services: oui ? null : servicesAller.map((s) => ({ ...s })) })}
        >
          <ChampsServicesLigne services={servicesDisponibles} valeurs={value.services ?? []} disabled={disabled}
            onChange={(services) => onChange({ ...value, services })} />
        </BlocPropreAuRetour>
      )}
      {conditionsAller && (
        <BlocPropreAuRetour
          titre="Conditions du retour"
          identique={value.conditions == null}
          resumeAller={resumeConditionsTarifaires(versPayloadConditionsTarifaires(conditionsAller)).join(' · ') || 'aucune condition'}
          disabled={disabled}
          onIdentique={(oui) => onChange({ ...value, conditions: oui ? null : { ...conditionsAller } })}
        >
          <ChampsConditionsTarifaires value={value.conditions ?? conditionsAller} disabled={disabled}
            onChange={(conditions) => onChange({ ...value, conditions })} />
        </BlocPropreAuRetour>
      )}
    </div>
  );
}

/** Bloc « identique à l'aller » (case cochée par défaut) ; décoché, la saisie propre au retour s'ouvre */
function BlocPropreAuRetour({ titre, identique, resumeAller, disabled, onIdentique, children }: {
  titre: string; identique: boolean; resumeAller: string; disabled?: boolean;
  onIdentique: (oui: boolean) => void; children: ReactNode;
}) {
  return (
    <div className={`rounded-lg border ${identique ? 'border-slate-200' : 'border-sky-200 bg-sky-50/30'}`}>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2">
        <span className="text-2xs font-semibold uppercase tracking-wide text-slate-600">{titre}</span>
        <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs text-slate-700">
          <input type="checkbox" checked={identique} disabled={disabled} onChange={(e) => onIdentique(e.target.checked)}
            className="h-3.5 w-3.5 accent-sky-600" />
          Identiques à l'aller
        </label>
        {identique && <span className="min-w-0 flex-1 truncate text-2xs text-slate-400" title={resumeAller}>{resumeAller}</span>}
      </div>
      {!identique && <div className="border-t border-sky-100 px-3 py-2.5">{children}</div>}
    </div>
  );
}
