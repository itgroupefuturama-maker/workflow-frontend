// Barre affichée sous une ligne MODIFICATION / ANNULATION : prix inchangé + frais (client, puis agence à part).
import type { BilletLigne, FraisAffichage } from '../../../../../../app/front_office/billetSlice';
import { fmtAriary, fmtDevise } from '../../../../../../utils/format';
import { estEmiseAffichage, fraisAgence, fraisClient, LIBELLE_FRAIS } from './utils/affichageLigne';

const puce = (f: FraisAffichage, devise: string, emise: boolean, agence = false) => (
  <span key={`${f.typeFrais}-${f.aLaChargeDe}-${f.libelle ?? ''}`}
    className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-2xs ring-1 ring-inset ${
      agence ? 'bg-amber-50 text-amber-800 ring-amber-200' : 'bg-white text-slate-700 ring-slate-200'}`}
    title={[
      f.montantAchatDevise != null && `Achat ${fmtDevise(f.montantAchatDevise)} ${devise}`,
      f.montantCommissionDevise != null && `Commission ${fmtDevise(f.montantCommissionDevise)} ${devise}${f.tauxCommission ? ` (${f.tauxCommission} %)` : ''}`,
      `Vente ${fmtDevise(f.montantVenteDevise ?? f.montantDevise)} ${devise}`,
      emise && f.montantAriaryEmission != null && `${fmtAriary(f.montantAriaryEmission)} Ar au taux d'émission`,
    ].filter(Boolean).join(' · ')}>
    <span className="font-medium">{f.libelle || LIBELLE_FRAIS[f.typeFrais] || f.typeFrais}</span>
    <span className="tabular-nums">{fmtDevise(f.montantDevise)} {devise}</span>
    <span className="text-slate-400">·</span>
    <span className="tabular-nums">{fmtAriary(f.montantAriary)} Ar</span>
    {emise && f.montantAriaryEmission != null && (
      <span className="tabular-nums text-amber-700">→ {fmtAriary(f.montantAriaryEmission)} Ar</span>
    )}
  </span>
);

export default function FraisLigne({ ligne }: { ligne: BilletLigne }) {
  const a = ligne.affichage;
  if (!a) return null;
  const devise = a.devise || ligne.devise || '';
  const emise = estEmiseAffichage(ligne);
  const client = fraisClient(ligne);
  const agence = fraisAgence(ligne);
  const origine = a.ligneOrigine?.referenceLine;

  return (
    <div className="sticky left-0 flex max-w-[calc(100vw-6rem)] flex-wrap items-center gap-x-3 gap-y-1.5 py-0.5 text-xs">
      <span className="font-medium text-slate-700">
        {a.type === 'MODIFICATION'
          ? <>Prix du billet : <span className="text-slate-900">inchangé</span>{origine && <> (repris de <span className="font-mono">{origine}</span>)</>}</>
          : <>Frais d'annulation{origine && <> de <span className="font-mono">{origine}</span></>}</>}
      </span>
      <span className="text-slate-300">|</span>
      <span className="text-slate-500">
        Taux des frais {Number(a.tauxEchange || 0).toLocaleString('fr-FR')}
        {emise && <> · émission {Number(a.tauxEchangeEmission).toLocaleString('fr-FR')}</>}
      </span>
      {client.length === 0 && agence.length === 0 ? (
        <span className="italic text-slate-400">Aucun frais</span>
      ) : (
        <>
          {client.map((f) => puce(f, devise, emise))}
          {client.length > 0 && (
            <span className="whitespace-nowrap font-semibold text-slate-900">
              = {fmtAriary(a.totalClient?.ariary)} Ar client
              {a.totalAchat && a.totalCommission && (
                <span className="font-normal text-slate-500"> (achat {fmtAriary(a.totalAchat.ariary)} + com. {fmtAriary(a.totalCommission.ariary)})</span>
              )}
              {emise && a.totalClient?.ariaryEmission != null && (
                <span className="font-normal text-amber-700"> (émission {fmtAriary(a.totalClient.ariaryEmission)} Ar)</span>
              )}
            </span>
          )}
          {agence.length > 0 && (
            <>
              <span className="text-slate-300">|</span>
              <span className="text-amber-800">Non facturés (agence) :</span>
              {agence.map((f) => puce(f, devise, emise, true))}
            </>
          )}
        </>
      )}
    </div>
  );
}
