// Contrôle du crédit Odoo à la création d'un dossier (formulaire complet et création rapide).
//   - limite dépassée : message bloquant, la création est refusée (sauf laisser-passer : avertissement) ;
//   - vérification en cours / crédit indisponible : simple information, la création reste possible.
import { FiAlertOctagon, FiCheckCircle, FiCloudOff, FiLoader, FiRefreshCw } from 'react-icons/fi';
import { fmtMontantCredit, ilYa, type CreditEtat } from './credit';

export default function AlerteCreditCreation({ etat, compact = false }: { etat: CreditEtat; compact?: boolean }) {
  const { credit, indisponible, loading, actualiser } = etat;

  if (loading && !credit && !indisponible) {
    return (
      <p className="flex items-center gap-1.5 text-xs text-slate-400">
        <FiLoader size={12} className="animate-spin" /> Vérification de la limite de crédit…
      </p>
    );
  }

  const boutonActualiser = (
    <button type="button" onClick={actualiser} disabled={loading}
      className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 font-medium text-slate-500 hover:bg-slate-100 hover:text-slate-900 disabled:opacity-50">
      <FiRefreshCw size={11} className={loading ? 'animate-spin' : ''} /> Actualiser
    </button>
  );

  if (!credit) {
    if (!indisponible) return null;
    return (
      <p className="flex flex-wrap items-center gap-1.5 text-xs text-slate-400">
        <span className="flex cursor-help items-center gap-1.5" title={indisponible}>
          <FiCloudOff size={12} /> Limite de crédit non vérifiée (Odoo indisponible) : la création reste possible.
        </span>
        {boutonActualiser}
      </p>
    );
  }

  // Dans la limite : une ligne discrète, avec de quoi relire le crédit dans Odoo
  if (!credit.depassement) {
    return (
      <p className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
        <FiCheckCircle size={12} className="text-emerald-600" />
        Limite de crédit respectée{credit.limiteCredit !== null && credit.disponible !== null && <> (reste {fmtMontantCredit(credit.disponible, credit.devise)})</>}
        <span className="text-slate-400">· mise à jour {ilYa(credit.dateSynchro)}</span>
        {boutonActualiser}
      </p>
    );
  }

  const fmt = (v: number | null | undefined) => fmtMontantCredit(v ?? null, credit.devise);
  // Laisser-passer : la création est permise (elle ne le consomme pas), l'alerte reste affichée
  const laisserPasser = !!credit.laisserPasser;
  return (
    <div role="alert" className={`rounded-lg border border-red-200 bg-red-50 text-red-800 ${compact ? 'px-2.5 py-2 text-xs' : 'px-4 py-3 text-sm'}`}>
      <p className="flex items-start gap-2 font-semibold">
        <FiAlertOctagon size={compact ? 14 : 16} className="mt-0.5 shrink-0" />
        {laisserPasser
          ? 'Limite de crédit dépassée.'
          : 'Limite de crédit atteinte : impossible de créer un dossier pour ce client.'}
      </p>
      {laisserPasser && (
        <p className="mt-1.5 rounded-md bg-violet-50 px-2 py-1 text-xs font-semibold text-violet-800 ring-1 ring-inset ring-violet-200">
          🎫 Laisser-passer accordé par Odoo : le dossier peut être créé malgré le dépassement.
        </p>
      )}
      <dl className={`mt-2 grid gap-x-6 gap-y-1 ${compact ? 'grid-cols-1' : 'grid-cols-1 sm:grid-cols-2'} text-xs`}>
        <div className="flex justify-between gap-3"><dt className="text-red-700/80">Encours</dt><dd className="font-semibold tabular-nums">{fmt(credit.encours)}</dd></div>
        <div className="flex justify-between gap-3"><dt className="text-red-700/80">Limite de crédit</dt><dd className="font-semibold tabular-nums">{fmt(credit.limiteCredit)}</dd></div>
        {credit.soldeClient != null && (
          <div className="flex justify-between gap-3"><dt className="text-red-700/80">Factures non réglées</dt><dd className="tabular-nums">{fmt(credit.soldeClient)}</dd></div>
        )}
        {credit.ventesNonFacturees != null && (
          <div className="flex justify-between gap-3"><dt className="text-red-700/80">Ventes non facturées</dt><dd className="tabular-nums">{fmt(credit.ventesNonFacturees)}</dd></div>
        )}
        {credit.disponible !== null && (
          <div className="flex justify-between gap-3 font-semibold"><dt>Dépassement</dt><dd className="tabular-nums">{fmt(Math.abs(credit.disponible))}</dd></div>
        )}
      </dl>
      <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-red-700/80">
        <span>Le client doit régler ses factures, ou sa limite doit être relevée dans Odoo.</span>
        <button type="button" onClick={actualiser} disabled={loading}
          className="inline-flex items-center gap-1 rounded-md border border-red-200 bg-white px-2 py-1 font-medium text-red-700 hover:bg-red-100 disabled:opacity-50">
          <FiRefreshCw size={11} className={loading ? 'animate-spin' : ''} /> Revérifier
        </button>
      </div>
    </div>
  );
}
