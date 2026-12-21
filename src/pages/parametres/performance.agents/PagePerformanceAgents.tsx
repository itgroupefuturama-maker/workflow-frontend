// Performance des agents (ticketing) — section Administration (/parametre, réservée ADMIN) — 2026-12-21_PERFORMANCE_AGENTS.md.
// Une vente compte au responsable ticketing du dossier ; seules les lignes émises comptent (date d'émission) ;
// CA = prix client TTC (Ar) ; une ligne est signalée quand la commission appliquée est 5 points ou plus sous la
// proposée (grille de commission).
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { FiAlertTriangle, FiDownload, FiRefreshCw, FiUsers, FiX } from 'react-icons/fi';
import { PageAdmin, TableauAdmin, BoutonAdmin, MessageAdmin, type ColonneAdmin } from '../../../components/admin';
import { useEstAdmin } from '../../../hooks/useEstAdmin';
import { fmtAriary, fmtNombre, VIDE } from '../../../utils/format';
import {
  SEUIL_ECART_DEFAUT, SANS_RESPONSABLE, bornesMois, fetchLignesAgent, fetchPerformanceAgents, niveauEcart, nomAgent,
  tauxConversion, type FiltresPerformance, type LigneAgent, type LignesAgentResultat, type PerformanceAgent,
  type PerformanceAgentsResultat,
} from '../../../app/front_office/parametre_dashboard/performanceAgents';
import { exportPerformanceAgentsExcel } from './exportPerformanceAgentsExcel';

const champCls = 'h-9 rounded-lg border border-slate-300 bg-white px-2.5 text-sm text-slate-700 focus:border-marine/50 focus:outline-none focus:ring-2 focus:ring-marine/15';

const pct = (v: number | null | undefined) => (v === null || v === undefined ? VIDE : `${fmtNombre(v)} %`);
const pts = (v: number | null | undefined) => (v === null || v === undefined ? VIDE : `${v > 0 ? '−' : v < 0 ? '+' : ''}${fmtNombre(Math.abs(v))} pt`);
const dateCourte = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString('fr-FR') : VIDE);
const cleAgent = (a: PerformanceAgent) => a.agent?.id ?? SANS_RESPONSABLE;

/** Raccourcis de période */
function periodes() {
  const auj = new Date();
  const a = auj.getFullYear();
  const m = auj.getMonth() + 1;
  const prec = m === 1 ? { a: a - 1, m: 12 } : { a, m: m - 1 };
  return [
    { cle: 'mois', libelle: 'Ce mois', ...bornesMois(a, m) },
    { cle: 'precedent', libelle: 'Mois dernier', ...bornesMois(prec.a, prec.m) },
    { cle: 'annee', libelle: 'Cette année', dateDebut: `${a}-01-01`, dateFin: `${a}-12-31` },
  ];
}

/** Écart de commission (proposée − appliquée) : rouge à partir du seuil, ambre en dessous, vert si l'agent a pris plus */
function BadgeEcart({ ecart, seuil }: { ecart: number | null | undefined; seuil: number }) {
  const niveau = niveauEcart(ecart, seuil);
  const cls = {
    signale: 'bg-red-50 text-red-700 ring-red-200',
    leger: 'bg-amber-50 text-amber-700 ring-amber-200',
    favorable: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
    aucun: 'bg-slate-50 text-slate-500 ring-slate-200',
  }[niveau];
  const titre = {
    signale: `Commission appliquée ${seuil} points ou plus sous la proposée`,
    leger: 'Commission appliquée sous la proposée',
    favorable: 'Commission appliquée au-dessus de la proposée',
    aucun: ecart === null || ecart === undefined ? 'Pas de commission proposée' : 'Conforme à la grille',
  }[niveau];
  return (
    <span title={titre} className={`inline-flex items-center gap-1 whitespace-nowrap rounded-md px-1.5 py-0.5 text-xs font-semibold tabular-nums ring-1 ${cls}`}>
      {niveau === 'signale' && <FiAlertTriangle size={11} aria-hidden="true" />}
      {pts(ecart)}
    </span>
  );
}

