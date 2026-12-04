// Bloc « Crédit » (étape 9) : jauge encours / limite, disponible, dernière synchro Odoo.
// L'état vient de useCreditClient (chargé par le parent, pour réutiliser le résultat ailleurs :
// pastille de l'onglet, avertissement de la création rapide).
import { FiRefreshCw, FiAlertTriangle, FiCloudOff, FiInfo } from 'react-icons/fi';
import Skeleton from '../../ui/Skeleton';
import { fmtMontantCredit, fmtTaux, ilYa, niveauCredit, type CreditClient, type CreditEtat } from './credit';

const COULEURS = {
  ok:         { barre: 'bg-emerald-500', texte: 'text-emerald-700', fond: 'bg-emerald-50 border-emerald-200' },
  attention:  { barre: 'bg-amber-500',   texte: 'text-amber-700',   fond: 'bg-amber-50 border-amber-200' },
  depasse:    { barre: 'bg-red-500',     texte: 'text-red-700',     fond: 'bg-red-50 border-red-200' },
  sansLimite: { barre: 'bg-slate-400',   texte: 'text-slate-700',   fond: 'bg-slate-50 border-slate-200' },
};

function BoutonActualiser({ loading, onClick }: { loading: boolean; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      disabled={loading}
      className="flex items-center gap-1.5 rounded-md px-2 py-1 text-2xs font-semibold text-slate-600 hover:bg-slate-100 hover:text-slate-900 disabled:opacity-40"
      title="Relire le crédit dans Odoo"
    >
      <FiRefreshCw size={11} className={loading ? 'animate-spin' : ''} /> Actualiser
    </button>
  );
}

