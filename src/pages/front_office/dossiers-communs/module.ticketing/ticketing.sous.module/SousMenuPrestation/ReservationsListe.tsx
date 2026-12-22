// Onglet Réservation du dossier (refonte : 2026-12-09_REFONTE_PROCESSUS_TICKETING_REPONSE.md §3.2).
// Tout sur une seule page : chaque réservation est ouverte d'office (repliable) avec ses lignes en vue simple ;
// les actions (n° de réservation, confirmation, émission) ; « PDF client » produit la réservation à envoyer au client.
import { Fragment, useCallback, useEffect, useState } from 'react';
import { FiChevronDown, FiChevronRight, FiHash, FiRefreshCw, FiBookmark } from 'react-icons/fi';
import { Building2, Repeat } from 'lucide-react';
import { useDispatch } from 'react-redux';
import { CheckCircle2, Send, Ticket } from 'lucide-react';
import AccordClientModal from './AccordClientModal';
import { urlFichier } from '../../../../../../service/env';
import type { AppDispatch } from '../../../../../../app/store';
import { chargerReservationsDossier, transformerEnEmission, type BilletEntete, type BilletLigne, type CompteursReservation } from '../../../../../../app/front_office/billetSlice';
import { ModalAdmin } from '../../../../../../components/admin';
import { toast } from '../../../../../../components/Toast/toast';
import EnvoiClientModal from './EnvoiClientModal';
import { onBilletStatut } from '../../../../../../service/notifications';
import { messageErreurApi } from '../../../../../../components/modals/commissionEntete';
import SkeletonTableRows from '../../../../../../components/ui/SkeletonTableRows';
import { CLASSES_TON, estTerminee, libelleDossier, libelleLigne } from '../components.billet/utils/billetStatuts';
import { PdfDownloadButton } from '../../../module.pdf/pdf.generation/components/PdfDownloadButton';
import type { DevisListItem } from '../../../module.pdf/pdf.generation/types/devis.types';
import EcheanceReservation from '../components.billet/EcheanceReservation';
import Billet from '../Billet';

const COMPTEURS: { cle: keyof CompteursReservation; libelle: string; cls: string }[] = [
  { cle: 'aConfirmer', libelle: 'à confirmer', cls: 'bg-slate-100 text-slate-700 ring-slate-200' },
  // Ordre du 2026-12-11 : client d'abord, puis Odoo, puis émission
  { cle: 'pretes', libelle: 'à envoyer au client', cls: 'bg-cyan-50 text-cyan-700 ring-cyan-200' },
  { cle: 'envoyeesClient', libelle: "attente de l'accord du client", cls: 'bg-amber-50 text-amber-700 ring-amber-200' },
  // Compte aussi les lignes « à modifier » par Odoo (à corriger puis renvoyer) — 2026-12-17
  { cle: 'accepteesClient', libelle: 'à envoyer à Odoo', cls: 'bg-blue-50 text-blue-700 ring-blue-200' },
  { cle: 'refuseesOdoo', libelle: 'refusées par Odoo, à annuler', cls: 'bg-red-50 text-red-700 ring-red-200' },
  { cle: 'confirmationEnAttente', libelle: "attente d'Odoo", cls: 'bg-amber-50 text-amber-700 ring-amber-200' },
  { cle: 'valideesOdoo', libelle: 'à transformer en émission', cls: 'bg-indigo-50 text-indigo-700 ring-indigo-200' },
  { cle: 'aEmettre', libelle: 'dans Émission', cls: 'bg-violet-50 text-violet-700 ring-violet-200' },
  { cle: 'emises', libelle: 'émises', cls: 'bg-emerald-50 text-emerald-700 ring-emerald-200' },
  { cle: 'annulees', libelle: 'annulées', cls: 'bg-slate-50 text-slate-500 ring-slate-200' },
];

const n = (v: unknown) => Number(v) || 0;

