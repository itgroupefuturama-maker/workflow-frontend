import type { ItineraireCascade } from '../hooks/useItineraireCascade';
import NouvelItineraireBouton from './NouvelItineraireBouton';

/** Choix pas encore disponible (étape précédente vide) : grisé, pour guider la saisie */
export const CHOIX_DESACTIVE_CLS = 'disabled:cursor-not-allowed disabled:border-slate-200 disabled:bg-slate-100 disabled:text-slate-400';

interface ItineraireCascadeFieldsProps {
  cascade: ItineraireCascade;
  selectClassName: string;
  readonlyClassName: string;
  itineraireWrapperClassName?: string;
  /** Classe des libellés (par défaut : style des modals de saisie) */
  labelClassName?: string;
  /** Lien « + Nouvel itinéraire » (création dans les paramètres sans quitter la saisie) */
  creationItineraire?: boolean;
}

// Rendu partagé des 4 selects en cascade + champ "Itinéraire" en lecture seule, utilisé par
// AddProspectionLigneModal (ticketing) et AddLigneModal (attestation). NewLineRow (ligne inline
// en table) a sa propre cellule par étape, trop différente structurellement pour être partagée ici.
export default function ItineraireCascadeFields({
  cascade,
  selectClassName,
  readonlyClassName,
  itineraireWrapperClassName,
  labelClassName = 'block text-xs font-medium text-gray-500 mb-1.5 uppercase tracking-wide',
  creationItineraire = false,
}: ItineraireCascadeFieldsProps) {
  const selectCls = `${selectClassName} ${CHOIX_DESACTIVE_CLS}`;
  const {
    paysDepartOptions, villeDepartOptions, paysArriveeOptions, villeArriveeOptions,
    paysDepartId, villeDepartId, paysArriveeId, itineraireId, selectedItineraire, loading,
    selectPaysDepart, selectVilleDepart, selectPaysArrivee, selectItineraire,
  } = cascade;

  return (
    <>
      <div>
        <label className={labelClassName}>
          Pays de départ <span className="text-red-500">*</span>
        </label>
        <select value={paysDepartId} onChange={(e) => selectPaysDepart(e.target.value)} className={selectCls}>
          <option value="">— Sélectionner —</option>
          {paysDepartOptions.map((p) => <option key={p.id} value={p.id}>{p.pays}</option>)}
        </select>
        {/* Liste vide : aucun itinéraire ACTIF n'existe (ou erreur de chargement) */}
        {!loading.paysDepart && paysDepartOptions.length === 0 && (
          <p className="mt-1 text-2xs text-amber-700">
            {cascade.erreurPaysDepart ? 'Les pays n\'ont pas pu être chargés. ' : creationItineraire ? 'Aucun itinéraire actif : créez-en un ci-contre. ' : 'Aucun itinéraire actif : créez-en dans Paramètres › Itinéraires. '}
            <button type="button" onClick={() => cascade.rechargerPaysDepart()} className="font-semibold underline">Recharger</button>
          </p>
        )}
      </div>

      <div>
        <label className={labelClassName}>
          Ville de départ <span className="text-red-500">*</span>
        </label>
        <select
          value={villeDepartId}
          onChange={(e) => selectVilleDepart(e.target.value)}
          className={selectCls}
          disabled={!paysDepartId}
        >
          <option value="">
            {!paysDepartId ? 'Choisir un pays d\'abord' : loading.villeDepart ? 'Chargement...' : '— Sélectionner —'}
          </option>
          {villeDepartOptions.map((v) => <option key={v.id} value={v.id}>{v.ville}</option>)}
        </select>
      </div>

      <div>
        <label className={labelClassName}>
          Pays d'arrivée <span className="text-red-500">*</span>
        </label>
        <select
          value={paysArriveeId}
          onChange={(e) => selectPaysArrivee(e.target.value)}
          className={selectCls}
          disabled={!villeDepartId}
        >
          <option value="">
            {!villeDepartId ? 'Choisir une ville de départ d\'abord' : loading.paysArrivee ? 'Chargement...' : '— Sélectionner —'}
          </option>
          {paysArriveeOptions.map((p) => <option key={p.id} value={p.id}>{p.pays}</option>)}
        </select>
      </div>

      <div>
        <label className={labelClassName}>
          Ville d'arrivée <span className="text-red-500">*</span>
        </label>
        <select
          value={itineraireId}
          onChange={(e) => selectItineraire(e.target.value)}
          className={selectCls}
          disabled={!paysArriveeId}
        >
          <option value="">
            {!paysArriveeId ? 'Choisir un pays d\'arrivée d\'abord' : loading.villeArrivee ? 'Chargement...' : '— Sélectionner —'}
          </option>
          {villeArriveeOptions.map((it) => <option key={it.id} value={it.id}>{it.villeArrivee.ville}</option>)}
        </select>
        {paysArriveeId && !loading.villeArrivee && villeArriveeOptions.length === 0 && (
          <p className="mt-1 text-2xs text-amber-600">
            {creationItineraire ? 'Aucun itinéraire pour ce trajet : créez-le avec « + Nouvel itinéraire ».' : 'Aucun itinéraire pour ce trajet : créez-le dans Paramètres › Itinéraires.'}
          </p>
        )}
      </div>

      <div className={itineraireWrapperClassName}>
        <label className={labelClassName}>
          Itinéraire <span className="ml-1 text-gray-400 normal-case font-normal">(calculé auto)</span>
        </label>
        <input
          type="text"
          value={selectedItineraire?.libelle ?? ''}
          readOnly
          placeholder="Sélectionnez un trajet complet"
          className={readonlyClassName}
        />
        {creationItineraire && <NouvelItineraireBouton cascade={cascade} className="mt-1" />}
      </div>
    </>
  );
}
