// Fiche d'un client facturé dans le panneau, organisée en onglets pour rester lisible à 380 px :
//   en-tête fixe (identité + « Nouveau dossier »), puis Infos · Notes · Bénéficiaires · Historique · Crédit.
// La création rapide remplace le contenu des onglets le temps de la saisie.
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useDispatch } from 'react-redux';
import {
  FiMail, FiPhone, FiMapPin, FiMessageCircle, FiUser, FiChevronDown, FiChevronRight,
  FiExternalLink, FiClock, FiInfo, FiSliders, FiFileText, FiUsers, FiCreditCard, FiFolderPlus,
} from 'react-icons/fi';
import type { AppDispatch } from '../../app/store';
import type { ClientFactureDetail } from '../../app/back_office/clientFacturesSlice';
import { closeClientPanel } from '../../app/front_office/clientPanelSlice';
import TypeClientBadge from '../ui/TypeClientBadge';
import CategorieClientVedette from '../ui/CategorieClientVedette';
import { styleCategorie } from '../ui/categorieClient';
import ClientNotesSection from './notes/ClientNotesSection';
import CreationRapideDossier from './CreationRapideDossier';
import HistoriqueApercu from './historique/HistoriqueApercu';
import { cheminHistorique } from './historique/historique';
import CreditClientBloc from './credit/CreditClientBloc';
import { useCreditClient } from './credit/credit';
import type { ClientRef } from './notes/clientNotes';
import { useContexteDossier } from './useContexteDossier';
import PreferencesBeneficiaire from './PreferencesBeneficiaire';
import { AVATAR, initiales, formatDate } from './ficheUtils';
import { BoutonHistorique, Carte, FOND_ENTETE_FICHE, Ligne, OngletsFiche, type OngletFiche } from './FicheBlocs';
import ProfilClientCarte from '../profilClient/ProfilClientCarte';

type Onglet = 'infos' | 'profil' | 'notes' | 'beneficiaires' | 'historique' | 'credit';

const PROFIL_RISQUE: Record<string, string> = {
  FAIBLE: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  MOYEN: 'bg-amber-50 text-amber-700 border-amber-200',
  ELEVE: 'bg-red-50 text-red-700 border-red-200',
  TRES_ELEVE: 'bg-red-100 text-red-800 border-red-300',
};

const nomAgent = (u: ClientFactureDetail['user']) =>
  u ? ([u.prenom, u.nom].filter(Boolean).join(' ') || u.pseudo || u.email) : null;