/** Lignes passées dans l'onglet Émission (flux 10/12 §6) : restent listées ici, mais se gèrent dans l'onglet Émission */
const ETAPES_EMISSION = ['A_EMETTRE', 'EMISSION_EN_ATTENTE', 'EMISE'];
const actives = (r: BilletEntete) => (r.billetLigne ?? []).filter((l) => !estTerminee(l));
const lignesAEnvoyerClient = (r: BilletEntete) => actives(r).filter((l) => l.etape === 'PRETE');
const lignesEnvoyeesClient = (r: BilletEntete) => actives(r).filter((l) => l.etape === 'ENVOYEE_CLIENT');
const lignesValideesOdoo = (r: BilletEntete) => actives(r).filter((l) => l.etape === 'VALIDEE_ODOO');

/**
 * PDF de la réservation pour le client : même mise en page que le devis, avec les prix de la réservation
 * (sinon ceux de la prospection) et le n° de réservation compagnie de chaque ligne.
 */
const reservationPourPdf = (r: BilletEntete, seulement?: BilletLigne[]): DevisListItem => {
  const ids = seulement ? new Set(seulement.map((l) => l.id)) : null;
  const actives = (r.billetLigne ?? []).filter((l) => !estTerminee(l) && l.statusLigne !== 'ANNULATION' && (!ids || ids.has(l.id)));
  const lignes = actives.map((l) => {
    const p = (l.prospectionLigne ?? {}) as unknown as Record<string, unknown>;
    const resa = !!l.reservation;
    const pick = (champResa: keyof BilletLigne, champProspection: string) =>
      resa && l[champResa] != null ? n(l[champResa]) : n(p[champProspection]);
    return {
      ...p,
      numeroDosRef: `${l.referenceLine}${l.reservation ? ` · PNR ${l.reservation}` : ''}`,
      // Noms des passagers de la ligne (« NOM Prénom »), affichés sous chaque vol
      passagers: (l.billet ?? [])
        .map((b) => [b.clientbeneficiaireInfo?.nom?.trim().toUpperCase(), b.clientbeneficiaireInfo?.prenom?.trim()].filter(Boolean).join(' '))
        .filter(Boolean),
      montantBilletClientDevise: pick('puResaMontantBilletClientDevise', 'montantBilletClientDevise'),
      montantServiceClientDevise: pick('puResaMontantServiceClientDevise', 'montantServiceClientDevise'),
      montantPenaliteClientDevise: pick('puResaMontantPenaliteClientDevise', 'montantPenaliteClientDevise'),
      montantBilletClientAriary: pick('puResaMontantBilletClientAriary', 'montantBilletClientAriary'),
      montantServiceClientAriary: pick('puResaMontantServiceClientAriary', 'montantServiceClientAriary'),
      montantPenaliteClientAriary: pick('puResaMontantPenaliteClientAriary', 'montantPenaliteClientAriary'),
    };
  });
  const total = lignes.reduce((t, l) => t + n(l.montantBilletClientAriary) + n(l.montantServiceClientAriary) + n(l.montantPenaliteClientAriary), 0);
  const compagnies = (r.compagnies ?? []).map((c) => c.fournisseur);
  const premiere = actives[0]?.prospectionLigne;
  const entete = {
    id: r.id, numeroEntete: r.numeroBillet, credit: premiere?.credit ?? '', typeVol: premiere?.typeVol ?? '',
    commissionPropose: '', commissionAppliquer: '', preuveClient: '',
    prestation: { id: '', numeroDos: r.numeroDos ?? '', status: '' },
    fournisseur: { id: compagnies[0]?.id ?? '', code: compagnies.map((c) => c.code).join(' / '), libelle: compagnies.map((c) => c.libelle).join(' / ') || '—' },
  };
  return {
    id: r.id, reference: r.numeroBillet, createdAt: r.createdAt, updatedAt: r.updatedAt, statut: r.statut,
    totalGeneral: total, url: null, urlPdfCom: null, prospectionEnteteId: '',
    titrePdf: 'RÉSERVATION', libelleReference: 'N° réservation',
    referencesSupplementaires: r.devis?.reference ? [{ k: 'Devis', v: r.devis.reference }] : [],
    prospectionEntete: entete,
    data: { entete, lignes, dateCreation: r.createdAt, totalGeneral: total },
  } as unknown as DevisListItem;
};