const dateHeure = (iso: string) =>
  new Date(iso).toLocaleString('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });

/** Laisser-passer : valeur d'Odoo, affichée telle quelle (Odoo l'accorde et le retire) */
function EtatLaisserPasser({ credit }: { credit: CreditClient }) {
  if (!credit.laisserPasser) return null;
  return (
    <div className="rounded-lg border border-violet-200 bg-violet-50 px-3 py-2.5 text-violet-900">
      <p className="flex items-center gap-1.5 text-sm font-semibold">🎫 Laisser-passer accordé par Odoo</p>
      <p className="mt-0.5 text-xs text-violet-800/80">
        {credit.laisserPasserAccordeAt && <>Depuis le {dateHeure(credit.laisserPasserAccordeAt)}. </>}
        Tant qu'il est actif dans Odoo, la limite de crédit ne bloque aucune opération pour ce client.
      </p>
    </div>
  );
}

export default function CreditClientBloc({ etat }: { etat: CreditEtat }) {
  const { credit, indisponible, loading, actualiser } = etat;

  if (loading && !credit && !indisponible) {
    return (
      <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4">
        <Skeleton className="h-3 w-24" />
        <Skeleton className="h-7 w-40" />
        <Skeleton className="h-2.5 w-full" />
        <Skeleton className="h-10 w-full" />
      </div>
    );
  }

  // ── Indisponible (Odoo pas encore livré, injoignable, client non relié) ──
  if (!credit) {
    return (
      <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed border-slate-300 bg-white px-4 py-8 text-center">
        <span className="flex h-10 w-10 items-center justify-center rounded-full bg-slate-100 text-slate-400">
          <FiCloudOff size={18} />
        </span>
        {/* Message du backend en infobulle : la fiche reste lisible */}
        <p className="flex cursor-help items-center gap-1.5 text-sm font-medium text-slate-400" title={indisponible ?? undefined}>
          Crédit indisponible <FiInfo size={13} aria-hidden="true" />
        </p>
        <span className="sr-only">{indisponible}</span>
        <BoutonActualiser loading={loading} onClick={actualiser} />
      </div>
    );
  }

  const niveau = niveauCredit(credit);
  const c = COULEURS[niveau];
  const taux = credit.tauxUtilisation ?? 0;
  const fmt = (v: number | null) => fmtMontantCredit(v, credit.devise);

  return (
    <div className={`flex flex-col gap-3 ${loading ? 'opacity-60' : ''}`}>
      {credit.depassement && (
        <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
          <FiAlertTriangle size={14} className="mt-0.5 shrink-0" />
          <span>
            <strong>Limite de crédit dépassée</strong>
            {credit.disponible !== null && <> de {fmt(Math.abs(credit.disponible))}</>}.
          </span>
        </div>
      )}

      <EtatLaisserPasser credit={credit} />

      <div className="rounded-xl border border-slate-200 bg-white p-4">
        {niveau === 'sansLimite' ? (
          <>
            <p className="text-2xs font-medium uppercase tracking-wide text-slate-400">Limite de crédit</p>
            <p className="mt-1 flex items-center gap-1.5 text-base font-semibold text-slate-700">
              <FiInfo size={14} className="text-slate-400" /> Pas de limite de crédit
            </p>
          </>
        ) : (
          <>
            <p className="text-2xs font-medium uppercase tracking-wide text-slate-400">Disponible</p>
            <p className={`mt-0.5 text-2xl font-bold tabular-nums ${c.texte}`}>{fmt(credit.disponible)}</p>

            {/* Jauge */}
            <div className="mt-3">
              <div
                className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100"
                role="progressbar"
                aria-valuenow={taux}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-label="Utilisation du crédit"
              >
                <div className={`h-full rounded-full transition-all ${c.barre}`} style={{ width: `${Math.min(100, Math.max(0, taux))}%` }} />
              </div>
              <div className="mt-1 flex justify-between text-2xs">
                <span className={`font-semibold ${c.texte}`}>{fmtTaux(taux)} utilisé</span>
                <span className="text-slate-400">{niveau === 'attention' ? 'Proche de la limite' : niveau === 'depasse' ? 'Dépassé' : ''}</span>
              </div>
            </div>
          </>
        )}

        <dl className="mt-4 grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-slate-200 bg-slate-200">
          <div className="bg-white px-3 py-2">
            <dt className="text-2xs uppercase tracking-wide text-slate-400">Limite</dt>
            <dd className="text-sm font-semibold tabular-nums text-slate-800">{credit.limiteCredit === null ? '—' : fmt(credit.limiteCredit)}</dd>
          </div>
          <div className="bg-white px-3 py-2">
            <dt className="text-2xs uppercase tracking-wide text-slate-400">Encours</dt>
            <dd className="text-sm font-semibold tabular-nums text-slate-800">{fmt(credit.encours)}</dd>
          </div>
        </dl>

        {/* Détail de l'encours : factures non réglées + ventes non facturées */}
        {(credit.soldeClient != null || credit.ventesNonFacturees != null) && (() => {
          const solde = credit.soldeClient ?? 0;
          const nonFacture = credit.ventesNonFacturees ?? 0;
          const totalDetail = solde + nonFacture;
          const partSolde = totalDetail > 0 ? (solde / totalDetail) * 100 : 0;
          return (
            <div className="mt-2 rounded-lg border border-slate-200 px-3 py-2">
              <p className="text-2xs uppercase tracking-wide text-slate-400">Détail de l'encours</p>
              {totalDetail > 0 && (
                <div className="mt-1.5 flex h-1.5 w-full overflow-hidden rounded-full bg-slate-100" aria-hidden="true">
                  <div className="h-full bg-slate-700" style={{ width: `${partSolde}%` }} />
                  <div className="h-full bg-slate-400" style={{ width: `${100 - partSolde}%` }} />
                </div>
              )}
              <dl className="mt-1.5 space-y-1 text-xs">
                <div className="flex items-center justify-between gap-3">
                  <dt className="flex items-center gap-1.5 text-slate-600"><span className="h-2 w-2 rounded-sm bg-slate-700" />Factures non réglées</dt>
                  <dd className="font-semibold tabular-nums text-slate-800">{fmt(credit.soldeClient ?? null)}</dd>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <dt className="flex items-center gap-1.5 text-slate-600"><span className="h-2 w-2 rounded-sm bg-slate-400" />Ventes non facturées</dt>
                  <dd className="font-semibold tabular-nums text-slate-800">{fmt(credit.ventesNonFacturees ?? null)}</dd>
                </div>
              </dl>
            </div>
          );
        })()}
      </div>

      <div className="flex items-center justify-between text-2xs text-slate-400">
        <span>Odoo · mis à jour {ilYa(credit.dateSynchro)}</span>
        <BoutonActualiser loading={loading} onClick={actualiser} />
      </div>
      <p className="text-2xs text-slate-400">
        À ne pas confondre avec les conditions 15/30/60/90 j, qui sont des taux de commission.
      </p>
    </div>
  );
}
