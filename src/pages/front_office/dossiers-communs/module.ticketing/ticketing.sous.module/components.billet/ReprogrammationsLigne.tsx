// Détail des modifications (reprogrammations) d'une ligne billet : avant / après et frais saisis
// (Commission, Frais de service, Pénalité, Surclassement) avec « à la charge de ».
// Source : billetLigne.reprogrammations[] (renvoyé par GET /billet/entete/:devisId/devis).

import { useState } from 'react';
import { createPortal } from 'react-dom';
import { FiX } from 'react-icons/fi';
import type { AffichageLigne, BilletLigneReprogrammation, TypeFraisReprogrammation } from '../../../../../../app/front_office/billetSlice';
import { fmtAriary, fmtDevise } from '../../../../../../utils/format';
import { useEscapeKey } from '../../../../../../hooks/useEscapeKey';
import { LIBELLE_CLASSE_VOL } from '../../../../../../app/front_office/classeVol';

const LIBELLE_FRAIS: Record<TypeFraisReprogrammation, string> = {
  HAUSSE_BILLET: 'Hausse du prix du billet',
  COMMISSION: 'Commission',
  SERVICE: 'Frais de service',
  PENALITE: 'Pénalité',
  SURCLASSEMENT: 'Surclassement',
};
const LIBELLE_CLASSE: Record<string, string> = LIBELLE_CLASSE_VOL;

