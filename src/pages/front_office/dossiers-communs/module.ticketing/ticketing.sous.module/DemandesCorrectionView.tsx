// DemandesCorrectionView.tsx
//
// Page ADMIN : toutes les demandes de correction (réservation / numéros de billet) de tous les dossiers.
// Approuver ouvre 1 h de correction à l'agent ; refuser demande un commentaire.

import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ExternalLink, RefreshCw, ShieldCheck } from 'lucide-react';
import type { BilletLigne } from '../../../../../app/front_office/billetSlice';
import { useEstAdmin } from '../../../../../hooks/useEstAdmin';
import CorrectionLigneModal from './components.billet/CorrectionLigneModal';
import {
  listerDemandesCorrection,
  type DemandeCorrectionListe,
  type StatutDemande,
} from './components.billet/utils/correctionLigne';

type Onglet = 'EN_ATTENTE' | 'TRAITEES' | 'TOUTES';

const LIBELLE_STATUT: Record<StatutDemande, { texte: string; cls: string }> = {
  EN_ATTENTE: { texte: 'En attente', cls: 'bg-amber-50 text-amber-700 ring-amber-200' },
  APPROUVEE: { texte: 'Approuvée', cls: 'bg-emerald-50 text-emerald-700 ring-emerald-200' },
  REFUSEE: { texte: 'Refusée', cls: 'bg-red-50 text-red-700 ring-red-200' },
  UTILISEE: { texte: 'Utilisée', cls: 'bg-slate-100 text-slate-600 ring-slate-200' },
  EXPIREE: { texte: 'Expirée', cls: 'bg-slate-100 text-slate-500 ring-slate-200' },
};

const dateCourte = (iso?: string | null) =>
  iso ? new Date(iso).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' }) : '—';
const nom = (p?: { nom: string; prenom: string } | null) => (p ? `${p.prenom} ${p.nom}` : '—');

