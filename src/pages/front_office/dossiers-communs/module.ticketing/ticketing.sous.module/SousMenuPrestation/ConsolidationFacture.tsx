// « Consolider la facture » (onglet Liste billets) et suivi des envois (FRONTEND_PROMPT_CONSOLIDATION_FACTURE.md).
import { useEffect, useState } from 'react';
import { FiFileText, FiChevronDown, FiChevronRight, FiLoader } from 'react-icons/fi';
import ConfirmDialog from '../../../../../../components/ConfirmDialog';
import { toast } from '../../../../../../components/Toast/toast';
import {
  chargerConsolidations, consoliderFacture, nomAgent, totalConsolidation, type ConsolidationEnvoi,
} from '../../../../../../app/front_office/consolidationFacture';
import { fmtAriary } from '../../../../../../utils/format';

const dateHeure = (iso: string) =>
  new Date(iso).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' });

/** Bouton de l'en-tête : actif si au moins une ligne émise du dossier n'est pas encore consolidée. */
export function BoutonConsoliderFacture({
  dossierCommunId, aEnvoyer, onConsolide,
}: { dossierCommunId: string; aEnvoyer: number; onConsolide: () => void }) {
  const [confirmation, setConfirmation] = useState(false);
  const [envoi, setEnvoi] = useState(false);

  const consolider = async () => {
    if (envoi) return;
    setEnvoi(true);
    try {
      const r = await consoliderFacture(dossierCommunId);
      toast.success(
        `${r.nbLignesEnvoyees} ligne${r.nbLignesEnvoyees > 1 ? 's' : ''} envoyée${r.nbLignesEnvoyees > 1 ? 's' : ''} à Odoo${r.reference ? ` · facture ${r.reference}` : ''}`,
        'Facture consolidée',
      );
      setConfirmation(false);
    } catch (err) {
      // Tout ou rien : aucune ligne marquée, l'agent peut recommencer
      toast.error(err instanceof Error ? err.message : 'La consolidation a échoué', 'Consolidation refusée');
      setConfirmation(false);
    } finally {
      setEnvoi(false);
      onConsolide();   // recharge la liste et le suivi (succès ou erreur : l'envoi est dans le suivi)
    }
  };

  const desactive = aEnvoyer === 0 || envoi;
  return (
    <>
      <button
        type="button"
        onClick={() => setConfirmation(true)}
        disabled={desactive}
        title={aEnvoyer === 0 ? 'Aucun billet émis à consolider dans ce dossier' : 'Envoyer à Odoo les billets émis pas encore consolidés'}
        className="inline-flex h-8 items-center gap-1.5 rounded-md bg-indigo-600 px-3 text-xs font-semibold text-white transition-colors hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-40"
      >
        {envoi ? <FiLoader size={13} className="animate-spin" /> : <FiFileText size={13} />}
        {envoi ? 'Consolidation…' : 'Consolider la facture'}
        {aEnvoyer > 0 && !envoi && <span className="rounded-full bg-white/25 px-1.5 text-2xs">{aEnvoyer}</span>}
      </button>
      <ConfirmDialog
        isOpen={confirmation}
        title="Consolider la facture"
        message={`${aEnvoyer} ligne${aEnvoyer > 1 ? 's' : ''} émise${aEnvoyer > 1 ? 's' : ''} de ce dossier ${aEnvoyer > 1 ? 'seront envoyées' : 'sera envoyée'} à Odoo pour la facture consolidée (y compris les frais d'annulation et les lignes en émission directe). Les lignes déjà consolidées ne sont pas renvoyées. Continuer ?`}
        confirmLabel="Consolider"
        tone="primary"
        isLoading={envoi}
        onClose={() => !envoi && setConfirmation(false)}
        onConfirm={consolider}
      />
    </>
  );
}

const STATUT: Record<string, { texte: string; cls: string }> = {
  ENVOYE: { texte: 'Envoyée', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  ERREUR: { texte: 'Erreur', cls: 'bg-red-50 text-red-700 border-red-200' },
  EN_COURS: { texte: 'En cours', cls: 'bg-amber-50 text-amber-700 border-amber-200' },
};

/** Historique des envois du dossier (réussis ou non), du plus récent au plus ancien. */
export function SuiviConsolidations({ dossierCommunId, version }: { dossierCommunId: string; version: number }) {
  const [etat, setEtat] = useState<{ loading: boolean; erreur: string | null; envois: ConsolidationEnvoi[] }>(
    { loading: true, erreur: null, envois: [] },
  );
  const [ouvert, setOuvert] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    chargerConsolidations(dossierCommunId)
      .then((envois) => { if (!cancelled) setEtat({ loading: false, erreur: null, envois }); })
      .catch((err) => { if (!cancelled) setEtat({ loading: false, erreur: (err as Error).message, envois: [] }); });
    return () => { cancelled = true; };
  }, [dossierCommunId, version]);

  if (etat.loading || (!etat.erreur && etat.envois.length === 0)) return null;

  return (
    <section className="rounded-xl border border-slate-300 bg-white shadow-sm">
      <h3 className="flex items-center gap-2 border-b border-slate-100 px-5 py-3 text-2xs font-bold uppercase tracking-wider text-slate-500">
        <FiFileText size={12} /> Suivi des consolidations
      </h3>
      {etat.erreur ? (
        <p className="px-5 py-3 text-xs text-red-500">{etat.erreur}</p>
      ) : (
        <ul className="divide-y divide-slate-100">
          {etat.envois.map((e) => {
            const s = STATUT[e.statut] ?? { texte: e.statut, cls: 'bg-slate-100 text-slate-600 border-slate-200' };
            const estOuvert = ouvert === e.id;
            const total = totalConsolidation(e.lignes);
            return (
              <li key={e.id} className="px-5 py-2.5 text-xs">
                <button type="button" onClick={() => setOuvert(estOuvert ? null : e.id)} aria-expanded={estOuvert}
                  className="flex w-full flex-wrap items-center gap-x-3 gap-y-1 text-left">
                  {estOuvert ? <FiChevronDown size={13} className="text-slate-400" /> : <FiChevronRight size={13} className="text-slate-400" />}
                  <span className="font-medium text-slate-700">{dateHeure(e.createdAt)}</span>
                  <span className={`rounded-full border px-2 py-0.5 text-2xs font-semibold ${s.cls}`}>{s.texte}</span>
                  <span className="text-slate-600">{e.lignes.length} ligne{e.lignes.length > 1 ? 's' : ''}</span>
                  {total > 0 && <span className="tabular-nums text-slate-600">{fmtAriary(total)} Ar</span>}
                  {e.reference && <span className="font-mono font-semibold text-slate-800">Facture {e.reference}</span>}
                  <span className="ml-auto text-slate-400">par {nomAgent(e.envoyePar)}</span>
                </button>
                {e.message && <p className="mt-1 pl-6 text-red-600">{e.message}</p>}
                {estOuvert && (
                  <ul className="mt-2 flex flex-wrap gap-1.5 pl-6">
                    {e.lignes.map((l) => (
                      <li key={l.billetLigneId} className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-2xs text-slate-600">
                        {l.numeroBillet} · {l.referenceLine}
                        {l.packageGroupeId && <span className="ml-1 font-sans font-semibold text-violet-700">· package</span>}
                        {Number(l.montantArticlesAriary) > 0 && (
                          <span className="ml-1 font-sans text-violet-700" title="Services et prix total du package">+ articles {fmtAriary(l.montantArticlesAriary)} Ar</span>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