export default function ReservationsListe({ dossierCommunId, onVoirEmission, reservationAOuvrir }: {
  dossierCommunId: string;
  onVoirEmission?: () => void;
  /** Ouverte d'office (« Gérer ») : arrivée depuis l'onglet Devis (transformation ou « Voir la réservation ») */
  reservationAOuvrir?: string | null;
}) {
  const dispatch = useDispatch<AppDispatch>();
  /** Envoi au client en cours de préparation (lignes confirmées, ou renvoi des lignes déjà envoyées) */
  const [envoi, setEnvoi] = useState<{ r: BilletEntete; lignes: BilletLigne[] } | null>(null);
  /** Confirmation de « Transformer en émission » */
  const [transfo, setTransfo] = useState<{ r: BilletEntete; lignes: BilletLigne[] } | null>(null);
  const [transfoEnCours, setTransfoEnCours] = useState(false);
  /** « Accord du client » : lignes envoyées au client */
  const [accord, setAccord] = useState<{ r: BilletEntete; lignes: BilletLigne[] } | null>(null);
  /** Change à chaque action d'entête : recharge la réservation ouverte (« Gérer ») */
  const [version, setVersion] = useState(0);
  const [reservations, setReservations] = useState<BilletEntete[]>([]);
  const [chargement, setChargement] = useState(true);
  const [erreur, setErreur] = useState<string | null>(null);
  /** Réservations repliées : toutes sont ouvertes d'office (22/12 : plus besoin de « Gérer » pour voir et agir sur les lignes) */
  const [repliees, setRepliees] = useState<Set<string>>(new Set());

  // Réservation ouverte d'office : amenée à l'écran une fois la liste chargée
  useEffect(() => {
    if (!reservationAOuvrir || chargement) return;
    document.getElementById(`reservation-${reservationAOuvrir}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, [reservationAOuvrir, chargement]);

  const charger = useCallback(async (discret = false) => {
    if (!dossierCommunId) return;
    if (!discret) setChargement(true);
    try {
      setReservations(await chargerReservationsDossier(dossierCommunId));
      setErreur(null);
    } catch (err) {
      setErreur(messageErreurApi(err, 'Les réservations n’ont pas pu être chargées'));
    } finally {
      setChargement(false);
    }
  }, [dossierCommunId]);

  useEffect(() => { void charger(); }, [charger]);
  // Temps réel : un statut changé par Odoo → rechargement discret
  useEffect(() => onBilletStatut(() => { void charger(true); }), [charger]);

  const apresAction = () => { setVersion((v) => v + 1); void charger(true); };

  const transformer = async () => {
    if (!transfo || transfoEnCours) return;
    setTransfoEnCours(true);
    try {
      const res = await dispatch(transformerEnEmission({ billetId: transfo.r.id, billetLigneIds: transfo.lignes.map((l) => l.id) }));
      if (transformerEnEmission.rejected.match(res)) {
        toast.error(res.payload?.message ?? 'La transformation en émission a échoué', 'Transformer en émission');
        return;
      }
      toast.success(`${transfo.lignes.length} ligne${transfo.lignes.length > 1 ? 's' : ''} dans l’onglet Émission : saisissez les billets, puis « Émettre ».`);
      setTransfo(null);
      apresAction();
    } finally {
      setTransfoEnCours(false);
    }
  };

  const basculer = (id: string) => {
    const replier = !repliees.has(id);
    setRepliees((prev) => {
      const n = new Set(prev);
      if (replier) n.add(id); else n.delete(id);
      return n;
    });
    if (replier) void charger(true);
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-slate-900">Réservations du dossier</h2>
          <p className="text-xs text-slate-500">Une par devis. Circuit : « Confirmer » chaque ligne → « Envoyer au client » → « Accord du client » → « Envoyer à Odoo » → « Transformer en émission ». Les boutons sont sur chaque ligne ; « Tous les détails » affiche le reste.</p>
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
                {['', 'Réservation / ligne', 'Compagnie', 'Vol', 'N° résa compagnie', 'État', 'Actions'].map((h, i) => (
                  <th key={i} className="whitespace-nowrap px-4 py-3 text-left text-2xs font-bold uppercase tracking-wider text-slate-500">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {chargement && reservations.length === 0 ? (
                <SkeletonTableRows columns={7} />
              ) : reservations.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-5 py-14 text-center">
                    <FiBookmark className="mx-auto mb-2 text-slate-300" size={26} />
                    <p className="text-sm font-medium text-slate-500">Aucune réservation</p>
                    <p className="text-xs text-slate-400">Cliquez sur « Réserver » sur un devis envoyé au client, dans l’onglet Devis.</p>
                  </td>
                </tr>
              ) : reservations.map((r) => {
                const etat = libelleDossier(r);
                const estOuverte = !repliees.has(r.id);
                const aEnvoyer = lignesAEnvoyerClient(r);
                const envoyees = lignesEnvoyeesClient(r);
                const validees = lignesValideesOdoo(r);
                return (
                  <Fragment key={r.id}>
                    {/* En-tête de la réservation */}
                    <tr id={`reservation-${r.id}`} className="scroll-mt-2 border-t-2 border-slate-300 bg-slate-50">
                      <td className="w-8 pl-4">
                        <button type="button" onClick={() => basculer(r.id)} aria-label={estOuverte ? 'Replier' : 'Ouvrir'} className="text-slate-500 hover:text-slate-900">
                          {estOuverte ? <FiChevronDown size={15} /> : <FiChevronRight size={15} />}
                        </button>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3">
                        <span className="inline-flex items-center gap-1.5 text-sm font-bold text-slate-900"><FiHash size={12} className="text-slate-400" /> {r.numeroBillet}</span>
                        <span className="ml-2 font-mono text-xs text-slate-500">{r.devis?.reference ?? ''}</span>
                        <span className="ml-2 text-xs text-slate-400">{new Date(r.createdAt).toLocaleDateString('fr-FR')}</span>
                      </td>
                      <td colSpan={3} className="px-4 py-3">
                        <div className="flex flex-wrap gap-1">
                          {r.compteurs && COMPTEURS.filter((c) => (r.compteurs?.[c.cle] ?? 0) > 0).map((c) => (
                            <span key={c.cle} className={`rounded-full px-2 py-0.5 text-2xs font-medium ring-1 ring-inset ${c.cls}`}>{r.compteurs![c.cle]} {c.libelle}</span>
                          ))}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <span className={`inline-flex whitespace-nowrap rounded-full border px-2.5 py-1 text-2xs font-semibold ${CLASSES_TON[etat.ton]}`}>{etat.texte}</span>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap items-center justify-end gap-1.5">
                          {/* « Gérer » ouvert : le bouton est à côté de « Envoyer à Odoo » */}
                          {!estOuverte && (aEnvoyer.length > 0 || envoyees.length > 0) && (
                            <button type="button"
                              onClick={() => setEnvoi({ r, lignes: aEnvoyer.length ? aEnvoyer : envoyees })}
                              title={aEnvoyer.length ? 'Lignes confirmées : produire le document et enregistrer l’envoi' : 'Renvoyer les lignes déjà envoyées au client'}
                              className={`inline-flex h-8 items-center gap-1.5 rounded-md px-3 text-xs font-medium ${aEnvoyer.length ? 'bg-cyan-600 text-white hover:bg-cyan-700' : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'}`}>
                              <Send size={13} aria-hidden="true" /> {aEnvoyer.length ? `Envoyer au client (${aEnvoyer.length})` : 'Renvoyer au client'}
                            </button>
                          )}
                          {!estOuverte && envoyees.length > 0 && (
                            <button type="button" onClick={() => setAccord({ r, lignes: envoyees })}
                              title="Noter les lignes que le client a acceptées : elles pourront partir à Odoo"
                              className="inline-flex h-8 items-center gap-1.5 rounded-md bg-amber-500 px-3 text-xs font-medium text-white hover:bg-amber-600">
                              <CheckCircle2 size={13} aria-hidden="true" /> Accord du client ({envoyees.length})
                            </button>
                          )}
                          {!estOuverte && validees.length > 0 && (
                            <button type="button" onClick={() => setTransfo({ r, lignes: validees })}
                              className="inline-flex h-8 items-center gap-1.5 rounded-md bg-indigo-600 px-3 text-xs font-medium text-white hover:bg-indigo-700">
                              <Ticket size={13} aria-hidden="true" /> Transformer en émission ({validees.length})
                            </button>
                          )}
                          {!estOuverte && <PdfDownloadButton data={reservationPourPdf(r)} filename={`${r.numeroBillet}.pdf`} />}
                          <button type="button" onClick={() => basculer(r.id)}
                            className={`inline-flex h-8 items-center rounded-md px-3 text-xs font-medium ${estOuverte ? 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50' : 'bg-emerald-600 text-white hover:bg-emerald-700'}`}>
                            {estOuverte ? 'Replier' : 'Ouvrir'}
                          </button>
                        </div>
                      </td>
                    </tr>

                    {/* Lignes de la réservation */}
                    {!estOuverte && (r.billetLigne ?? []).map((l) => {
                      const p = l.prospectionLigne;
                      const lib = libelleLigne(l);
                      return (
                        <tr key={l.id} className={`border-t border-slate-100 text-xs ${l.billetLigneAllerId ? 'bg-sky-50/40' : ''} ${estTerminee(l) ? 'text-slate-400' : ''}`}>
                          <td />
                          <td className="whitespace-nowrap px-4 py-2 pl-8">
                            <span className={`font-mono font-semibold ${estTerminee(l) ? 'line-through' : 'text-slate-800'}`}>{l.referenceLine}</span>
                            <span className="ml-2 text-slate-400">{p?.numeroDosRef}</span>
                            {l.billetLigneAllerId && <span className="ml-2 inline-flex items-center gap-1 rounded-full bg-sky-100 px-2 py-0.5 text-2xs font-semibold text-sky-800"><Repeat size={10} aria-hidden="true" /> Retour</span>}
                          </td>
                          <td className="whitespace-nowrap px-4 py-2"><span className="inline-flex items-center gap-1"><Building2 size={11} className="text-slate-400" aria-hidden="true" /> {p?.fournisseur?.libelle ?? '—'}</span></td>
                          <td className="whitespace-nowrap px-4 py-2">
                            <span className="font-medium text-indigo-700">{p?.numeroVol ?? '—'}</span>
                            <span className="ml-2 text-slate-500">{p?.itineraire ?? ''}</span>
                          </td>
                          <td className="whitespace-nowrap px-4 py-2 font-mono">{l.reservation || '—'}
                            <EcheanceReservation date={l.dateEcheanceReservation} emise={!!l.billet?.some((b) => b.numeroBillet)}
                              ligneId={!l.billetLigneAllerId && l.statut !== 'ANNULER' ? l.id : undefined} onModifiee={apresAction} /></td>
                          <td className="px-4 py-2">
                            <span className={`inline-flex whitespace-nowrap rounded-full border px-2 py-0.5 text-2xs font-semibold ${CLASSES_TON[lib.ton]}`}>{lib.texte}</span>
                            {/* Document envoyé au client (gardé par le serveur, joint à la vente Odoo) */}
                            {l.documentEnvoyeClient && (
                              <a href={urlFichier(l.documentEnvoyeClient)} target="_blank" rel="noopener noreferrer"
                                className="ml-2 whitespace-nowrap text-2xs font-medium text-blue-700 hover:underline">Document envoyé</a>
                            )}
                            {/* Accord du client : date, agent et preuve facultative */}
                            {l.accepteeClientAt && (
                              <span className="ml-2 whitespace-nowrap text-2xs text-slate-500"
                                title={`Accord noté par ${[l.accepteeClientPar?.prenom, l.accepteeClientPar?.nom].filter(Boolean).join(' ') || '—'}`}>
                                accord du {new Date(l.accepteeClientAt).toLocaleDateString('fr-FR')}
                                {l.preuveAcceptationClient && (
                                  <> · <a href={urlFichier(l.preuveAcceptationClient)} target="_blank" rel="noopener noreferrer" className="font-medium text-blue-700 hover:underline">preuve</a></>
                                )}
                              </span>
                            )}
                          </td>
                          <td className="px-4 py-2">
                            {!estTerminee(l) && ETAPES_EMISSION.includes(l.etape ?? '') && onVoirEmission && (
                              <button type="button" onClick={onVoirEmission} className="whitespace-nowrap text-2xs font-medium text-violet-700 hover:underline">
                                Gérer dans l’onglet Émission
                              </button>
                            )}
                          </td>
                        </tr>
                      );
                    })}

                    {/* Actions de la réservation, sur la même page */}
                    {estOuverte && (
                      <tr>
                        <td colSpan={7} className="border-t border-slate-200 bg-white p-0">
                          <div className="sticky left-0 w-[100cqw] px-3 py-3">
                            <Billet key={`${r.id}-${version}`} billetEnteteId={r.id} integre mode="reservation"
                              onEnvoyerClient={(lignes) => setEnvoi({ r, lignes })}
                              onAccordClient={(lignes) => setAccord({ r, lignes })}
                              onTransformerEmission={(lignes) => setTransfo({ r, lignes })}
                              actionsFin={<PdfDownloadButton data={reservationPourPdf(r)} filename={`${r.numeroBillet}.pdf`} />}
                              onLignesChangees={() => { void charger(true); }} />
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

      {envoi && (
        <EnvoiClientModal reservation={envoi.r} lignes={envoi.lignes} document={reservationPourPdf(envoi.r, envoi.lignes)}
          onFermer={() => setEnvoi(null)} onEnvoye={() => { setEnvoi(null); apresAction(); }} />
      )}
      {accord && (
        <AccordClientModal reservation={accord.r} lignes={accord.lignes}
          onFermer={() => setAccord(null)} onAccorde={() => { setAccord(null); apresAction(); }} />
      )}

      {transfo && (
        <ModalAdmin ouvert onFermer={() => setTransfo(null)} onSubmit={(e) => { e.preventDefault(); void transformer(); }}
          enCours={transfoEnCours} libelleValider="Transformer en émission"
          titre={`Transformer en émission — ${transfo.r.numeroBillet}`}
          sousTitre="Le client a accepté : les lignes passent dans l’onglet Émission"
          icone={<Ticket size={16} aria-hidden="true" />}>
          <ul className="space-y-1 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-700">
            {transfo.lignes.map((l) => (
              <li key={l.id} className="flex flex-wrap items-center gap-2">
                <span className="font-mono font-semibold">{l.referenceLine}</span>
                <span className="text-slate-500">{l.prospectionLigne?.fournisseur?.libelle ?? ''}</span>
                <span className="text-slate-500">{l.prospectionLigne?.numeroVol} {l.prospectionLigne?.itineraire ?? ''}</span>
              </li>
            ))}
          </ul>
          <p className="mt-3 text-2xs text-slate-500">
            Ensuite, dans l’onglet Émission : saisir les numéros de billet, e-billets et preuve d’achat de chaque ligne, puis « Émettre ».
            Une ligne de frais ou une reprogrammation sans nouvel achat passe directement à « Émise ».
          </p>
        </ModalAdmin>
      )}
    </div>
  );
}
