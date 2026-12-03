// Aperçu avant l'envoi d'un état de vente à une compagnie : charge les billets émis de la période
// (GET /etat-vente/etat-vente), montre le nombre de lignes et les montants d'ACHAT qui seront dans
// le fichier, puis télécharge.
import { useEffect, useState } from 'react';
import { FiDownload, FiX, FiRefreshCw, FiAlertTriangle, FiShield, FiLoader } from 'react-icons/fi';
import { chargerLignesAchat, resumeAchat, type LigneAchat } from '../../../../utils/etatVenteCompagnie';
import { useEscapeKey } from '../../../../hooks/useEscapeKey';
import { toast } from '../../../../components/Toast/toast';
import { bornesApi, type ExportCompagnie, type Periode } from './exportsCompagnies';

const ar = (v: number) => new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 }).format(v) + ' Ar';
const dev = (v: number, d: string) => new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 2 }).format(v) + ' ' + d;
const messageErreur = (err: unknown) =>
  (err as { response?: { data?: { message?: string } } }).response?.data?.message || "Les billets émis n'ont pas pu être chargés.";

function Ligne({ label, valeur, fort = false }: { label: string; valeur: string; fort?: boolean }) {
  return (
    <div className={`flex items-center justify-between gap-3 py-1.5 ${fort ? 'border-t border-slate-200 pt-2 font-bold text-slate-900' : 'text-slate-600'}`}>
      <span>{label}</span>
      <span className="text-right font-mono">{valeur}</span>
    </div>
  );
}

export default function ApercuExportCompagnie({
  modele, periode, fournisseurId, onClose,
}: {
  modele: ExportCompagnie;
  periode: Periode;
  fournisseurId: string;
  onClose: () => void;
}) {
  useEscapeKey(true, onClose);
  const [lignes, setLignes] = useState<LigneAchat[] | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const [enCours, setEnCours] = useState(false);
  const periodeLabel = modele.periode(periode);

  useEffect(() => {
    let annule = false;
    const { dateDebut, dateFin } = bornesApi(periode);
    chargerLignesAchat(dateDebut, dateFin, fournisseurId)
      .then((ls) => { if (!annule) setLignes(ls); })
      .catch((err) => { if (!annule) setErreur(messageErreur(err)); });
    return () => { annule = true; };
  }, [periode, fournisseurId]);

  const telecharger = async () => {
    if (!lignes) return;
    setEnCours(true);
    try {
      await modele.exporter(lignes, periodeLabel);
      toast.success(`Fichier ${modele.label} téléchargé`);
      onClose();
    } catch (err) {
      console.error('Erreur export Excel :', err);
      toast.error("Le fichier Excel n'a pas pu être généré.");
    } finally {
      setEnCours(false);
    }
  };

  const r = lignes ? resumeAchat(lignes) : null;

  return (
    <div className="fixed inset-0 z-[120] flex items-center justify-center bg-slate-900/50 p-4" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`Export ${modele.label}`}
        className="w-full max-w-md rounded-2xl border border-slate-200 bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2 border-b border-slate-100 px-5 py-3.5">
          <h2 className="flex-1 text-sm font-bold text-slate-900">État de vente — {modele.label}</h2>
          <button onClick={onClose} className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100" aria-label="Fermer"><FiX size={16} /></button>
        </div>

        <div className="flex flex-col gap-3 px-5 py-4 text-sm">
          <p className="text-xs text-slate-500">
            Période : <strong className="text-slate-800">{periodeLabel}</strong> · billets émis à ces dates
          </p>

          {erreur ? (
            <p className="rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700">{erreur}</p>
          ) : !r ? (
            <p className="flex items-center justify-center gap-2 py-6 text-xs text-slate-400"><FiLoader className="animate-spin" /> Chargement des billets émis…</p>
          ) : (
            <>
              <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1 text-xs">
                <Ligne
                  label="Lignes"
                  valeur={`${r.nbLignes}${r.nbModifications ? ` dont ${r.nbModifications} modif.` : ''}`}
                />
                <Ligne label="Prix d'achat HT" valeur={ar(r.achatHT)} />
                <Ligne label="Taxes" valeur={ar(r.taxes)} />
                <Ligne
                  label="Total dû à la compagnie"
                  valeur={r.devise ? `${dev(r.achatDevise, r.devise)} / ${ar(r.achatTTC)}` : ar(r.achatTTC)}
                  fort
                />
              </div>

              <p className="flex items-start gap-2 rounded-lg bg-emerald-50 px-3 py-2 text-xs text-emerald-800">
                <FiShield size={14} className="mt-0.5 shrink-0" />
                Le fichier ne contient que les prix d'achat compagnie et les taxes. Les prix client et la marge de l'agence n'y figurent pas.
              </p>

              {r.sansNumeroBillet > 0 && (
                <p className="flex items-start gap-2 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">
                  <FiAlertTriangle size={14} className="mt-0.5 shrink-0" />
                  {r.sansNumeroBillet} ligne{r.sansNumeroBillet > 1 ? 's' : ''} sans numéro de billet : la colonne billet sera vide.
                </p>
              )}
              {r.nbLignes === 0 && (
                <p className="text-xs text-red-600">Aucun billet émis pour cette compagnie sur la période : le fichier sera vide.</p>
              )}
              <p className="text-2xs text-slate-400">Les annulations ne font pas partie de l'état de vente : les onglets remboursement restent vides.</p>
            </>
          )}
        </div>

        <div className="flex justify-end gap-2 border-t border-slate-100 px-5 py-3">
          <button onClick={onClose} className="rounded-lg px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100">Annuler</button>
          <button
            onClick={telecharger}
            disabled={enCours || !lignes}
            className="flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
          >
            {enCours ? <FiRefreshCw size={12} className="animate-spin" /> : <FiDownload size={12} />}
            Télécharger le fichier
          </button>
        </div>
      </div>
    </div>
  );
}