// ── Fiche ───────────────────────────────────────────────────────────────────
/** `recharge` : incrémenté par « Actualiser » (en-tête du panneau) → crédit relu dans Odoo et onglets rechargés */
export default function ClientFactureResume({ client, recharge = 0 }: { client: ClientFactureDetail; recharge?: number }) {
  const navigate = useNavigate();
  const dispatch = useDispatch<AppDispatch>();
  const [onglet, setOnglet] = useState<Onglet>('infos');
  const [creation, setCreation] = useState(false);
  const [benefOuvert, setBenefOuvert] = useState<string | null>(null);
  const credit = useCreditClient(client.id);
  const { actualiser: actualiserCredit } = credit;
  useEffect(() => {
    if (recharge > 0) actualiserCredit();
  }, [recharge, actualiserCredit]);
  // Dans un dossier : notes globales + celles du module ouvert (l'agent peut tout afficher).
  const moduleDossier = useContexteDossier()?.module ?? null;

  const agent = nomAgent(client.user);
  const contact = client.dernierContact;
  const nbBenef = client.beneficiaires?.length ?? 0;

  // Une note ne se lie qu'entre ce facturé et SES bénéficiaires (lot 2 §1.1).
  const factureRef: ClientRef = { clientType: 'FACTURE', clientId: client.id, code: client.code, libelle: client.libelle };
  const beneficiairesRefs: ClientRef[] = (client.beneficiaires ?? []).map(({ clientBeneficiaire: b }) => ({
    clientType: 'BENEFICIAIRE', clientId: b.id, code: b.code, libelle: b.libelle,
  }));

  const categorie = styleCategorie(client.typeClient);
  const IconeCategorie = categorie.icone;

  const ONGLETS: OngletFiche<Onglet>[] = [
    { id: 'infos', label: 'Infos', icon: <FiInfo size={14} /> },
    { id: 'profil', label: 'Profil', icon: <FiSliders size={14} /> },
    { id: 'notes', label: 'Notes', icon: <FiFileText size={14} /> },
    { id: 'beneficiaires', label: 'Bénéficiaires', icon: <FiUsers size={14} />, pastille: nbBenef || undefined },
    { id: 'credit', label: 'Crédit', icon: <FiCreditCard size={14} />, alerte: !!credit.credit?.depassement },
  ];

  return (
    <div className="flex h-full min-h-0 flex-col">
      {/* ── En-tête fixe ── */}
      <div className={`relative shrink-0 border-b border-slate-200 px-4 pb-3 pt-4 ${FOND_ENTETE_FICHE}`}>
        {/* Liseré à la couleur de la catégorie du client */}
        <span className={`absolute inset-x-0 top-0 h-1 bg-gradient-to-r ${categorie.lisere}`} aria-hidden="true" />
        <div className="flex items-start gap-3">
          <span className="relative shrink-0">
            <span className={`flex h-11 w-11 items-center justify-center rounded-xl text-sm font-bold ring-offset-2 ${categorie.anneau} ${AVATAR[client.typeClient ?? 'SIMPLE'] ?? AVATAR.SIMPLE}`}>
              {initiales(client.libelle)}
            </span>
            {categorie.rang > 0 && (
              <span className={`absolute -bottom-1.5 -right-1.5 flex h-5 w-5 items-center justify-center rounded-full ring-2 ring-white ${categorie.pastille}`} aria-hidden="true">
                <IconeCategorie size={11} strokeWidth={2.5} />
              </span>
            )}
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex items-start gap-2">
              <h2 className="min-w-0 flex-1 truncate text-base font-bold leading-tight text-slate-900" title={client.libelle}>{client.libelle}</h2>
              <BoutonHistorique actif={onglet === 'historique' && !creation}
                onClick={() => { setCreation(false); setOnglet((o) => (o === 'historique' ? 'infos' : 'historique')); }} />
            </div>
            <CategorieClientVedette type={client.typeClient} className="mt-1.5" />
            <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-2xs">
              <span className="font-mono text-slate-500">{client.code}</span>
              {client.statut !== 'ACTIF' && (
                <span className="rounded border border-red-200 bg-red-50 px-1.5 py-0.5 font-semibold text-red-600">Inactif</span>
              )}
              {client.profilRisque && (
                <span className={`rounded border px-1.5 py-0.5 font-semibold ${PROFIL_RISQUE[client.profilRisque] ?? 'border-slate-200 bg-slate-50 text-slate-600'}`}>
                  Risque {client.profilRisque.toLowerCase().replace('_', ' ')}
                </span>
              )}
              {credit.credit?.depassement && (
                <button
                  onClick={() => { setCreation(false); setOnglet('credit'); }}
                  className="rounded border border-red-200 bg-red-50 px-1.5 py-0.5 font-semibold text-red-700 hover:bg-red-100"
                >
                  Crédit dépassé
                </button>
              )}
              {credit.credit?.laisserPasser && (
                <button
                  onClick={() => { setCreation(false); setOnglet('credit'); }}
                  title="Odoo a accordé un laisser-passer : tant qu'il est actif, la limite de crédit ne bloque rien"
                  className="rounded border border-violet-200 bg-violet-50 px-1.5 py-0.5 font-semibold text-violet-700 hover:bg-violet-100"
                >
                  🎫 Laisser-passer actif
                </button>
              )}
            </div>
          </div>
        </div>
        {!creation && (
          <button
            onClick={() => setCreation(true)}
            className="mt-3 flex w-full items-center justify-center gap-2 rounded-lg bg-linear-to-r from-marine to-marine-clair px-3 py-2 text-sm font-semibold text-white shadow-sm shadow-marine/20 hover:from-marine-fonce hover:to-marine"
          >
            <FiFolderPlus size={15} /> Nouveau dossier
          </button>
        )}
      </div>

      {/* ── Onglets ── */}
      {!creation && (
        <OngletsFiche onglets={ONGLETS} actif={onglet} onChange={setOnglet} />
      )}

      {/* ── Contenu ── */}
      {/* key : « Actualiser » remonte le contenu de l'onglet, qui recharge ses données (profil, notes, historique…) */}
      <div key={recharge} className="min-h-0 flex-1 overflow-y-auto px-4 py-4">
        {creation ? (
          <CreationRapideDossier client={client} credit={credit} onFermer={() => setCreation(false)} />
        ) : onglet === 'infos' ? (
          <div className="flex flex-col gap-3">
            <Carte titre="Coordonnées (Odoo)">
              <Ligne icon={<FiPhone size={12} />} label="Téléphone" valeur={client.telephone} />
              <Ligne icon={<FiMessageCircle size={12} />} label="WhatsApp" valeur={client.whatsapp} />
              <Ligne icon={<FiMail size={12} />} label="Email" valeur={client.email} />
              <Ligne icon={<FiMapPin size={12} />} label="Adresse" valeur={client.adresse} vide="Non renseignée" />
            </Carte>
            <Carte titre="Dernier contact">
              {contact ? (
                <>
                  <Ligne icon={<FiUser size={12} />} label="Contact principal" valeur={contact.contactPrincipal} />
                  <Ligne icon={<FiMessageCircle size={12} />} label="WhatsApp" valeur={contact.whatsapp} />
                  <p className="text-2xs text-slate-400">Dossier n° {contact.numeroDossier} · {formatDate(contact.date)}</p>
                </>
              ) : (
                <p className="text-xs italic text-slate-400">Aucun dossier pour ce client.</p>
              )}
            </Carte>
            <Carte titre="Responsable">
              <Ligne icon={<FiUser size={12} />} label="Agent assigné" valeur={agent} vide="Aucun agent assigné" />
            </Carte>
          </div>
        ) : onglet === 'profil' ? (
          <ProfilClientCarte cible="FACTURE" clientId={client.id} />
        ) : onglet === 'notes' ? (
          <ClientNotesSection clientType="FACTURE" clientId={client.id} candidats={beneficiairesRefs} module={moduleDossier} />
        ) : onglet === 'beneficiaires' ? (
          !nbBenef ? (
            <p className="py-8 text-center text-xs italic text-slate-400">Aucun bénéficiaire.</p>
          ) : (
            <ul className="flex flex-col gap-2">
              {client.beneficiaires.map(({ clientBeneficiaire: b }) => {
                const estOuvert = benefOuvert === b.id;
                return (
                  <li key={b.id} className={`rounded-xl border bg-white ${estOuvert ? 'border-slate-300 shadow-sm' : 'border-slate-200'}`}>
                    <div className="flex items-center gap-2 px-3 py-2">
                      <button
                        onClick={() => setBenefOuvert(estOuvert ? null : b.id)}
                        aria-expanded={estOuvert}
                        className="flex min-w-0 flex-1 items-center gap-2 text-left"
                      >
                        {estOuvert ? <FiChevronDown size={13} className="shrink-0 text-slate-400" /> : <FiChevronRight size={13} className="shrink-0 text-slate-400" />}
                        <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-2xs font-bold ${AVATAR[b.typeClient] ?? AVATAR.SIMPLE}`}>
                          {initiales(b.libelle)}
                        </span>
                        <span className="min-w-0">
                          <span className="block truncate text-sm font-medium text-slate-800">{b.libelle}</span>
                          <span className="block font-mono text-2xs text-slate-400">
                            {b.code}{b.statut === 'INACTIF' && <span className="ml-1.5 font-sans text-red-400">inactif</span>}
                          </span>
                        </span>
                      </button>
                      <TypeClientBadge type={b.typeClient} />
                    </div>
                    {estOuvert && (
                      <div className="flex flex-col gap-3 border-t border-slate-100 px-3 py-3">
                        <div>
                          <p className="mb-1 text-2xs font-medium uppercase tracking-wide text-slate-500">Notes</p>
                          <ClientNotesSection clientType="BENEFICIAIRE" clientId={b.id} candidats={[factureRef]} compact module={moduleDossier} />
                        </div>
                        <div>
                          <p className="text-2xs font-medium uppercase tracking-wide text-slate-500">Préférences de service</p>
                          <PreferencesBeneficiaire beneficiaireId={b.id} />
                        </div>
                        <div className="flex flex-wrap gap-1.5 border-t border-slate-100 pt-2">
                          <button
                            onClick={() => { dispatch(closeClientPanel()); navigate(cheminHistorique('BENEFICIAIRE', b.id)); }}
                            className="flex items-center gap-1 rounded-md bg-slate-100 px-2 py-1 text-2xs font-semibold text-slate-600 hover:bg-slate-200 hover:text-slate-900"
                          >
                            <FiClock size={11} /> Historique
                          </button>
                          <button
                            onClick={() => navigate(`/dossiers-communs/client-beneficiaire/${b.id}/infos`)}
                            className="flex items-center gap-1 rounded-md bg-slate-100 px-2 py-1 text-2xs font-semibold text-slate-600 hover:bg-slate-200 hover:text-slate-900"
                          >
                            <FiExternalLink size={11} /> Fiche passager
                          </button>
                        </div>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          )
        ) : onglet === 'historique' ? (
          <HistoriqueApercu clientType="FACTURE" clientId={client.id} />
        ) : (
          <CreditClientBloc etat={credit} />
        )}
      </div>
    </div>
  );
}