function Tuile({ titre, valeur, detail, alerte = false }: { titre: string; valeur: ReactNode; detail?: ReactNode; alerte?: boolean }) {
  return (
    <div className={`rounded-xl border bg-white px-4 py-3 shadow-sm ${alerte ? 'border-red-200' : 'border-slate-200'}`}>
      <p className="text-2xs font-semibold uppercase tracking-wider text-slate-400">{titre}</p>
      <p className={`mt-1 text-xl font-semibold tabular-nums ${alerte ? 'text-red-700' : 'text-slate-900'}`}>{valeur}</p>
      {detail && <p className="mt-0.5 text-xs text-slate-500">{detail}</p>}
    </div>
  );
}

export default function PagePerformanceAgents() {
  const estAdmin = useEstAdmin();
  const navigate = useNavigate();
  const raccourcis = useMemo(periodes, []);

  const [dateDebut, setDateDebut] = useState(raccourcis[0].dateDebut);
  const [dateFin, setDateFin] = useState(raccourcis[0].dateFin);
  const seuil = SEUIL_ECART_DEFAUT;
  const filtres: FiltresPerformance = useMemo(() => ({ dateDebut, dateFin, seuilEcart: seuil }), [dateDebut, dateFin, seuil]);

  const [resultat, setResultat] = useState<PerformanceAgentsResultat | null>(null);
  const [chargement, setChargement] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);

  const [agentChoisi, setAgentChoisi] = useState<PerformanceAgent | null>(null);
  const [signaleesSeulement, setSignaleesSeulement] = useState(false);
  const [page, setPage] = useState(1);
  const [lignes, setLignes] = useState<LignesAgentResultat | null>(null);
  const [chargementLignes, setChargementLignes] = useState(false);
  const [erreurLignes, setErreurLignes] = useState<string | null>(null);
  const [export_, setExport] = useState(false);

  const charger = useCallback(async () => {
    if (!dateDebut || !dateFin) return;
    setChargement(true);
    setErreur(null);
    try {
      setResultat(await fetchPerformanceAgents(filtres));
    } catch (e) {
      setResultat(null);
      setErreur((e as Error).message);
    } finally {
      setChargement(false);
    }
  }, [filtres, dateDebut, dateFin]);

  useEffect(() => {
    if (estAdmin) charger();
  }, [estAdmin, charger]);


  useEffect(() => {
    if (!agentChoisi) { setLignes(null); return; }
    let annule = false;
    setChargementLignes(true);
    setErreurLignes(null);
    fetchLignesAgent(cleAgent(agentChoisi), filtres, { signaleesSeulement, page })
      .then((r) => { if (!annule) setLignes(r); })
      .catch((e: Error) => { if (!annule) { setLignes(null); setErreurLignes(e.message); } })
      .finally(() => { if (!annule) setChargementLignes(false); });
    return () => { annule = true; };
  }, [agentChoisi, signaleesSeulement, page, filtres]);

  // Changement de période : le détail ouvert se referme (ses chiffres ne correspondraient plus)
  const changerPeriode = (debut: string, fin: string) => {
    setAgentChoisi(null);
    setDateDebut(debut);
    setDateFin(fin);
  };

  const choisirAgent = (a: PerformanceAgent) => {
    setPage(1);
    setSignaleesSeulement(a.lignesSignalees > 0);
    setAgentChoisi((prec) => (prec && cleAgent(prec) === cleAgent(a) ? null : a));
  };

  const exporter = async () => {
    if (!resultat) return;
    setExport(true);
    try { await exportPerformanceAgentsExcel(resultat); } finally { setExport(false); }
  };

  if (!estAdmin) {
    return (
      <div className="m-6 rounded-lg border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
        Cette page est réservée aux utilisateurs ayant le profil <strong>ADMIN</strong>.
      </div>
    );
  }

  const t = resultat?.totaux;
  const raccourciActif = raccourcis.find((r) => r.dateDebut === dateDebut && r.dateFin === dateFin)?.cle;

  const colonnes: ColonneAdmin<PerformanceAgent>[] = [
    {
      cle: 'agent', titre: 'Agent',
      rendu: (a) => (
        <span className={`font-medium ${a.agent ? 'text-slate-900' : 'italic text-slate-400'}`}>{nomAgent(a.agent)}</span>
      ),
    },
    {
      cle: 'dossiers', titre: 'Dossiers finalisés', align: 'droite',
      rendu: (a) => (
        <span className="tabular-nums" title={`${a.dossiersTraites} traités, ${a.dossiersAnnules} annulés`}>
          <strong className="font-semibold">{a.dossiersFinalises}</strong>
          <span className="text-slate-400"> / {a.dossiersTraites}</span>
        </span>
      ),
    },
    {
      cle: 'lignes', titre: 'Lignes émises', align: 'droite',
      rendu: (a) => (
        <span className="tabular-nums" title={[
          `${a.lignesProposees} proposées`, `${a.lignesAnnulees} annulées`, `${a.lignesRefuseesOdoo} refusées par Odoo`,
          a.lignesEmissionDirecte > 0 && `dont ${a.lignesEmissionDirecte} en émission directe`,
          a.lignesReprogrammees > 0 && `${a.lignesReprogrammees} reprogrammations (frais seulement)`,
          a.lignesFraisAnnulation > 0 && `${a.lignesFraisAnnulation} frais d'annulation`,
        ].filter(Boolean).join(', ')}>
          <strong className="font-semibold">{a.lignesEmises}</strong>
          <span className="text-slate-400"> · {pct(tauxConversion(a))}</span>
        </span>
      ),
    },
    { cle: 'ca', titre: 'CA (TTC)', align: 'droite', rendu: (a) => <span className="font-semibold tabular-nums">{fmtAriary(a.chiffreAffaire)}</span> },
    { cle: 'commission', titre: 'Commission', align: 'droite', rendu: (a) => <span className="tabular-nums text-emerald-700">{fmtAriary(a.commission)}</span> },
    {
      cle: 'taux', titre: 'Appliquée / proposée', align: 'droite',
      rendu: (a) => (
        <span className="whitespace-nowrap tabular-nums" title={`Commission réelle après émission : ${pct(a.commissionMoyenneReelle)}`}>
          {pct(a.commissionMoyenneAppliquee)} <span className="text-slate-400">/ {pct(a.commissionMoyenneProposee)}</span>
        </span>
      ),
    },
    { cle: 'ecart', titre: 'Écart', align: 'droite', rendu: (a) => <BadgeEcart ecart={a.ecartPoints} seuil={seuil} /> },
    {
      cle: 'cede', titre: 'Commission cédée', align: 'droite',
      rendu: (a) => (
        <span className={`tabular-nums ${(a.ecartAriary ?? 0) > 0 ? 'text-red-700' : (a.ecartAriary ?? 0) < 0 ? 'text-emerald-700' : 'text-slate-500'}`}>
          {fmtAriary(a.ecartAriary)}
        </span>
      ),
    },
    {
      cle: 'signalees', titre: 'Signalées', align: 'droite',
      rendu: (a) => (
        <span className="tabular-nums" title={`${a.lignesSousProposee} lignes sous la proposée, dont ${a.lignesSignalees} à ${seuil} points ou plus`}>
          {a.lignesSignalees > 0
            ? <strong className="font-semibold text-red-700">{a.lignesSignalees}</strong>
            : <span className="text-slate-400">0</span>}
          <span className="text-slate-400"> / {a.lignesSousProposee}</span>
        </span>
      ),
    },
    { cle: 'delai', titre: 'Délai moyen', align: 'droite', rendu: (a) => <span className="tabular-nums text-slate-600">{a.delaiMoyenJours === null ? VIDE : `${fmtNombre(a.delaiMoyenJours)} j`}</span> },
  ];

  const colonnesLignes: ColonneAdmin<LigneAgent>[] = [
    {
      cle: 'ligne', titre: 'Ligne',
      rendu: (l) => (
        <span className="whitespace-nowrap">
          <span className="font-mono font-semibold">{l.referenceLine}</span>
          <span className="text-slate-400"> · dossier {l.numDosCommun}</span>
          {l.emissionDirecte && (
            <span className="ml-1.5 rounded bg-slate-100 px-1 py-0.5 text-2xs font-semibold text-slate-500" title="Émission directe (hors état de vente)">Directe</span>
          )}
        </span>
      ),
    },
    { cle: 'client', titre: 'Client', rendu: (l) => <span className="text-slate-700">{l.clientFacture?.libelle ?? VIDE}</span> },
    {
      cle: 'vol', titre: 'Vol',
      rendu: (l) => <span className="whitespace-nowrap text-slate-600">{[l.compagnie, l.itineraire].filter(Boolean).join(' · ') || VIDE}</span>,
    },
    { cle: 'date', titre: 'Émission', rendu: (l) => <span className="whitespace-nowrap tabular-nums text-slate-600">{dateCourte(l.dateEmission)}</span> },
    { cle: 'achat', titre: 'Prix d’achat', align: 'droite', rendu: (l) => <span className="tabular-nums">{fmtAriary(l.prixAchat)}</span> },
    {
      cle: 'taux', titre: 'Proposée → appliquée', align: 'droite',
      rendu: (l) => (
        <span className="whitespace-nowrap tabular-nums" title={l.commissionPropose === null ? (l.commissionProposeMotif ?? 'Pas de commission proposée') : undefined}>
          <span className="text-slate-400">{pct(l.commissionPropose)}</span> → <strong className="font-semibold">{pct(l.commissionAppliquer)}</strong>
        </span>
      ),
    },
    { cle: 'ecart', titre: 'Écart', align: 'droite', rendu: (l) => <BadgeEcart ecart={l.ecartPoints} seuil={seuil} /> },
    {
      cle: 'cede', titre: 'Cédée', align: 'droite',
      rendu: (l) => <span className={`tabular-nums ${(l.ecartAriary ?? 0) > 0 ? 'text-red-700' : 'text-slate-500'}`}>{fmtAriary(l.ecartAriary)}</span>,
    },
    { cle: 'prix', titre: 'Prix client', align: 'droite', rendu: (l) => <span className="font-semibold tabular-nums">{fmtAriary(l.prixClient)}</span> },
  ];

  return (
    <PageAdmin
      titre="Performance des agents"
      surtitre="Ticketing · contrôle"
      description={<>Ventes émises comptées au responsable ticketing du dossier. Une ligne est signalée quand la commission saisie par l’agent est {seuil} points ou plus sous la proposée par la grille (lignes créées depuis le 14/12/2026).</>}
      icone={<FiUsers size={18} />}
      actions={
        <>
          <BoutonAdmin variante="secondaire" icone={<FiRefreshCw size={14} className={chargement ? 'animate-spin' : ''} />} onClick={charger} disabled={chargement}>
            Actualiser
          </BoutonAdmin>
          <BoutonAdmin variante="secondaire" icone={<FiDownload size={14} />} onClick={exporter} disabled={!resultat?.agents.length || export_}>
            {export_ ? 'Export…' : 'Excel'}
          </BoutonAdmin>
        </>
      }
    >
      {/* Période */}
      <div className="flex flex-wrap items-end gap-3">
        <div className="flex rounded-lg border border-slate-300 bg-white p-0.5">
          {raccourcis.map((r) => (
            <button key={r.cle} type="button" onClick={() => changerPeriode(r.dateDebut, r.dateFin)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${raccourciActif === r.cle ? 'bg-marine text-white' : 'text-slate-600 hover:bg-slate-100'}`}>
              {r.libelle}
            </button>
          ))}
        </div>
        <label className="flex flex-col gap-1 text-xs text-slate-500">
          Du
          <input type="date" value={dateDebut} max={dateFin} onChange={(e) => changerPeriode(e.target.value, dateFin)} className={champCls} />
        </label>
        <label className="flex flex-col gap-1 text-xs text-slate-500">
          Au
          <input type="date" value={dateFin} min={dateDebut} onChange={(e) => changerPeriode(dateDebut, e.target.value)} className={champCls} />
        </label>
      </div>

      <MessageAdmin texte={erreur} erreur />

      {/* Totaux */}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <Tuile titre="Chiffre d’affaires" valeur={t ? fmtAriary(t.chiffreAffaire, true) : VIDE} detail="Prix client TTC, lignes émises et frais" />
        <Tuile titre="Commission" valeur={t ? fmtAriary(t.commission, true) : VIDE} detail={t ? `Sur ${fmtAriary(t.prixAchat, true)} d’achat` : undefined} />
        <Tuile titre="Appliquée / proposée" valeur={t ? `${pct(t.commissionMoyenneAppliquee)}` : VIDE}
          detail={t ? <>Grille : {pct(t.commissionMoyenneProposee)} · écart {pts(t.ecartPoints)} · réelle {pct(t.commissionMoyenneReelle)}</> : undefined} />
        <Tuile titre="Commission cédée" valeur={t ? fmtAriary(t.ecartAriary, true) : VIDE} detail="Proposée − appliquée, en Ariary" alerte={(t?.ecartAriary ?? 0) > 0} />
        <Tuile titre="Lignes émises" valeur={t ? t.lignesEmises : VIDE}
          detail={t ? `${pct(tauxConversion(t))} des ${t.lignesProposees} proposées · ${t.dossiersFinalises} dossiers finalisés` : undefined} />
        <Tuile titre="Lignes signalées" valeur={t ? t.lignesSignalees : VIDE}
          detail={t ? `${t.lignesSousProposee} sous la proposée · ${t.lignesSansProposee} sans proposée` : undefined} alerte={(t?.lignesSignalees ?? 0) > 0} />
      </div>

      {/* Par agent */}
      <TableauAdmin
        colonnes={colonnes}
        lignes={resultat?.agents ?? []}
        cleLigne={cleAgent}
        chargement={chargement}
        texteRecherche={(a) => nomAgent(a.agent)}
        placeholderRecherche="Rechercher un agent…"
        libelleCompte="agent"
        vide="Aucune vente émise sur cette période."
        onClicLigne={choisirAgent}
      />

      {/* Détail d'un agent */}
      {agentChoisi && (
        <section className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm" aria-label={`Lignes de ${nomAgent(agentChoisi.agent)}`}>
          <div className="flex flex-wrap items-center gap-3">
            <div className="min-w-0 flex-1">
              <h2 className="text-sm font-semibold text-slate-900">Lignes émises · {nomAgent(agentChoisi.agent)}</h2>
              <p className="text-xs text-slate-500">Plus grosses remises en premier. Cliquez sur une ligne pour ouvrir la réservation.</p>
            </div>
            <label className="flex items-center gap-2 text-xs text-slate-600">
              <input type="checkbox" checked={signaleesSeulement} onChange={(e) => { setPage(1); setSignaleesSeulement(e.target.checked); }}
                className="h-4 w-4 rounded border-slate-300 text-marine focus:ring-marine/30" />
              Signalées seulement ({agentChoisi.lignesSignalees})
            </label>
            <button type="button" onClick={() => setAgentChoisi(null)} aria-label="Fermer le détail"
              className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"><FiX size={16} /></button>
          </div>
          <MessageAdmin texte={erreurLignes} erreur />
          <TableauAdmin
            colonnes={colonnesLignes}
            lignes={lignes?.data ?? []}
            cleLigne={(l) => l.billetLigneId}
            chargement={chargementLignes}
            libelleCompte="ligne"
            totalServeur={lignes?.total}
            texteRecherche={(l) => [l.referenceLine, l.numDosCommun, l.clientFacture?.libelle, l.compagnie, l.itineraire].filter(Boolean).join(' ')}
            placeholderRecherche="Ligne, dossier, client…"
            vide={signaleesSeulement ? 'Aucune ligne signalée.' : 'Aucune ligne émise.'}
            onClicLigne={(l) => { if (l.billetId) navigate(`/dossiers-communs/ticketing/pages/billet/${l.billetId}`); }}
          />
          {lignes && lignes.totalPages > 1 && (
            <div className="flex items-center justify-end gap-2 text-xs text-slate-500">
              <BoutonAdmin variante="secondaire" disabled={page <= 1 || chargementLignes} onClick={() => setPage((p) => p - 1)}>Précédent</BoutonAdmin>
              <span>Page {lignes.page} / {lignes.totalPages}</span>
              <BoutonAdmin variante="secondaire" disabled={page >= lignes.totalPages || chargementLignes} onClick={() => setPage((p) => p + 1)}>Suivant</BoutonAdmin>
            </div>
          )}
        </section>
      )}
    </PageAdmin>
  );
}
