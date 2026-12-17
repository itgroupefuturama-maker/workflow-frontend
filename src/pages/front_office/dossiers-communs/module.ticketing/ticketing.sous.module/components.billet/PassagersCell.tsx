import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import type { BilletEntete, BilletLigne } from '../../../../../../app/front_office/billetSlice';
import { formatStatut } from '../../../../../../utils/statut';
import { AlertTriangle, ChevronDown, Clock, FileText, IdCard } from 'lucide-react';
import { urlFichier } from '../../../../../../service/env';
import { MiniaturePreuve } from '../../../../../../components/ui/Preuve';

// « Reporter » : bouton masqué en attendant la réponse du backend / métier
// (voir ANALYSE_REPORTER_BILLET.md). Le code reste en place : passer à true pour le réafficher.
const AFFICHER_REPORT = false;

// Couleur du point de statut du billet passager
const POINT_STATUT: Record<string, string> = {
  PLANIFIE: 'bg-blue-500',
  REPORTE: 'bg-amber-500',
  ANNULE: 'bg-red-500',
};

interface PassagersCellProps {
  billets: BilletLigne['billet'];
  handleReporter: (ligne: BilletLigne) => void;
  ligne: BilletLigne;
  billetEntete: BilletEntete;
}

export const PassagersCell: React.FC<PassagersCellProps> = ({ billets, handleReporter, ligne }) => {
  const [expandedIds, setExpandedIds] = useState<Set<string>>(new Set());
  const [billetAReporter, setBilletAReporter] = useState<BilletLigne['billet'][0] | null>(null);
  const [, setDateReport]   = useState('');

  const toggleExpand = (id: string) =>
    setExpandedIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });


  const ouvrirDialogue = (b: BilletLigne['billet'][0]) => {
    setBilletAReporter(b);
    setDateReport('');
  };

  const confirmerReport = () => {
    if (!billetAReporter) return;
    // `handleReporter` reporte la ligne de vol entière (reporterLigne utilise ligne.id,
    // pas l'id du billet passager) — on passe donc `ligne`, pas `billetAReporter`.
    handleReporter(ligne);
    setBilletAReporter(null);
  };

  if (!billets || billets.length === 0)
    return <span className="text-slate-400 text-xs italic">Aucun passager</span>;

  const infoReporter = billetAReporter?.clientbeneficiaireInfo;
  const nomReporter  = `${infoReporter?.prenom ?? ''} ${infoReporter?.nom ?? ''}`.trim() || 'Passager inconnu';

  return (
    <>
      {/* Liste compacte des passagers : une ligne par passager, détails à la demande */}
      <div className="min-w-[380px] divide-y divide-slate-100 rounded-md border border-slate-200 bg-white">
        {billets.map((b, idx) => {
          const info       = b.clientbeneficiaireInfo;
          const nomComplet = `${info?.prenom ?? ''} ${info?.nom ?? ''}`.trim() || 'Passager inconnu';
          const expanded   = expandedIds.has(b.id);
          const docExpire  = info?.dateValiditeDoc
            ? new Date(info.dateValiditeDoc) < new Date()
            : false;
          const peutReporter = b.statut === 'PLANIFIE';
          const aPasseport = !!info?.document;
          // Le billet agence (PDF) se génère uniquement dans la fenêtre d'achat (EmissionModal),
          // où il est joint comme e-billet : plus de génération libre depuis la liste des passagers.
          const iconBtn = 'inline-flex h-6 w-6 items-center justify-center rounded-md text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-800 disabled:cursor-not-allowed disabled:opacity-30 disabled:hover:bg-transparent';

          return (
            <div key={b.id} className="px-3 py-1">
              <div className="flex items-center gap-2.5">
                <span className="w-4 shrink-0 text-right text-2xs tabular-nums text-slate-400">{idx + 1}</span>

                {/* Nom + n° billet + statut : clic = détails du document */}
                <button
                  type="button"
                  onClick={() => toggleExpand(b.id)}
                  aria-expanded={expanded}
                  title={expanded ? 'Masquer les détails' : 'Voir le document du passager'}
                  className="group flex min-w-0 flex-1 items-center gap-2 text-left"
                >
                  <span className="flex items-center gap-1.5">
                    <span className="truncate text-tableau font-medium text-slate-800 group-hover:text-slate-950">{nomComplet}</span>
                    {docExpire && (
                      <AlertTriangle size={12} className="shrink-0 text-red-500" aria-label="Document expiré" />
                    )}
                    {!aPasseport && (
                      <span title="Fichier du document (ex. passeport) non joint" className="inline-flex shrink-0 items-center gap-0.5 rounded bg-amber-50 px-1 text-2xs font-medium text-amber-700">
                        <IdCard size={11} /> fichier manquant
                      </span>
                    )}
                    <ChevronDown size={12} className={`shrink-0 text-slate-300 transition-transform group-hover:text-slate-500 ${expanded ? 'rotate-180' : ''}`} />
                  </span>
                  <span className="flex shrink-0 items-center gap-1.5 whitespace-nowrap text-2xs text-slate-500">
                    {b.numeroBillet
                      ? <span className="font-mono text-slate-600">{b.numeroBillet}</span>
                      : <span className="italic">N° billet non saisi</span>}
                    {b.statut && (
                      <>
                        <span className="text-slate-300">·</span>
                        <span className={`h-1.5 w-1.5 rounded-full ${POINT_STATUT[b.statut] ?? 'bg-slate-400'}`} />
                        {formatStatut(b.statut)}
                      </>
                    )}
                  </span>
                </button>

                {/* Actions en icônes */}
                <div className="flex h-6 shrink-0 items-center">
                  {/* E-billet de la compagnie (fichier joint à l'achat) */}
                  {b.pjBillet && (
                    <a href={urlFichier(b.pjBillet)} target="_blank" rel="noopener noreferrer"
                      className={iconBtn} title="E-billet de la compagnie (joint à l'achat)" aria-label="E-billet de la compagnie">
                      <FileText size={15} />
                    </a>
                  )}
                  {AFFICHER_REPORT && (
                    <button type="button" className={`${iconBtn} hover:!bg-amber-50 hover:!text-amber-700`}
                      title={peutReporter ? 'Reporter le vol (toute la ligne)' : 'Report possible uniquement pour un billet « Planifié »'}
                      aria-label="Reporter"
                      disabled={!peutReporter} onClick={() => ouvrirDialogue(b)}>
                      <Clock size={15} />
                    </button>
                  )}
                </div>
              </div>

              {b.servicePreference && b.servicePreference.length > 0 && (
                <p className="mt-0.5 truncate pl-[26px] text-2xs text-slate-500" title={b.servicePreference.join(', ')}>
                  Préférences : {b.servicePreference.join(', ')}
                </p>
              )}

              {expanded && (
                <dl className="mt-2 grid grid-cols-3 gap-x-4 gap-y-1.5 pl-[26px] text-2xs">
                  {/* Document : type + fichier joint (ex. « Fichier : Passeport ») */}
                  <div className="min-w-0">
                    <dt className="text-slate-400">Document</dt>
                    <dd className="truncate text-slate-700">{info?.typeDoc ? formatStatut(info.typeDoc) : '—'}</dd>
                    <dd className="truncate">
                      {info?.document ? (
                        <a href={urlFichier(info.document)} target="_blank" rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-blue-600 hover:underline"
                          title="Ouvrir le fichier du document">
                          <FileText size={11} className="shrink-0" />
                          Fichier : {info?.typeDoc ? formatStatut(info.typeDoc) : 'document'}
                        </a>
                      ) : (
                        <span className="text-amber-700">Aucun fichier joint</span>
                      )}
                    </dd>
                  </div>
                  {[
                    { label: 'Référence', value: info?.referenceDoc, cls: 'font-mono' },
                    {
                      label: 'Validité',
                      value: info?.dateValiditeDoc ? new Date(info.dateValiditeDoc).toLocaleDateString('fr-FR') : null,
                      cls: docExpire ? 'text-red-600 font-semibold' : '',
                    },
                    { label: 'Nationalité', value: info?.nationalite },
                    { label: 'Type', value: info?.clientType },
                    { label: 'Téléphone', value: info?.tel, cls: 'font-mono' },
                  ].map(({ label, value, cls }) => (
                    <div key={label} className="min-w-0">
                      <dt className="text-slate-400">{label}</dt>
                      <dd className={`truncate text-slate-700 ${cls ?? ''}`}>{value || '—'}</dd>
                    </div>
                  ))}
                  <div className="min-w-0">
                    <dt className="text-slate-400">E-billet compagnie</dt>
                    <dd className="mt-0.5"><MiniaturePreuve chemin={b.pjBillet} libelle="E-billet de la compagnie" taille="sm" /></dd>
                  </div>
                </dl>
              )}
            </div>
          );
        })}
      </div>

      {/* ── Dialogue de confirmation Reporter ── */}
      {billetAReporter && createPortal(
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40"
          onClick={() => setBilletAReporter(null)}
        >
          <div
            className="bg-white rounded-2xl w-full max-w-sm mx-4 overflow-hidden"
            onClick={e => e.stopPropagation()}
          >
            {/* Header */}
            <div className="flex items-start gap-3 px-5 pt-5 pb-4">
              <div className="w-9 h-9 rounded-full bg-amber-100 flex items-center justify-center shrink-0">
                <svg className="w-5 h-5 text-amber-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                    d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
              </div>
              <div className="flex-1 min-w-0">
                <h3 className="text-base font-semibold text-slate-800">Reporter le billet</h3>
                <p className="text-xs text-slate-500 mt-0.5 truncate">
                  {nomReporter}
                  {billetAReporter.numeroBillet && (
                    <span className="ml-1.5 font-mono text-2xs bg-slate-100 text-slate-600 px-1.5 py-0.5 rounded">
                      {billetAReporter.numeroBillet}
                    </span>
                  )}
                </p>
              </div>
              <button onClick={() => setBilletAReporter(null)}
                className="text-slate-400 hover:text-slate-600 transition-colors">
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            {/* Avertissement */}
            <div className="mx-5 mb-5 flex items-start gap-2 bg-amber-50 border border-amber-200 rounded-xl px-3.5 py-3">
              <svg className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                  d="M12 9v2m0 4h.01M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z" />
              </svg>
              <p className="text-2xs text-amber-700 leading-relaxed">
                Le report s'applique à <strong>toute la ligne de vol</strong>
                {billets.length > 1 ? ` (${billets.length} passagers)` : ''}, pas seulement à ce passager.
                Cette action est irréversible.
              </p>
            </div>

            {/* Actions */}
            <div className="flex gap-2.5 px-5 pb-5">
              <button onClick={() => setBilletAReporter(null)}
                className="flex-1 px-4 py-2.5 rounded-xl border border-slate-200
                          text-tableau font-medium text-slate-600 hover:bg-slate-50 transition-colors">
                Annuler
              </button>
              <button
                onClick={confirmerReport}
                className="flex-1 px-4 py-2.5 rounded-xl text-tableau font-semibold text-white
                          bg-amber-500 hover:bg-amber-600 active:scale-[0.98] transition-all"
              >
                Confirmer
              </button>
            </div>
          </div>
        </div>
      , document.body)}

    </>
  );
};
