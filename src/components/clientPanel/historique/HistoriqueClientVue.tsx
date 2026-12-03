// Historique d'un client : totaux, filtres, tableau paginé, export Excel.
// Utilisé par la page Historique (étape 7) et le sous-onglet Historique de la fiche complète (étape 10).
import { useEffect, useRef, useState } from 'react';
import { FiDownload, FiLoader, FiX } from 'react-icons/fi';
import Pagination from '../../Pagination';
import SkeletonTableRows from '../../ui/SkeletonTableRows';
import Skeleton from '../../ui/Skeleton';
import { toast } from '../../Toast/toast';
import { fmtAriary } from '../../../utils/format';
import { formatStatut } from '../../../utils/statut';
import { exportHistoriqueClientExcel } from '../../../utils/exportHistoriqueClientExcel';
import { messageErreur, type ClientType } from '../notes/clientNotes';
import {
  MODULES_HISTORIQUE, PAIEMENT, TYPES_HISTORIQUE, fetchHistorique, formatDateHeure, typeHistorique,
  useOuvrirDossierHistorique,
  type HistoriqueFiltres, type HistoriqueReponse, type HistoriqueType, type ModuleHistorique,
} from './historique';

const NB_COLONNES = 8;
const FILTRES_VIDES: HistoriqueFiltres = { module: '', type: '', dateDebut: '', dateFin: '' };

function Totaux({ reponse }: { reponse: HistoriqueReponse | null }) {
  const t = reponse?.totaux;
  const carte = 'rounded-lg border border-slate-200 bg-white px-4 py-3';
  const items = t ? [
    { label: 'Dossiers', valeur: String(t.nombreDossiers) },
    { label: 'Ventes', valeur: String(t.nombreVentes) },
    { label: "Chiffre d'affaires", valeur: t.chiffreAffaires === null ? '—' : fmtAriary(t.chiffreAffaires, true),
      aide: t.chiffreAffaires === null ? "Non calculé pour un bénéficiaire : une vente couvre souvent plusieurs passagers." : undefined },
    { label: 'Commission', valeur: t.commission === null ? '—' : fmtAriary(t.commission, true) },
    { label: 'Dernier dossier', valeur: t.dernierDossier
      ? `n° ${t.dernierDossier.numeroDossier} · ${new Date(t.dernierDossier.date).toLocaleDateString('fr-FR')}` : '—' },
  ] : [];

  return (
    <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
      {t ? items.map((it) => (
        <div key={it.label} className={carte} title={it.aide}>
          <p className="text-2xs text-slate-500">{it.label}</p>
          <p className="mt-0.5 text-base font-semibold text-slate-900 tabular-nums truncate">{it.valeur}</p>
        </div>
      )) : Array.from({ length: 5 }).map((_, i) => (
        <div key={i} className={carte}><Skeleton className="h-3 w-16" /><Skeleton className="mt-2 h-5 w-24" /></div>
      ))}
    </div>
  );
}