export default function DemandesCorrectionView() {
  const estAdmin = useEstAdmin();
  const navigate = useNavigate();
  const [onglet, setOnglet] = useState<Onglet>('EN_ATTENTE');
  const [demandes, setDemandes] = useState<DemandeCorrectionListe[] | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const [aTraiter, setATraiter] = useState<DemandeCorrectionListe | null>(null);

  // Chargement asynchrone : l'état n'est mis à jour qu'à la réponse
  const charger = useCallback(() =>
    listerDemandesCorrection(onglet === 'EN_ATTENTE' ? 'EN_ATTENTE' : undefined)
      .then((liste) => {
        setErreur(null);
        setDemandes(onglet === 'TRAITEES' ? liste.filter((d) => d.statut !== 'EN_ATTENTE') : liste);
      })
      .catch((e: unknown) => {
        setErreur(e instanceof Error ? e.message : 'Erreur lors du chargement');
        setDemandes([]);
      }), [onglet]);

  useEffect(() => {
    if (!estAdmin) return;
    let actif = true;
    listerDemandesCorrection(onglet === 'EN_ATTENTE' ? 'EN_ATTENTE' : undefined)
      .then((liste) => {
        if (!actif) return;
        setErreur(null);
        setDemandes(onglet === 'TRAITEES' ? liste.filter((d) => d.statut !== 'EN_ATTENTE') : liste);
      })
      .catch((e: unknown) => {
        if (!actif) return;
        setErreur(e instanceof Error ? e.message : 'Erreur lors du chargement');
        setDemandes([]);
      });
    return () => { actif = false; };
  }, [estAdmin, onglet]);

  if (!estAdmin) {
    return (
      <div className="m-6 rounded-lg border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
        Cette page est réservée aux utilisateurs ayant le profil <strong>ADMIN</strong>.
      </div>
    );
  }

  const ouvrirBillet = (d: DemandeCorrectionListe) => {
    const be = d.billetLigne?.billetEntete;
    if (!be?.devisId) return;
    navigate(`/dossiers-communs/ticketing/pages/billet/${be.devisId}${be.prospectionEnteteId ? `?prospectionEnteteId=${be.prospectionEnteteId}` : ''}`);
  };

  const ongletCls = (o: Onglet) =>
    `rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${onglet === o ? 'bg-slate-800 text-white' : 'text-slate-600 hover:bg-slate-100'}`;

  return (
    <div className="flex h-full min-h-0 flex-col gap-4 p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-base font-semibold text-slate-900">
            <ShieldCheck size={18} className="text-slate-500" /> Demandes de correction
          </h1>
          <p className="text-xs text-slate-500">
            Réservations et numéros de billet à corriger. Approuver donne 1 heure à l'agent pour faire la correction.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <div className="inline-flex rounded-lg bg-white p-0.5 ring-1 ring-slate-200">
            <button type="button" className={ongletCls('EN_ATTENTE')} onClick={() => setOnglet('EN_ATTENTE')}>En attente</button>
            <button type="button" className={ongletCls('TRAITEES')} onClick={() => setOnglet('TRAITEES')}>Traitées</button>
            <button type="button" className={ongletCls('TOUTES')} onClick={() => setOnglet('TOUTES')}>Toutes</button>
          </div>
          <button type="button" onClick={charger} title="Actualiser"
            className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-500 ring-1 ring-slate-200 hover:bg-slate-50">
            <RefreshCw size={14} />
          </button>
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-auto rounded-lg border border-slate-200 bg-white">
        {erreur ? (
          <p className="p-10 text-center text-sm text-red-600">{erreur}</p>
        ) : demandes === null ? (
          <p className="p-10 text-center text-sm text-slate-400">Chargement…</p>
        ) : demandes.length === 0 ? (
          <p className="p-10 text-center text-sm text-slate-400">
            {onglet === 'EN_ATTENTE' ? 'Aucune demande en attente' : 'Aucune demande'}
          </p>
        ) : (
          <table className="w-full text-sm">
            <thead className="sticky top-0 bg-slate-50 text-left text-2xs uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-4 py-2.5 font-semibold">Dossier / ligne</th>
                <th className="px-4 py-2.5 font-semibold">Concerne</th>
                <th className="px-4 py-2.5 font-semibold">Demandée par</th>
                <th className="px-4 py-2.5 font-semibold">Motif</th>
                <th className="px-4 py-2.5 font-semibold">Changements demandés</th>
                <th className="px-4 py-2.5 font-semibold">Statut</th>
                <th className="px-4 py-2.5 text-right font-semibold">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {demandes.map((d) => {
                const st = LIBELLE_STATUT[d.statut] ?? LIBELLE_STATUT.EN_ATTENTE;
                const bl = d.billetLigne;
                return (
                  <tr key={d.id} className="align-top hover:bg-slate-50/60">
                    <td className="px-4 py-3">
                      <p className="font-mono text-xs font-semibold text-slate-800">{bl?.numeroDosRef ?? '—'}</p>
                      <p className="text-2xs text-slate-500">
                        {bl?.billetEntete?.numeroBillet ?? '—'} · ligne <span className="font-mono">{bl?.referenceLine ?? '—'}</span>
                      </p>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-700">
                      {d.type === 'RESERVATION' ? 'Réservation' : 'Numéros de billet'}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-700">
                      {nom(d.demandeePar)}
                      <span className="block text-2xs text-slate-400">{dateCourte(d.createdAt)}</span>
                    </td>
                    <td className="max-w-[240px] px-4 py-3 text-xs text-slate-700"><p className="line-clamp-3 whitespace-pre-wrap" title={d.motif}>{d.motif}</p></td>
                    <td className="max-w-[240px] px-4 py-3 text-xs text-slate-700"><p className="line-clamp-3 whitespace-pre-wrap" title={d.changementsDemandes}>{d.changementsDemandes}</p></td>
                    <td className="px-4 py-3 text-xs">
                      <span className={`inline-flex rounded-full px-2 py-0.5 font-medium ring-1 ${st.cls}`}>{st.texte}</span>
                      {d.statut !== 'EN_ATTENTE' && (
                        <span className="mt-1 block text-2xs text-slate-400" title={d.commentaireAdmin ?? ''}>
                          {nom(d.traiteePar)} · {dateCourte(d.traiteeAt)}
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-end gap-1.5">
                        {bl?.billetEntete?.devisId && (
                          <button type="button" onClick={() => ouvrirBillet(d)} title="Ouvrir le billet"
                            className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-800">
                            <ExternalLink size={14} />
                          </button>
                        )}
                        {d.statut === 'EN_ATTENTE' && (
                          <button type="button" onClick={() => setATraiter(d)}
                            className="h-8 rounded-md bg-slate-900 px-3 text-xs font-semibold text-white hover:bg-slate-800">
                            Traiter
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      {aTraiter && (
        <CorrectionLigneModal
          mode="traiter"
          type={aTraiter.type}
          // La fenêtre attend une ligne billet : on lui donne le contexte utile + la demande
          ligne={{
            id: aTraiter.billetLigneId,
            referenceLine: aTraiter.billetLigne?.referenceLine ?? '',
            numeroDosRef: aTraiter.billetLigne?.numeroDosRef ?? null,
            demandeCorrection: aTraiter,
          } as unknown as BilletLigne}
          onFait={charger}
          onClose={() => setATraiter(null)}
        />
      )}
    </div>
  );
}
