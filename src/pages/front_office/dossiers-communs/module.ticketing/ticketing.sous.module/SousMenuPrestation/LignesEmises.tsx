// Onglet Émission du dossier (flux 10/12 §7) : lignes transformées en émission (à émettre, en attente d'Odoo, émises),
// regroupées sous leur réservation. Même présentation que l'onglet Réservation (22/12) : chaque réservation est ouverte
// d'office (repliable), ses lignes en vue simple avec leurs actions (saisie des billets, modifier, annuler) et
// « Tous les détails » ; « Émettre » sur l'entête (fenêtre de validation, achat à Odoo). Réservation repliée : résumé.
// Plus de consolidation (abandonnée le 10/12) : la facture vient d'Odoo, une par émission (demande back du 10/12).
import { Fragment, useCallback, useEffect, useState } from 'react';
import { FiChevronDown, FiChevronRight, FiHash, FiRefreshCw, FiSend } from 'react-icons/fi';
import { Building2, FileText, Receipt, Repeat } from 'lucide-react';
import { chargerLignesEmises, type Facture, type LigneEmise } from '../../../../../../app/front_office/billetSlice';
import { CLASSES_TON, libelleFacture, libelleLigne } from '../components.billet/utils/billetStatuts';
import { urlFichier } from '../../../../../../service/env';
import Billet from '../Billet';
import { onBilletStatut } from '../../../../../../service/notifications';
import { messageErreurApi } from '../../../../../../components/modals/commissionEntete';
import SkeletonTableRows from '../../../../../../components/ui/SkeletonTableRows';

const nomPassager = (b: LigneEmise['billet'][number]) =>
  `${b.clientbeneficiaireInfo?.prenom ?? ''} ${b.clientbeneficiaireInfo?.nom ?? ''}`.trim() || '—';

const COLONNES = ['', 'Réservation / ligne', 'Compagnie', 'Vol', 'N° résa · billets', 'Facture', 'État', 'Actions'];

const COMPTEURS: { etape: string; libelle: string; cls: string }[] = [
  { etape: 'A_EMETTRE', libelle: 'à émettre', cls: 'bg-violet-50 text-violet-700 ring-violet-200' },
  { etape: 'EMISSION_EN_ATTENTE', libelle: "attente d'Odoo", cls: 'bg-amber-50 text-amber-700 ring-amber-200' },
  { etape: 'EMISE', libelle: 'émises', cls: 'bg-emerald-50 text-emerald-700 ring-emerald-200' },
];

const montant = (v?: number | null, devise?: string | null) =>
  v == null ? null : `${Number(v).toLocaleString('fr-FR')} ${devise === 'MGA' || !devise ? 'Ar' : devise}`;

