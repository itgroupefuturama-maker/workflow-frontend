// src/components/modals/HistoriqueCommissionModal.tsx
// Historique des changements de commission d'un en-tête de prospection (plus récent d'abord).

import { useEffect, useState } from 'react';
import { FiX } from 'react-icons/fi';
import { useEscapeKey } from '../../hooks/useEscapeKey';
import { fmtNombre } from '../../utils/format';
import {
  chargerHistoriqueCommission, LIBELLE_ORIGINE, messageErreurApi, type HistoriqueCommission,
} from './commissionEntete';

interface Props {
  enteteId: string;
  numeroEntete?: string;
  onClose: () => void;
}

const pct = (v: number | null | undefined) => (v === null || v === undefined ? '—' : `${fmtNombre(v)} %`);

const changement = (avant: number | null, apres: number | null) => {
  if (avant === null || avant === undefined) return <span className="font-semibold text-slate-900">{pct(apres)}</span>;
  if (avant === apres) return <span className="text-slate-500">{pct(apres)}</span>;
  return (
    <span className="whitespace-nowrap">
      <span className="text-slate-400 line-through">{pct(avant)}</span>
      <span className="mx-1 text-slate-400">→</span>
      <span className="font-semibold text-slate-900">{pct(apres)}</span>
    </span>
  );
};

export default function HistoriqueCommissionModal({ enteteId, numeroEntete, onClose }: Props) {
  const [etat, setEtat] = useState<{ items: HistoriqueCommission[]; loading: boolean; error: string | null }>({
    items: [], loading: true, error: null,
  });
  useEscapeKey(true, onClose);

  useEffect(() => {
    let annule = false;
    chargerHistoriqueCommission(enteteId).then(
      (items) => { if (!annule) setEtat({ items, loading: false, error: null }); },
      (err) => { if (!annule) setEtat({ items: [], loading: false, error: messageErreurApi(err, "L'historique n'a pas pu être chargé") }); },
    );
    return () => { annule = true; };
  }, [enteteId]);

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/40 p-4" onClick={onClose}>
      <div className="flex max-h-[85vh] w-full max-w-2xl flex-col overflow-hidden rounded-xl bg-white shadow-xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <div>
            <h3 className="text-base font-semibold text-slate-900">Historique de la commission</h3>
            {numeroEntete && <p className="text-xs text-slate-500">En-tête {numeroEntete}</p>}
          </div>
          <button type="button" onClick={onClose} aria-label="Fermer" className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-800">
            <FiX size={18} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-4">
          {etat.loading && <p className="py-8 text-center text-sm text-slate-400">Chargement…</p>}
          {etat.error && <p className="rounded-lg border border-red-100 bg-red-50 px-4 py-3 text-sm text-red-700">{etat.error}</p>}
          {!etat.loading && !etat.error && etat.items.length === 0 && (
            <p className="py-8 text-center text-sm text-slate-400">Aucun changement enregistré.</p>
          )}

          <ol className="relative space-y-4 border-l border-slate-200 pl-5">
            {etat.items.map((h) => {
              const qui = [h.user?.prenom, h.user?.nom].filter(Boolean).join(' ');
              const reprise = !!h.contexte?.reprise;
              const ecartBillet = h.origine === 'CREATION_BILLET'
                && h.contexte?.commissionEntete !== undefined
                && h.contexte.commissionEntete !== h.nouvelleCommissionAppliquer;
              const devis = h.contexte?.devis ?? [];
              const billets = h.contexte?.billets ?? [];
              const lignes = h.contexte?.lignesRecalculees ?? [];
              return (
                <li key={h.id} className="relative">
                  <span className={`absolute -left-[26px] top-1.5 h-2.5 w-2.5 rounded-full ring-4 ring-white ${
                    h.origine === 'MODIFICATION_ENTETE' || h.origine === 'MODIFICATION_BILLET' ? 'bg-amber-500' : 'bg-slate-400'}`} />
                  <div className="rounded-lg border border-slate-200 p-3.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-sm font-semibold text-slate-900">
                        {reprise ? "Valeur au moment de la mise en place de l'historique" : LIBELLE_ORIGINE[h.origine] ?? h.origine}
                        {h.billetEntete?.numeroBillet && (
                          <span className="ml-2 rounded bg-slate-100 px-1.5 py-0.5 font-mono text-2xs font-medium text-slate-600">{h.billetEntete.numeroBillet}</span>
                        )}
                      </p>
                      <p className="text-xs text-slate-500">
                        {new Date(h.createdAt).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' })}
                        {qui && <> · {qui}</>}
                      </p>
                    </div>

                    <dl className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1 text-xs">
                      <dt className="text-slate-500">Commission appliquée</dt>
                      <dd>{changement(h.ancienneCommissionAppliquer, h.nouvelleCommissionAppliquer)}</dd>
                      {h.ancienneCommissionPropose !== h.nouvelleCommissionPropose && (
                        <>
                          <dt className="text-slate-500">Commission proposée</dt>
                          <dd>{changement(h.ancienneCommissionPropose, h.nouvelleCommissionPropose)}</dd>
                        </>
                      )}
                    </dl>

                    {h.motif && <p className="mt-2 rounded-md bg-slate-50 px-2.5 py-1.5 text-xs text-slate-700">« {h.motif} »</p>}

                    {ecartBillet && (
                      <p className="mt-2 text-xs text-amber-700">
                        L'en-tête était à {pct(h.contexte?.commissionEntete)} à la création du billet : le billet a pris la commission du devis.
                      </p>
                    )}

                    {(devis.length > 0 || billets.length > 0 || lignes.length > 0) && (
                      <div className="mt-2 space-y-0.5 text-2xs text-slate-500">
                        {billets.length > 0 && <p>Billets inchangés : {billets.map((b) => `${b.numeroBillet}${b.commissionAppliquer !== undefined ? ` (${pct(b.commissionAppliquer)})` : ''}`).join(', ')}</p>}
                        {devis.length > 0 && <p>Devis inchangés : {devis.map((d) => `${d.reference}${d.commissionAppliquer !== undefined ? ` (${pct(d.commissionAppliquer)})` : ''}`).join(', ')}</p>}
                        {lignes.length > 0 && <p>Lignes recalculées : {lignes.map((l) => l.numeroDosRef).join(', ')}</p>}
                      </div>
                    )}
                  </div>
                </li>
              );
            })}
          </ol>
        </div>
      </div>
    </div>
  );
}
