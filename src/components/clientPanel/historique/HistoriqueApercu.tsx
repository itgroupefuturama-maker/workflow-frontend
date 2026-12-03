// Aperçu « 5 dernières transactions » d'un client dans le panneau Fiche client (étape 7).
import { useEffect, useState } from 'react';
import { useDispatch } from 'react-redux';
import { useNavigate } from 'react-router-dom';
import { FiLoader, FiArrowRight } from 'react-icons/fi';
import type { AppDispatch } from '../../../app/store';
import { closeClientPanel } from '../../../app/front_office/clientPanelSlice';
import { fmtAriary } from '../../../utils/format';
import { messageErreur, type ClientType } from '../notes/clientNotes';
import {
  cheminHistorique, fetchHistorique, typeHistorique, useOuvrirDossierHistorique,
  type HistoriqueReponse,
} from './historique';

const formatDate = (iso: string) =>
  new Date(iso).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric' });

export default function HistoriqueApercu({ clientType, clientId }: { clientType: ClientType; clientId: string }) {
  const dispatch = useDispatch<AppDispatch>();
  const navigate = useNavigate();
  const ouvrir = useOuvrirDossierHistorique();
  const [etat, setEtat] = useState<{ data: HistoriqueReponse | null; error: string | null; loading: boolean }>(
    { data: null, error: null, loading: true },
  );

  useEffect(() => {
    const ctrl = new AbortController();
    fetchHistorique(clientType, clientId, { page: 1, limit: 5 }, ctrl.signal)
      .then((data) => setEtat({ data, error: null, loading: false }))
      .catch((err) => {
        if (!ctrl.signal.aborted) setEtat({ data: null, error: messageErreur(err, 'Historique indisponible'), loading: false });
      });
    return () => ctrl.abort();
  }, [clientType, clientId]);

  const voirTout = () => {
    dispatch(closeClientPanel());
    navigate(cheminHistorique(clientType, clientId));
  };

  const { data, error, loading } = etat;
  const t = data?.totaux;

  return (
    <section className="flex flex-col gap-2">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold text-slate-800">Dernières transactions</h3>
        <button onClick={voirTout} className="flex items-center gap-1 text-2xs font-semibold text-slate-600 hover:text-slate-900">
          Tout l'historique <FiArrowRight size={11} />
        </button>
      </div>

      {loading ? (
        <p className="text-xs text-slate-400 flex items-center gap-1.5 py-1"><FiLoader className="animate-spin" size={12} /> Chargement…</p>
      ) : error ? (
        <p className="text-xs text-red-400 py-1">{error}</p>
      ) : (
        <>
          {t && (
            <div className="grid grid-cols-3 gap-1.5 text-center">
              <div className="rounded-md bg-white border border-slate-200 py-1.5">
                <p className="text-sm font-bold text-slate-800">{t.nombreDossiers}</p>
                <p className="text-2xs text-slate-400">dossiers</p>
              </div>
              <div className="rounded-md bg-white border border-slate-200 py-1.5">
                <p className="text-sm font-bold text-slate-800">{t.nombreVentes}</p>
                <p className="text-2xs text-slate-400">ventes</p>
              </div>
              <div className="rounded-md bg-white border border-slate-200 py-1.5" title="Chiffre d'affaires (Ar)">
                <p className="text-sm font-bold text-slate-800 truncate px-1">{fmtAriary(t.chiffreAffaires)}</p>
                <p className="text-2xs text-slate-400">CA (Ar)</p>
              </div>
            </div>
          )}
          {!data?.data.length ? (
            <p className="text-xs text-slate-400 italic py-1">Aucune transaction.</p>
          ) : (
            <ul className="flex flex-col bg-white border border-slate-200 rounded-lg divide-y divide-slate-100">
              {data.data.map((l) => {
                const ty = typeHistorique(l.type);
                return (
                  <li key={l.id}>
                    <button
                      onClick={() => ouvrir(l)}
                      className="w-full text-left px-3 py-2 hover:bg-slate-50 flex flex-col gap-0.5"
                      title="Ouvrir le dossier"
                    >
                      <div className="flex items-center gap-1.5">
                        <span className={`px-1.5 py-0.5 rounded-full border text-2xs font-bold uppercase ${ty.badge}`}>{ty.label}</span>
                        <span className="text-2xs font-mono text-slate-500 truncate">{l.reference ?? '—'}</span>
                        <span className="ml-auto text-2xs text-slate-400 shrink-0">{formatDate(l.date)}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="text-xs text-slate-700 truncate flex-1">{l.libelle ?? '—'}</span>
                        {l.montant !== null && (
                          <span className="text-xs font-semibold text-slate-800 tabular-nums shrink-0">{fmtAriary(l.montant, true)}</span>
                        )}
                      </div>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </>
      )}
    </section>
  );
}