const num = (v: unknown) => { const n = Number(v); return Number.isFinite(n) ? n : 0; };
const dateHeure = (d?: string | null) =>
  d ? new Date(d).toLocaleString('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—';
const classe = (c?: string | null) => (c ? LIBELLE_CLASSE[c] ?? c : '—');

const totalFraisAr = (reps: BilletLigneReprogrammation[]) =>
  reps.reduce((s, r) => s + (r.frais ?? []).reduce((t, f) => t + num(f.montantAriary), 0), 0);

function DetailModal({ reprogrammations, referenceLine, affichage, onClose }: {
  reprogrammations: BilletLigneReprogrammation[]; referenceLine?: string; affichage?: AffichageLigne | null; onClose: () => void;
}) {
  const emise = Number(affichage?.tauxEchangeEmission) > 0;
  const fraisAff = (typeFrais: string, charge: string) =>
    affichage?.frais?.find((x) => x.typeFrais === typeFrais && x.aLaChargeDe === charge);
  const montantEmission = (typeFrais: string, charge: string) => fraisAff(typeFrais, charge)?.montantAriaryEmission;
  // Achat / commission / vente : fournis par `affichage` (FRONTEND_PROMPT_FRAIS_MODIFICATION_ACHAT_VENTE.md)
  const avecDetail = !!affichage?.frais?.some((x) => x.montantAchatDevise != null);
  useEscapeKey(true, onClose);
  const triees = [...reprogrammations].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-900/40 p-4" onClick={onClose}>
      <div className="flex max-h-[85vh] w-full max-w-2xl flex-col overflow-hidden rounded-xl bg-white text-left shadow-xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <div>
            <h3 className="text-base font-semibold text-slate-900">Modifications de la ligne {referenceLine}</h3>
            <p className="text-xs text-slate-500">Changements et frais saisis lors de chaque modification.</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Fermer" className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-800">
            <FiX size={18} />
          </button>
        </div>

        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-5 py-4">
          {triees.map((r) => {
            const frais = r.frais ?? [];
            // Totaux : ceux du backend (prix de vente client, achat agence) quand `affichage` est présent
            const client = affichage?.totalClient ? num(affichage.totalClient.ariary)
              : frais.filter((f) => f.aLaChargeDe === 'CLIENT').reduce((s, f) => s + num(f.montantAriary), 0);
            const agence = frais.filter((f) => f.aLaChargeDe === 'AGENCE')
              .reduce((s, f) => s + num(fraisAff(f.typeFrais, f.aLaChargeDe)?.montantAchatAriary ?? f.montantAriary), 0);
            const changements = [
              r.ancienneClasse !== r.nouvelleClasse && { label: 'Classe', avant: classe(r.ancienneClasse), apres: classe(r.nouvelleClasse) },
              r.ancienneDateHeureDepart !== r.nouvelleDateHeureDepart && { label: 'Départ', avant: dateHeure(r.ancienneDateHeureDepart), apres: dateHeure(r.nouvelleDateHeureDepart) },
              r.ancienneDateHeureArrive !== r.nouvelleDateHeureArrive && { label: 'Arrivée', avant: dateHeure(r.ancienneDateHeureArrive), apres: dateHeure(r.nouvelleDateHeureArrive) },
            ].filter(Boolean) as { label: string; avant: string; apres: string }[];
            const auteur = [r.createdBy?.prenom, r.createdBy?.nom].filter(Boolean).join(' ');

            return (
              <section key={r.id} className="rounded-lg border border-slate-200">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 bg-slate-50 px-4 py-2.5">
                  <p className="text-tableau font-semibold text-slate-900">
                    Modification du {dateHeure(r.createdAt)}
                    {auteur && <span className="font-normal text-slate-500"> · {auteur}</span>}
                  </p>
                  <p className="text-xs text-slate-500">
                    {r.devise} · taux {Number(r.tauxEchange || 0).toLocaleString('fr-FR')}
                    {r.raisonAnnulation?.libelle && <> · {r.raisonAnnulation.libelle}</>}
                  </p>
                </div>

                <div className="space-y-3 px-4 py-3">
                  {changements.length > 0 ? (
                    <dl className="grid grid-cols-[80px_1fr] gap-x-3 gap-y-1 text-tableau">
                      {changements.map((c) => (
                        <div key={c.label} className="contents">
                          <dt className="text-slate-500">{c.label}</dt>
                          <dd>
                            <span className="text-slate-400 line-through">{c.avant}</span>
                            <span className="mx-1.5 text-slate-400">→</span>
                            <span className="font-medium text-slate-900">{c.apres}</span>
                          </dd>
                        </div>
                      ))}
                    </dl>
                  ) : (
                    <p className="text-xs text-slate-400">Ni la classe ni les dates n'ont changé.</p>
                  )}

                  {frais.length === 0 ? (
                    <p className="text-xs text-slate-400">Aucun frais : modification sans frais.</p>
                  ) : (
                    <table className="w-full border-separate border-spacing-0 text-tableau">
                      <thead>
                        <tr>
                          {['Frais', ...(avecDetail ? ['Achat', 'Commission'] : []), 'Vente', 'Vente Ar', ...(emise ? ['Ariary émission'] : []), 'À la charge de'].map((h, i, arr) => (
                            <th key={h} className={`border-b border-slate-200 px-2 py-1.5 text-2xs font-semibold text-slate-500 ${i > 0 && i < arr.length - 1 ? 'text-right' : 'text-left'}`}>{h}</th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {frais.map((f) => {
                          const d = fraisAff(f.typeFrais, f.aLaChargeDe);
                          return (
                          <tr key={f.id} className="[&>td]:border-b [&>td]:border-slate-100">
                            <td className="px-2 py-1.5 text-slate-800">{LIBELLE_FRAIS[f.typeFrais] ?? f.typeFrais}</td>
                            {avecDetail && (
                              <>
                                <td className="px-2 py-1.5 text-right tabular-nums text-slate-700">{d?.montantAchatDevise != null ? fmtDevise(num(d.montantAchatDevise), r.devise) : '—'}</td>
                                <td className="px-2 py-1.5 text-right tabular-nums text-slate-700">
                                  {d?.montantCommissionDevise ? <>{fmtDevise(num(d.montantCommissionDevise), r.devise)}{d.tauxCommission ? <span className="ml-1 text-2xs text-slate-400">{d.tauxCommission} %</span> : null}</> : '—'}
                                </td>
                              </>
                            )}
                            <td className="px-2 py-1.5 text-right tabular-nums font-medium text-slate-900">{fmtDevise(num(d?.montantVenteDevise ?? d?.montantDevise ?? f.montantDevise), r.devise)}</td>
                            <td className="px-2 py-1.5 text-right tabular-nums text-slate-700">{fmtAriary(num(d?.montantVenteAriary ?? d?.montantAriary ?? f.montantAriary))}</td>
                            {emise && (
                              <td className="px-2 py-1.5 text-right tabular-nums text-amber-700">
                                {montantEmission(f.typeFrais, f.aLaChargeDe) != null ? fmtAriary(montantEmission(f.typeFrais, f.aLaChargeDe)) : '—'}
                              </td>
                            )}
                            <td className="px-2 py-1.5">
                              <span className={`inline-flex rounded-full px-2 py-0.5 text-2xs font-medium ring-1 ring-inset ${
                                f.aLaChargeDe === 'CLIENT' ? 'bg-indigo-50 text-indigo-700 ring-indigo-200' : 'bg-amber-50 text-amber-700 ring-amber-200'}`}>
                                {f.aLaChargeDe === 'CLIENT' ? 'Client' : 'Agence'}
                              </span>
                            </td>
                          </tr>
                          );
                        })}
                      </tbody>
                      <tfoot>
                        <tr>
                          <td colSpan={(emise ? 5 : 4) + (avecDetail ? 2 : 0)} className="px-2 pt-2 text-right text-xs text-slate-600">
                            À la charge du client : <span className="font-semibold tabular-nums text-slate-900">{fmtAriary(client)} Ar</span>
                            <span className="mx-2 text-slate-300">·</span>
                            À la charge de l'agence : <span className="font-semibold tabular-nums text-slate-900">{fmtAriary(agence)} Ar</span>
                          </td>
                        </tr>
                      </tfoot>
                    </table>
                  )}
                </div>
              </section>
            );
          })}
        </div>
      </div>
    </div>
  );
}

/** Pastille « Modifiée » (avec le total des frais) ; ouvre le détail au clic. Rien si la ligne n'a pas été modifiée. */
export default function ReprogrammationsLigne({ reprogrammations, referenceLine, affichage }: {
  reprogrammations?: BilletLigneReprogrammation[] | null; referenceLine?: string; affichage?: AffichageLigne | null;
}) {
  const [ouvert, setOuvert] = useState(false);
  const reps = reprogrammations ?? [];
  if (reps.length === 0) return null;
  const total = totalFraisAr(reps);

  return (
    <>
      <button type="button" onClick={(e) => { e.stopPropagation(); setOuvert(true); }}
        title="Voir les changements et les frais de la modification"
        className="mt-1 inline-flex items-center gap-1 whitespace-nowrap rounded-full bg-violet-50 px-2 py-0.5 text-2xs font-semibold text-violet-700 ring-1 ring-inset ring-violet-200 hover:bg-violet-100">
        Modifiée{reps.length > 1 ? ` ×${reps.length}` : ''}
        {total > 0 && <span className="font-normal">· frais {fmtAriary(total)} Ar</span>}
      </button>
      {/* Rendu dans <body> : la ligne du tableau peut être grisée (opacity) et l'en-tête est collant */}
      {ouvert && createPortal(<DetailModal reprogrammations={reps} referenceLine={referenceLine} affichage={affichage} onClose={() => setOuvert(false)} />, document.body)}
    </>
  );
}