export default function HistoriqueClientVue({
  clientType, clientId, onClientCharge,
}: {
  clientType: ClientType;
  clientId: string;
  /** Appelé quand le client (libellé, code) est connu — pour le titre de la page. */
  onClientCharge?: (client: HistoriqueReponse['client']) => void;
}) {
  const ouvrir = useOuvrirDossierHistorique();
  // Ref : le callback du parent ne doit pas relancer le chargement.
  const onClientChargeRef = useRef(onClientCharge);
  useEffect(() => { onClientChargeRef.current = onClientCharge; });
  const [filtres, setFiltres] = useState<HistoriqueFiltres>(FILTRES_VIDES);
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(20);
  const [reponse, setReponse] = useState<HistoriqueReponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [export_, setExport] = useState<{ lues: number; total: number } | null>(null);

  useEffect(() => {
    if (!clientId) return;
    const ctrl = new AbortController();
    setLoading(true);
    setError(null);
    fetchHistorique(clientType, clientId, { ...filtres, page, limit }, ctrl.signal)
      .then((r) => { setReponse(r); setLoading(false); onClientChargeRef.current?.(r.client); })
      .catch((err) => {
        if (ctrl.signal.aborted) return;
        setError(messageErreur(err, "L'historique n'a pas pu être chargé"));
        setLoading(false);
      });
    return () => ctrl.abort();
  }, [clientType, clientId, filtres, page, limit]);

  const changerFiltre = (patch: Partial<HistoriqueFiltres>) => {
    setFiltres((f) => ({ ...f, ...patch }));
    setPage(1);
  };
  const filtresActifs = Object.values(filtres).some((v) => v);

  const exporter = async () => {
    setExport({ lues: 0, total: reponse?.meta.total ?? 0 });
    try {
      const n = await exportHistoriqueClientExcel(clientType, clientId, filtres, (lues, total) => setExport({ lues, total }));
      toast.success(`${n} ligne${n > 1 ? 's' : ''} exportée${n > 1 ? 's' : ''}.`);
    } catch (err) {
      toast.error(messageErreur(err, "L'export n'a pas pu être généré"));
    } finally {
      setExport(null);
    }
  };


  const champ = 'h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-sm text-slate-800 outline-none focus:ring-2 focus:ring-slate-200';

  return (
    <div className="flex flex-col gap-4">
        <Totaux reponse={reponse} />
        {filtres.type && (
          <p className="-mt-2 text-2xs text-slate-400">Les totaux tiennent compte du module et de la période, pas du type.</p>
        )}

        {/* Filtres */}
        <div className="flex flex-wrap items-end gap-2">
          <label className="flex flex-col gap-1 text-2xs text-slate-500">
            Module
            <select value={filtres.module} onChange={(e) => changerFiltre({ module: e.target.value as ModuleHistorique | '' })} className={champ}>
              <option value="">Tous</option>
              {MODULES_HISTORIQUE.map((m) => <option key={m.value} value={m.value}>{m.label}</option>)}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-2xs text-slate-500">
            Type
            <select value={filtres.type} onChange={(e) => changerFiltre({ type: e.target.value as HistoriqueType | '' })} className={champ}>
              <option value="">Tous</option>
              {TYPES_HISTORIQUE.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-2xs text-slate-500">
            Du
            <input type="date" value={filtres.dateDebut} max={filtres.dateFin || undefined}
              onChange={(e) => changerFiltre({ dateDebut: e.target.value })} className={champ} />
          </label>
          <label className="flex flex-col gap-1 text-2xs text-slate-500">
            Au
            <input type="date" value={filtres.dateFin} min={filtres.dateDebut || undefined}
              onChange={(e) => changerFiltre({ dateFin: e.target.value })} className={champ} />
          </label>
          {filtresActifs && (
            <button onClick={() => { setFiltres(FILTRES_VIDES); setPage(1); }}
              className="flex h-9 items-center gap-1 rounded-lg px-3 text-xs font-medium text-slate-600 hover:bg-slate-200">
              <FiX size={13} /> Effacer les filtres
            </button>
          )}
          <button
            onClick={exporter}
            disabled={!!export_ || !reponse?.meta.total}
            className="ml-auto flex h-9 items-center gap-2 rounded-lg bg-slate-900 px-4 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-40"
          >
            {export_ ? <FiLoader className="animate-spin" size={14} /> : <FiDownload size={14} />}
            {export_ ? `Export… ${export_.lues}/${export_.total}` : 'Exporter Excel'}
          </button>
        </div>

        {/* Tableau */}
        <div className="flex min-h-0 flex-col overflow-hidden rounded-lg border border-slate-200 bg-white shadow-sm">
          <div className="overflow-auto">
            <table className="w-full text-sm">
              <thead className="sticky top-0 bg-slate-50 text-left text-2xs font-semibold uppercase tracking-wide text-slate-500">
                <tr className="[&>th]:border-b [&>th]:border-slate-200 [&>th]:px-3 [&>th]:py-2.5">
                  <th>Date</th>
                  <th>Type</th>
                  <th>Module</th>
                  <th>Dossier</th>
                  <th>Référence / libellé</th>
                  <th className="text-right">Montant</th>
                  <th>Statut</th>
                  <th>Facture</th>
                </tr>
              </thead>
              <tbody>
                {loading && !reponse ? (
                  <SkeletonTableRows columns={NB_COLONNES} rows={8} />
                ) : error ? (
                  <tr><td colSpan={NB_COLONNES} className="py-16 text-center text-red-500">{error}</td></tr>
                ) : !reponse?.data.length ? (
                  <tr><td colSpan={NB_COLONNES} className="py-16 text-center text-slate-400">
                    {filtresActifs ? 'Aucune transaction ne correspond aux filtres.' : 'Aucune transaction pour ce client.'}
                  </td></tr>
                ) : reponse.data.map((l) => {
                  const ty = typeHistorique(l.type);
                  const paiement = l.statutPaiement ? PAIEMENT[l.statutPaiement] : null;
                  return (
                    <tr key={l.id} onClick={() => ouvrir(l)} title="Ouvrir le dossier"
                      className={`cursor-pointer hover:bg-slate-50 [&>td]:border-b [&>td]:border-slate-100 [&>td]:px-3 [&>td]:py-2.5 ${loading ? 'opacity-60' : ''}`}>
                      <td className="whitespace-nowrap text-xs text-slate-600">{formatDateHeure(l.date)}</td>
                      <td><span className={`rounded-full border px-2 py-0.5 text-2xs font-bold uppercase ${ty.badge}`}>{ty.label}</span></td>
                      <td className="whitespace-nowrap text-xs capitalize text-slate-600">
                        {l.module ?? (l.modules?.length ? l.modules.join(', ') : '—')}
                      </td>
                      <td className="whitespace-nowrap text-xs text-slate-600">{l.lien.numeroDossier ? `n° ${l.lien.numeroDossier}` : '—'}</td>
                      <td className="max-w-[320px]">
                        <p className="truncate font-mono text-2xs text-slate-500">{l.reference ?? '—'}</p>
                        <p className="truncate text-tableau text-slate-800" title={l.libelle ?? undefined}>{l.libelle ?? '—'}</p>
                      </td>
                      <td className="whitespace-nowrap text-right tabular-nums">
                        <p className="font-semibold text-slate-900">{fmtAriary(l.montant, l.montant !== null)}</p>
                        {l.commission != null && <p className="text-2xs text-slate-400">com. {fmtAriary(l.commission)}</p>}
                      </td>
                      <td className="whitespace-nowrap text-xs text-slate-600">{l.statut ? formatStatut(l.statut) : '—'}</td>
                      <td className="whitespace-nowrap text-xs">
                        {l.referenceFacture ? <p className="font-mono text-slate-700">{l.referenceFacture}</p> : <span className="text-slate-400">—</span>}
                        {paiement && <p className={`text-2xs font-medium ${paiement.cls}`}>{paiement.label}</p>}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {reponse && reponse.meta.total > 0 && (
            <Pagination
              meta={reponse.meta}
              onPageChange={setPage}
              onLimitChange={(l) => { setLimit(l); setPage(1); }}
              limitOptions={[10, 20, 50, 100]}
              itemLabel="transaction"
            />
          )}
        </div>
    </div>
  );
}