export default function LignesEmises({ dossierCommunId }: { dossierCommunId: string }) {
  const [lignes, setLignes] = useState<LigneEmise[]>([]);
  /** Factures et avoirs Odoo du dossier : une facture par clic « Émettre » (2026-12-10_FACTURE_PAR_EMISSION_REPONSE) */
  const [factures, setFactures] = useState<Facture[]>([]);
  const [chargement, setChargement] = useState(true);
  const [erreur, setErreur] = useState<string | null>(null);
  /** Réservations repliées (résumé par facture) : toutes sont ouvertes d'office (22/12) */
  const [repliees, setRepliees] = useState<Set<string>>(new Set());

  const charger = useCallback(async (discret = false) => {
    if (!dossierCommunId) return;
    if (!discret) setChargement(true);
    try {
      const res = await chargerLignesEmises(dossierCommunId);
      setLignes(res.lignes);
      setFactures(res.factures);
      setErreur(null);
    } catch (err) {
      setErreur(messageErreurApi(err, 'Les lignes émises n’ont pas pu être chargées'));
    } finally {
      setChargement(false);
    }
  }, [dossierCommunId]);

  useEffect(() => { void charger(); }, [charger]);
  useEffect(() => onBilletStatut(() => { void charger(true); }), [charger]);

  const basculer = (id: string) => {
    const replier = !repliees.has(id);
    setRepliees((prev) => {
      const n = new Set(prev);
      if (replier) n.add(id); else n.delete(id);
      return n;
    });
    if (replier) void charger(true);
  };

  // Regroupement par réservation (en-tête), comme dans l'onglet Réservation
  const sections = (() => {
    const parId = new Map<string, { libelle: string; lignes: LigneEmise[] }>();
    lignes.forEach((l) => {
      const cle = l.billetEntete?.id ?? 'inconnue';
      const sec = parId.get(cle) ?? { libelle: l.billetEntete?.numeroBillet ?? 'Réservation', lignes: [] };
      sec.lignes.push(l);
      parId.set(cle, sec);
    });
    return [...parId.entries()];
  })();

  // Dans une réservation : les lignes groupées par facture (la facture une seule fois, en tête de son groupe),
  // puis celles pas encore facturées
  type Element = { type: 'facture'; facture: Facture | null; avoirs: Facture[]; nb: number; cle: string } | { type: 'ligne'; ligne: LigneEmise };
  const elementsSection = (ls: LigneEmise[]): Element[] => {
    const parFacture = new Map<string, LigneEmise[]>();
    const sansFacture: LigneEmise[] = [];
    ls.forEach((l) => {
      if (l.facture?.id) parFacture.set(l.facture.id, [...(parFacture.get(l.facture.id) ?? []), l]);
      else sansFacture.push(l);
    });
    if (parFacture.size === 0) return ls.map((ligne) => ({ type: 'ligne', ligne }));
    const ordre = [...parFacture.keys()].sort((a, b) =>
      factures.findIndex((f) => f.id === a) - factures.findIndex((f) => f.id === b));
    const out: Element[] = [];
    ordre.forEach((id) => {
      const groupe = parFacture.get(id)!;
      const ids = new Set(groupe.map((l) => l.id));
      const avoirs = factures.filter((f) => f.type === 'AVOIR' && f.billetLigneIds.some((x) => ids.has(x)));
      out.push({ type: 'facture', facture: factures.find((f) => f.id === id) ?? null, avoirs, nb: groupe.length, cle: id });
      groupe.forEach((ligne) => out.push({ type: 'ligne', ligne }));
    });
    if (sansFacture.length) {
      out.push({ type: 'facture', facture: null, avoirs: [], nb: sansFacture.length, cle: 'sans-facture' });
      sansFacture.forEach((ligne) => out.push({ type: 'ligne', ligne }));
    }
    return out;
  };

  const pastilleFacture = (f: Facture) => {
    const lib = libelleFacture(f)!;
    const total = montant(f.montantTotal, f.devise);
    const regle = f.statut === 'PARTIELLEMENT_REGLEE' ? montant(f.montantRegle, f.devise) : null;
    return (
      <span key={f.id} className="inline-flex flex-wrap items-center gap-2">
        <span className="font-mono text-xs font-semibold text-slate-900">{f.numero}</span>
        <span className={`inline-flex whitespace-nowrap rounded-full border px-2 py-0.5 text-2xs font-semibold ${CLASSES_TON[lib.ton]}`}>{lib.texte}</span>
        {f.emiseAt && <span className="text-2xs text-slate-500">le {new Date(f.emiseAt).toLocaleDateString('fr-FR')}</span>}
        {total && <span className="text-xs font-medium text-slate-700">{regle ? `${regle} réglés sur ${total}` : total}</span>}
        {f.referenceBcClient && <span className="text-2xs text-slate-400">BC {f.referenceBcClient}</span>}
        {f.urlPdf && (
          <a href={urlFichier(f.urlPdf)} target="_blank" rel="noreferrer"
            className="inline-flex h-6 items-center gap-1 rounded-md border border-slate-200 bg-white px-2 text-2xs font-medium text-slate-700 hover:bg-slate-50">
            <FileText size={11} aria-hidden="true" /> PDF
          </a>
        )}
      </span>
    );
  };

  const enTeteFacture = (el: Extract<Element, { type: 'facture' }>) => (
    <tr key={`f-${el.cle}`} className={`border-t border-slate-100 ${el.facture ? 'bg-blue-50/50' : 'bg-slate-50/60'}`}>
      <td />
      <td colSpan={COLONNES.length - 1} className="px-4 py-1.5 pl-8">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
          <Receipt size={13} className={el.facture ? 'text-blue-600' : 'text-slate-400'} aria-hidden="true" />
          {el.facture ? pastilleFacture(el.facture) : <span className="text-xs font-medium text-slate-500">Pas encore facturées</span>}
          <span className="text-2xs text-slate-400">{el.nb} ligne{el.nb > 1 ? 's' : ''}</span>
          {el.avoirs.map((a) => <span key={a.id} className="inline-flex items-center gap-2 border-l border-slate-200 pl-3">{pastilleFacture(a)}</span>)}
        </div>
      </td>
    </tr>
  );

  const ligneCompacte = (l: LigneEmise) => {
    const p = l.prospectionLigne;
    const retour = !!l.billetLigneAllerId;
    const lib = libelleLigne(l);
    const passagers = l.billet ?? [];
    return (
      <tr key={l.id} className={`border-t border-slate-100 text-xs ${retour ? 'bg-sky-50/40' : ''}`}>
        <td />
        <td className="whitespace-nowrap px-4 py-2 pl-8">
          <span className="font-mono font-semibold text-slate-800">{l.referenceLine}</span>
          <span className="ml-2 text-slate-400">{p?.numeroDosRef}</span>
          {retour && <span className="ml-2 inline-flex items-center gap-1 rounded-full bg-sky-100 px-2 py-0.5 text-2xs font-semibold text-sky-800"><Repeat size={10} aria-hidden="true" /> Retour</span>}
        </td>
        <td className="whitespace-nowrap px-4 py-2"><span className="inline-flex items-center gap-1"><Building2 size={11} className="text-slate-400" aria-hidden="true" /> {p?.fournisseur?.libelle ?? '—'}</span></td>
        <td className="whitespace-nowrap px-4 py-2">
          <span className="font-medium text-indigo-700">{p?.numeroVol ?? '—'}</span>
          <span className="ml-2 text-slate-500">{p?.itineraire ?? ''}</span>
        </td>
        <td className="px-4 py-2">
          <span className="font-mono">{l.reservation || '—'}</span>
          {passagers.length > 0 && (
            <span className="ml-2 text-slate-500" title={passagers.map((b) => `${nomPassager(b)} : ${b.numeroBillet || 'n° non saisi'}`).join('\n')}>
              {passagers.filter((b) => b.numeroBillet).length}/{passagers.length} billet{passagers.length > 1 ? 's' : ''}
            </span>
          )}
        </td>
        <td className="whitespace-nowrap px-4 py-2">
          {[l.facture, l.avoir].filter(Boolean).length ? [l.facture, l.avoir].filter(Boolean).map((f) => {
            const lf = libelleFacture(f)!;
            return <span key={f!.id} className={`mr-1 inline-flex whitespace-nowrap rounded-full border px-2 py-0.5 text-2xs font-semibold ${CLASSES_TON[lf.ton]}`}>{lf.texte}</span>;
          }) : <span className="text-slate-400">{l.etape === 'EMISE' ? 'En attente d’Odoo' : '—'}</span>}
        </td>
        <td className="px-4 py-2"><span className={`inline-flex whitespace-nowrap rounded-full border px-2 py-0.5 text-2xs font-semibold ${CLASSES_TON[lib.ton]}`}>{lib.texte}</span></td>
        <td />
      </tr>
    );
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-slate-900">Émission <span className="ml-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-sm font-medium text-slate-600">{lignes.length}</span></h2>
          <p className="text-xs text-slate-500">Sur chaque ligne : saisir les billets (Acheter), modifier ou annuler ; « Tous les détails » affiche le reste. Puis « Émettre » (validation, achat à Odoo).</p>
        </div>
        <button type="button" onClick={() => void charger()} disabled={chargement}
          className="inline-flex h-8 items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60">
          <FiRefreshCw size={12} className={chargement ? 'animate-spin' : ''} aria-hidden="true" /> Actualiser
        </button>
      </div>

      {erreur && <p className="rounded-lg border border-red-100 bg-red-50 px-4 py-3 text-sm text-red-700">{erreur}</p>}

      <div className="overflow-hidden rounded-xl border border-slate-300 bg-white shadow-sm">
        <div className="@container overflow-x-auto">
          <table className="min-w-full text-sm">
            <thead>
              <tr className="bg-slate-200">
                {COLONNES.map((h, i) => (
                  <th key={i} className="whitespace-nowrap px-4 py-3 text-left text-2xs font-bold uppercase tracking-wider text-slate-500">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {chargement && lignes.length === 0 ? (
                <SkeletonTableRows columns={COLONNES.length} />
              ) : lignes.length === 0 ? (
                <tr>
                  <td colSpan={COLONNES.length} className="px-5 py-14 text-center">
                    <FiSend className="mx-auto mb-2 text-slate-300" size={26} />
                    <p className="text-sm font-medium text-slate-500">Aucune ligne à émettre</p>
                    <p className="text-xs text-slate-400">Les lignes arrivent ici après « Transformer en émission » dans l’onglet Réservation.</p>
                  </td>
                </tr>
              ) : sections.map(([cle, sec]) => {
                const estOuverte = !repliees.has(cle);
                const nbFactures = new Set(sec.lignes.map((l) => l.facture?.id).filter(Boolean)).size;
                return (
                  <Fragment key={cle}>
                    {/* En-tête de la réservation */}
                    <tr className="border-t-2 border-slate-300 bg-slate-50">
                      <td className="w-8 pl-4">
                        <button type="button" onClick={() => basculer(cle)} aria-label={estOuverte ? 'Replier' : 'Ouvrir'} className="text-slate-500 hover:text-slate-900">
                          {estOuverte ? <FiChevronDown size={15} /> : <FiChevronRight size={15} />}
                        </button>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3">
                        <span className="inline-flex items-center gap-1.5 text-sm font-bold text-slate-900"><FiHash size={12} className="text-slate-400" /> {sec.libelle}</span>
                        <span className="ml-2 text-xs text-slate-400">{sec.lignes.length} ligne{sec.lignes.length > 1 ? 's' : ''}</span>
                      </td>
                      <td colSpan={3} className="px-4 py-3">
                        <div className="flex flex-wrap gap-1">
                          {COMPTEURS.map((c) => {
                            const nb = sec.lignes.filter((l) => l.etape === c.etape).length;
                            return nb > 0 ? <span key={c.etape} className={`rounded-full px-2 py-0.5 text-2xs font-medium ring-1 ring-inset ${c.cls}`}>{nb} {c.libelle}</span> : null;
                          })}
                        </div>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-xs text-slate-600">
                        {nbFactures > 0 ? (
                          <span className="inline-flex items-center gap-1"><Receipt size={12} className="text-blue-600" aria-hidden="true" /> {nbFactures} facture{nbFactures > 1 ? 's' : ''}</span>
                        ) : <span className="text-slate-400">—</span>}
                      </td>
                      <td />
                      <td className="whitespace-nowrap px-4 py-3">
                        <button type="button" onClick={() => basculer(cle)}
                          className={`inline-flex h-8 items-center rounded-md px-3 text-xs font-medium ${estOuverte ? 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50' : 'bg-violet-600 text-white hover:bg-violet-700'}`}>
                          {estOuverte ? 'Replier' : 'Ouvrir'}
                        </button>
                      </td>
                    </tr>

                    {/* Lignes de la réservation (résumé), groupées par facture */}
                    {!estOuverte && elementsSection(sec.lignes).map((el) => (el.type === 'facture' ? enTeteFacture(el) : ligneCompacte(el.ligne)))}

                    {/* Détail complet : billets par ligne, « Émettre », modifier / annuler */}
                    {estOuverte && (() => {
                      // Factures et avoirs de la réservation (PDF) : gardés au-dessus des lignes
                      const ids = new Set(sec.lignes.map((l) => l.id));
                      const fs = factures.filter((f) => f.billetLigneIds.some((x) => ids.has(x)));
                      return fs.length > 0 ? (
                        <tr className="border-t border-slate-100 bg-blue-50/50">
                          <td />
                          <td colSpan={COLONNES.length - 1} className="px-4 py-1.5">
                            <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                              <Receipt size={13} className="text-blue-600" aria-hidden="true" />
                              {fs.map((f, i) => <span key={f.id} className={i ? 'border-l border-slate-200 pl-3' : ''}>{pastilleFacture(f)}</span>)}
                            </div>
                          </td>
                        </tr>
                      ) : null;
                    })()}
                    {estOuverte && (
                      <tr>
                        <td colSpan={COLONNES.length} className="border-t border-slate-200 bg-white p-0">
                          <div className="sticky left-0 w-[100cqw] px-3 py-3">
                            <Billet billetEnteteId={cle} integre mode="emission" />
                          </div>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
