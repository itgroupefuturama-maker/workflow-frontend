// Détail d'une annulation : pénalité et commission saisies dans la fenêtre « Annuler », avec le taux de change.
// Source : ligne de frais d'annulation (statusLigne = ANNULATION, ex. A_20) rattachée à la ligne annulée (origineLine).

import { useState } from 'react';
import { createPortal } from 'react-dom';
import { useSelector } from 'react-redux';
import { FiX } from 'react-icons/fi';
import type { RootState } from '../../../../../../app/store';
import type { BilletLigne } from '../../../../../../app/front_office/billetSlice';
import { fmtAriary, fmtDevise } from '../../../../../../utils/format';
import { useEscapeKey } from '../../../../../../hooks/useEscapeKey';

const num = (v: unknown) => { const n = Number(v); return Number.isFinite(n) ? n : 0; };

function DetailAnnulation({ frais, origineRef, onClose }: { frais: BilletLigne; origineRef?: string; onClose: () => void }) {
  useEscapeKey(true, onClose);
  const raisons = useSelector((s: RootState) => s.raisonAnnulation?.items ?? []);
  const f = frais as BilletLigne & Record<string, unknown>;
  const devise = (f.devise as string) || '';
  const taux = num(f.resaTauxEchange);
  const raisonId = (f.rasionAnnulationId ?? f.raisonAnnulationId) as string | undefined;
  const raison = raisons.find((r) => r.id === raisonId)?.libelle;

  // Source prioritaire : affichage.frais (ce qui est envoyé à Odoo) ; repli sur les champs de prix de la ligne
  const aff = frais.affichage;
  const fraisAff = (t: string) => aff?.frais?.find((x) => x.typeFrais === t);
  const emise = Number(aff?.tauxEchangeEmission) > 0;
  // Ligne d'annulation : une seule ligne PENALITE (achat = pénalité compagnie, commission, vente = pénalité client).
  // Anciennes réponses : PENALITE (montant) + COMMISSION séparée.
  const pen = fraisAff('PENALITE');
  const penCieDev = aff ? num(pen?.montantAchatDevise ?? pen?.montantDevise) : num(f.puResaMontantPenaliteCompagnieDevise ?? f.puResaPenaliteCompagnieDevise);
  const penCieAr = aff ? num(pen?.montantAchatAriary ?? pen?.montantAriary) : num(f.puResaMontantPenaliteCompagnieAriary ?? f.puResaPenaliteCompagnieAriary);
  const penCliDev = num(f.puResaMontantPenaliteClientDevise ?? f.puResaPenaliteClientDevise);
  const penCliAr = num(f.puResaMontantPenaliteClientAriary ?? f.puResaPenaliteClientAriary);
  // Commission = somme des frais COMMISSION (« Commission gagnée », « Commission sur la pénalité »)
  // + commission éventuelle portée par la pénalité (anciennes réponses)
  const comDe = (x: { typeFrais: string; montantCommissionDevise?: number; montantDevise: number }) =>
    num(x.montantCommissionDevise ?? (x.typeFrais === 'COMMISSION' ? x.montantDevise : 0));
  const comAriaryDe = (x: { typeFrais: string; montantCommissionAriary?: number; montantAriary: number }) =>
    num(x.montantCommissionAriary ?? (x.typeFrais === 'COMMISSION' ? x.montantAriary : 0));
  const comDev = aff ? num(aff.totalCommission?.devise ?? (aff.frais ?? []).reduce((t, x) => t + comDe(x), 0)) : num(f.resaCommissionEnDevise);
  const comAr = aff ? num(aff.totalCommission?.ariary ?? (aff.frais ?? []).reduce((t, x) => t + comAriaryDe(x), 0)) : num(f.resaCommissionEnAriary);

  // Règle métier (20/11) : commission = commission appliquée de l'en-tête × pénalité, calculée dans la fenêtre
  // d'annulation et envoyée telle quelle. Le client paie la pénalité + cette commission.
  // Avec `affichage` : une ligne par frais (Pénalité, Commission gagnée, Commission sur la pénalité) + total
  const lignesBackend = (aff?.frais ?? []).map((x) => ({
    label: x.libelle || (x.typeFrais === 'PENALITE' ? 'Pénalité' : x.typeFrais === 'COMMISSION' ? 'Commission' : x.typeFrais),
    aide: x.typeFrais === 'PENALITE' ? 'achat compagnie' : '',
    achat: num(x.montantAchatDevise ?? (x.typeFrais === 'PENALITE' ? x.montantDevise : 0)),
    commission: comDe(x),
    dev: num(x.montantVenteDevise ?? x.montantDevise),
    ar: num(x.montantVenteAriary ?? x.montantAriary),
    em: x.montantVenteAriaryEmission ?? x.montantAriaryEmission,
    fort: false,
  }));
  const lignes = aff ? [
    ...lignesBackend,
    {
      label: 'Total à facturer au client', aide: 'pénalité + commissions',
      achat: num(aff.totalAchat?.devise ?? penCieDev), commission: comDev,
      dev: num(aff.totalClient?.devise), ar: num(aff.totalClient?.ariary), em: aff.totalClient?.ariaryEmission, fort: true,
    },
  ] : [
    { label: 'Pénalité compagnie', aide: 'achat', achat: penCieDev, commission: 0, dev: penCieDev, ar: penCieAr, em: null, fort: false },
    { label: 'Commission', aide: '', achat: 0, commission: comDev, dev: comDev, ar: comAr, em: null, fort: false },
    { label: 'Total à facturer au client', aide: 'pénalité + commission', achat: penCieDev, commission: comDev, dev: penCieDev + comDev, ar: penCieAr + comAr, em: null, fort: true },
  ];
  // Écart (données sans `affichage`) : le montant client enregistré ≠ pénalité + commission envoyée
  const ecartBackend = !aff && penCliAr > 0 && Math.abs(penCliAr - (penCieAr + comAr)) > 1;

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-900/40 p-4" onClick={onClose}>
      <div className="w-full max-w-2xl overflow-hidden rounded-xl bg-white text-left shadow-xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <div>
            <h3 className="text-base font-semibold text-slate-900">Annulation{origineRef ? ` de la ligne ${origineRef}` : ''}</h3>
            <p className="text-xs text-slate-500">
              Valeurs saisies à l'annulation{f.referenceLine ? ` · ligne de frais ${f.referenceLine}` : ''}.
            </p>
          </div>
          <button type="button" onClick={onClose} aria-label="Fermer" className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-800">
            <FiX size={18} />
          </button>
        </div>

        <div className="space-y-4 px-5 py-4">
          <dl className="grid grid-cols-[130px_1fr] gap-x-3 gap-y-1.5 text-tableau">
            <dt className="text-slate-500">Taux de change</dt>
            <dd className="font-semibold tabular-nums text-slate-900">{taux ? `${taux.toLocaleString('fr-FR')} Ar / ${devise || 'devise'}` : '—'}</dd>
            {raison && (<><dt className="text-slate-500">Raison</dt><dd className="text-slate-800">{raison}</dd></>)}
            {f.conditionAnnul ? (<><dt className="text-slate-500">Condition</dt><dd className="text-slate-800">{String(f.conditionAnnul)}</dd></>) : null}
          </dl>

          <table className="w-full border-separate border-spacing-0 text-tableau">
            <thead>
              <tr>
                {['', 'Achat', 'Commission', `Vente${devise ? ` (${devise})` : ''}`, 'Vente Ar', ...(emise ? ['Ar émission'] : [])].map((h, i) => (
                  <th key={i} className={`border-b border-slate-200 px-2 py-1.5 text-2xs font-semibold text-slate-500 ${i ? 'text-right' : 'text-left'}`}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {lignes.map((l) => (
                <tr key={l.label} className="[&>td]:border-b [&>td]:border-slate-100">
                  <td className="px-2 py-2">
                    <span className={l.fort ? 'font-semibold text-slate-900' : 'text-slate-800'}>{l.label}</span>
                    <span className="ml-1.5 text-2xs text-slate-400">{l.aide}</span>
                  </td>
                  <td className={`px-2 py-2 text-right tabular-nums ${l.fort ? 'font-semibold text-slate-900' : 'text-slate-700'}`}>{l.achat ? fmtDevise(l.achat) : '—'}</td>
                  <td className={`px-2 py-2 text-right tabular-nums ${l.fort ? 'font-semibold text-slate-900' : 'text-slate-700'}`}>{l.commission ? fmtDevise(l.commission) : '—'}</td>
                  <td className={`px-2 py-2 text-right tabular-nums ${l.fort ? 'font-semibold text-slate-900' : 'text-slate-700'}`}>{l.dev ? fmtDevise(l.dev) : '—'}</td>
                  <td className={`px-2 py-2 text-right tabular-nums ${l.fort ? 'font-semibold text-slate-900' : 'text-slate-700'}`}>{l.ar ? fmtAriary(l.ar) : '—'}</td>
                  {emise && (
                    <td className={`px-2 py-2 text-right tabular-nums ${l.fort ? 'font-semibold text-amber-800' : 'text-amber-700'}`}>{l.em ? fmtAriary(l.em) : '—'}</td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
          {taux > 0 && (
            <p className="text-2xs text-slate-400">
              Montants en ariary = montant en devise × {taux.toLocaleString('fr-FR')}
              {emise && <> · à l'émission × {Number(aff?.tauxEchangeEmission).toLocaleString('fr-FR')}</>}.
            </p>
          )}
          {ecartBackend && (
            <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2.5 text-xs text-amber-800">
              Le montant enregistré pour le client est de <span className="font-semibold">{fmtAriary(penCliAr)} Ar</span> ({fmtDevise(penCliDev)} {devise}) :
              au lieu de pénalité + commission ({fmtAriary(penCieAr + comAr)} Ar). Voir BACKEND_ANNULATION_COMMISSION.md.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

/**
 * Pastille « Annulation » : sur la ligne annulée (si elle a une ligne de frais) et sur la ligne de frais elle-même.
 * Rien si aucune pénalité ni commission n'a été saisie.
 */
export default function AnnulationLigne({ frais, origineRef, surLigneFrais = false }: {
  frais?: BilletLigne | null; origineRef?: string; surLigneFrais?: boolean;
}) {
  const [ouvert, setOuvert] = useState(false);
  if (!frais) return null;
  const f = frais as BilletLigne & Record<string, unknown>;
  const aff = frais.affichage;
  const penF = aff?.frais?.find((x) => x.typeFrais === 'PENALITE');
  const penAr = aff ? num(penF?.montantAchatAriary ?? penF?.montantAriary) : num(f.puResaMontantPenaliteCompagnieAriary ?? f.puResaPenaliteCompagnieAriary);
  const comAr = aff
    ? num(aff.totalCommission?.ariary ?? (aff.frais ?? []).reduce((t, x) => t + num(x.montantCommissionAriary ?? (x.typeFrais === 'COMMISSION' ? x.montantAriary : 0)), 0))
    : num(f.resaCommissionEnAriary);
  if (!penAr && !comAr) return null;

  return (
    <>
      <button type="button" onClick={(e) => { e.stopPropagation(); setOuvert(true); }}
        title="Voir la pénalité, la commission et le taux de change saisis à l'annulation"
        className="mt-1 inline-flex items-center gap-1 whitespace-nowrap rounded-full bg-orange-50 px-2 py-0.5 text-2xs font-semibold text-orange-700 ring-1 ring-inset ring-orange-200 hover:bg-orange-100">
        {surLigneFrais ? `Frais d'annulation${origineRef ? ` de ${origineRef}` : ''}` : 'Annulée avec frais'}
        <span className="font-normal">· {[penAr && `pén. ${fmtAriary(penAr)}`, comAr && `com. ${fmtAriary(comAr)}`].filter(Boolean).join(' + ')} Ar</span>
      </button>
      {/* Rendu dans <body> : la ligne du tableau peut être grisée (opacity) et l'en-tête est collant */}
      {ouvert && createPortal(<DetailAnnulation frais={frais} origineRef={origineRef} onClose={() => setOuvert(false)} />, document.body)}
    </>
  );
}
