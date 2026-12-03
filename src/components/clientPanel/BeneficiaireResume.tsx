// Fiche d'un client bénéficiaire dans le panneau (FRONTEND_PROMPT_NOTES_BENEFICIAIRE_DIRECT.md).
// Plus légère que la fiche facturé : pas de crédit, pas de création de dossier.
//   en-tête fixe (identité), puis Infos · Notes · Clients facturés.
// Données :
//   • GET /client-beneficiaires/:id                              → identité + factures[].clientFacture ;
//   • GET /clientbeneficiaire-infos/clientbeneficiaire/:id       → documents de voyage, téléphone, naissance…
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useDispatch } from 'react-redux';
import {
  FiPhone, FiMessageCircle, FiUser, FiCalendar, FiFlag, FiChevronRight, FiPaperclip,
  FiExternalLink, FiInfo, FiSliders, FiFileText, FiBriefcase, FiLoader,
} from 'react-icons/fi';
import axiosInstance from '../../service/Axios';
import { API_URL } from '../../service/env';
import type { AppDispatch } from '../../app/store';
import { selectPanelClientFacture } from '../../app/front_office/clientPanelSlice';
import type { ClientBeneficiaireInfo } from '../../app/portail_client/clientBeneficiaireInfosSlice';
import TypeClientBadge from '../ui/TypeClientBadge';
import CategorieClientVedette from '../ui/CategorieClientVedette';
import { styleCategorie } from '../ui/categorieClient';
import Skeleton from '../ui/Skeleton';
import ClientNotesSection from './notes/ClientNotesSection';
import { messageErreur, type ClientRef } from './notes/clientNotes';
import PreferencesBeneficiaire from './PreferencesBeneficiaire';
import ProfilClientCarte from '../profilClient/ProfilClientCarte';
import CartesFideliteBeneficiaire from './CartesFideliteBeneficiaire';
import { useContexteDossier } from './useContexteDossier';
import { AVATAR, initiales, formatDate, DOC_LABEL, CATEGORIE_LABEL, validite } from './ficheUtils';
import { BoutonHistorique, Carte, FOND_ENTETE_FICHE, Ligne, OngletsFiche, type OngletFiche } from './FicheBlocs';
import HistoriqueApercu from './historique/HistoriqueApercu';

type Onglet = 'infos' | 'profil' | 'notes' | 'factures' | 'historique';

interface FactureLiee { id: string; code: string; libelle: string; statut: string; typeClient?: string | null }

interface BeneficiairePanel {
  id: string;
  code: string;
  libelle: string;
  statut: string;
  typeClient?: string | null;
  factures?: { clientFacture: FactureLiee }[];
  /** Nationalités de la personne (profil client lot 3) */
  nationalitePrincipale?: string | null;
  nationaliteSecondaire?: string | null;
}

/** Lien du fichier joint d'un document (même construction que la page Documents clients) */
const urlPieceJointe = (chemin: string) =>
  /^https?:\/\//.test(chemin) ? chemin : `${API_URL}/${chemin.replace(/^\//, '')}`;

export default function BeneficiaireResume({ beneficiaireId }: { beneficiaireId: string }) {
  const navigate = useNavigate();
  const dispatch = useDispatch<AppDispatch>();
  const moduleDossier = useContexteDossier()?.module ?? null;
  const [onglet, setOnglet] = useState<Onglet>('infos');
  const [benef, setBenef] = useState<BeneficiairePanel | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const [infos, setInfos] = useState<{ loading: boolean; items: ClientBeneficiaireInfo[]; erreur: string | null }>(
    { loading: true, items: [], erreur: null },
  );
  const [essai, setEssai] = useState(0);

  useEffect(() => {
    let cancelled = false;
    axiosInstance
      .get(`/client-beneficiaires/${beneficiaireId}`)
      .then((res) => {
        if (!res.data.success || !res.data.data) throw { response: { data: { message: res.data.message } } };
        if (!cancelled) setBenef(res.data.data as BeneficiairePanel);
      })
      .catch((err) => { if (!cancelled) setErreur(messageErreur(err, 'Bénéficiaire introuvable')); });

    axiosInstance
      .get(`/clientbeneficiaire-infos/clientbeneficiaire/${beneficiaireId}`)
      .then((res) => {
        const items = (res.data.success ? res.data.data : []) as ClientBeneficiaireInfo[];
        // Le plus récent d'abord : c'est lui qui donne l'identité et le téléphone.
        items.sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
        if (!cancelled) setInfos({ loading: false, items, erreur: null });
      })
      .catch(() => { if (!cancelled) setInfos({ loading: false, items: [], erreur: 'Informations indisponibles' }); });

    return () => { cancelled = true; };
  }, [beneficiaireId, essai]);

  if (erreur) {
    return (
      <div className="flex flex-col items-center gap-3 px-4 py-10 text-center">
        <p className="text-sm text-red-500">{erreur}</p>
        <button onClick={() => { setErreur(null); setEssai((n) => n + 1); }} className="text-xs font-semibold text-slate-600 underline">Réessayer</button>
      </div>
    );
  }

  if (!benef) {
    return (
      <div className="flex flex-col gap-3 px-4 py-4">
        <div className="flex items-center gap-3">
          <Skeleton className="h-11 w-11 rounded-xl" />
          <div className="flex flex-1 flex-col gap-2">
            <Skeleton className="h-4 w-3/4" />
            <Skeleton className="h-3 w-1/2" />
          </div>
        </div>
        <Skeleton className="h-8 w-full" />
        <Skeleton className="h-28 w-full" />
      </div>
    );
  }

  const factures = (benef.factures ?? []).map((f) => f.clientFacture).filter(Boolean);
  // Une note du bénéficiaire peut être liée à ses facturés actifs (règle cas B).
  const facturesRefs: ClientRef[] = factures
    .filter((f) => f.statut !== 'INACTIF')
    .map((f) => ({ clientType: 'FACTURE', clientId: f.id, code: f.code, libelle: f.libelle }));
  const principal = infos.items[0];
  // Toutes les nationalités, sans doublon : celles de la fiche (principale, secondaire) puis celles des documents
  // (double nationalité = un passeport par pays). L'OCI n'est pas une nationalité : exclu.
  const nationalites = (() => {
    const vues = new Map<string, string>();
    const sources = [
      benef.nationalitePrincipale,
      benef.nationaliteSecondaire,
      ...infos.items.filter((d) => d.typeDoc !== 'OCI').map((d) => d.nationalite),
    ];
    for (const n of sources) {
      const t = (n ?? '').trim();
      const cle = t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
      if (t && !vues.has(cle)) vues.set(cle, t);
    }
    return [...vues.values()];
  })();
  const nomComplet = principal ? [principal.prenom, principal.nom].filter(Boolean).join(' ') : null;

  const categorie = styleCategorie(benef.typeClient);
  const IconeCategorie = categorie.icone;

  const ONGLETS: OngletFiche<Onglet>[] = [
    { id: 'infos', label: 'Infos', icon: <FiInfo size={14} /> },
    { id: 'profil', label: 'Profil', icon: <FiSliders size={14} /> },
    { id: 'notes', label: 'Notes', icon: <FiFileText size={14} /> },
    { id: 'factures', label: 'Clients facturés', icon: <FiBriefcase size={14} />, pastille: factures.length || undefined },
  ];

  return (
    <div className="flex h-full min-h-0 flex-col">
      {/* ── En-tête fixe ── */}
      <div className={`relative shrink-0 border-b border-slate-200 px-4 pb-3 pt-4 ${FOND_ENTETE_FICHE}`}>
        {/* Liseré à la couleur de la catégorie du client */}
        <span className={`absolute inset-x-0 top-0 h-1 bg-gradient-to-r ${categorie.lisere}`} aria-hidden="true" />
        <div className="flex items-start gap-3">
          <span className="relative shrink-0">
            <span className={`flex h-11 w-11 items-center justify-center rounded-full text-sm font-bold ring-offset-2 ${categorie.anneau} ${AVATAR[benef.typeClient ?? 'SIMPLE'] ?? AVATAR.SIMPLE}`}>
              {initiales(benef.libelle)}
            </span>
            {categorie.rang > 0 && (
              <span className={`absolute -bottom-1.5 -right-1.5 flex h-5 w-5 items-center justify-center rounded-full ring-2 ring-white ${categorie.pastille}`} aria-hidden="true">
                <IconeCategorie size={11} strokeWidth={2.5} />
              </span>
            )}
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex items-start gap-2">
              <h2 className="min-w-0 flex-1 truncate text-base font-bold leading-tight text-slate-900" title={benef.libelle}>{benef.libelle}</h2>
              <BoutonHistorique actif={onglet === 'historique'} onClick={() => setOnglet((o) => (o === 'historique' ? 'infos' : 'historique'))} />
            </div>
            <CategorieClientVedette type={benef.typeClient} className="mt-1.5" />
            <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-2xs">
              <span className="rounded border border-ciel/40 bg-ciel-clair px-1.5 py-0.5 font-semibold text-cyan-800">Bénéficiaire</span>
              <span className="font-mono text-slate-500">{benef.code}</span>
              {benef.statut === 'INACTIF' && (
                <span className="rounded border border-red-200 bg-red-50 px-1.5 py-0.5 font-semibold text-red-600">Inactif</span>
              )}
            </div>
          </div>
        </div>
      </div>

      <OngletsFiche onglets={ONGLETS} actif={onglet} onChange={setOnglet} />

      {/* ── Contenu ── */}
      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4">
        {onglet === 'infos' ? (
          <div className="flex flex-col gap-3">
            {infos.loading ? (
              <p className="flex items-center gap-1.5 py-2 text-xs text-slate-400"><FiLoader className="animate-spin" size={12} /> Chargement…</p>
            ) : infos.erreur ? (
              <p className="py-2 text-xs text-red-400">{infos.erreur}</p>
            ) : (
              <>
                <Carte titre="Identité">
                  <Ligne icon={<FiUser size={12} />} label="Nom complet" valeur={nomComplet} />
                  <Ligne icon={<FiCalendar size={12} />} label="Date de naissance" valeur={principal?.dateNaissance ? formatDate(principal.dateNaissance) : null} vide="Non renseignée" />
                  {/* Toutes les nationalités (fiche + documents), ex. « Malagasy · Canadienne » pour un double passeport */}
                  <Ligne icon={<FiFlag size={12} />} label={nationalites.length > 1 ? 'Nationalités' : 'Nationalité'}
                    valeur={nationalites.length ? nationalites.join(' · ') : null} vide="Non renseignée" />
                  {principal?.clientType && (
                    <p className="text-2xs text-slate-400">Catégorie : {CATEGORIE_LABEL[principal.clientType] ?? principal.clientType}</p>
                  )}
                </Carte>
                <Carte titre="Coordonnées">
                  <Ligne icon={<FiPhone size={12} />} label="Téléphone" valeur={principal?.tel} />
                  <Ligne icon={<FiMessageCircle size={12} />} label="WhatsApp" valeur={principal?.whatsapp} />
                </Carte>
                <Carte titre="Documents de voyage">
                  {infos.items.length === 0 ? (
                    <p className="text-xs italic text-slate-400">Aucun document enregistré.</p>
                  ) : (
                    <ul className="flex flex-col divide-y divide-slate-100">
                      {infos.items.map((d) => {
                        const v = validite(d.dateValiditeDoc);
                        return (
                          <li key={d.id} className="py-1.5 first:pt-0 last:pb-0">
                            <p className="flex items-center gap-1.5 text-sm text-slate-800">
                              <span className="rounded bg-slate-100 px-1.5 py-0.5 text-2xs font-semibold text-slate-600">{DOC_LABEL[d.typeDoc] ?? d.typeDoc}</span>
                              <span className="truncate font-mono text-xs">{d.referenceDoc || '—'}</span>
                              {d.typeDoc !== 'OCI' && d.nationalite && (
                                <span className="ml-auto shrink-0 text-2xs text-slate-500">{d.nationalite}</span>
                              )}
                            </p>
                            {/* Nom tel qu'inscrit sur le document (peut différer du libellé du client) */}
                            {(d.prenom || d.nom) && (
                              <p className="mt-0.5 truncate text-xs text-slate-700" title="Nom inscrit sur le document">
                                {[d.prenom, d.nom?.toUpperCase()].filter(Boolean).join(' ')}
                              </p>
                            )}
                            {d.typeDoc === 'OCI' && (
                              <p className="mt-0.5 text-2xs font-medium text-amber-700">Pas un document de voyage : utiliser le passeport.</p>
                            )}
                            <div className="mt-0.5 flex items-center gap-2">
                              <p className={`flex-1 text-2xs ${v.classe}`}>{v.texte}</p>
                              {d.document ? (
                                <a href={urlPieceJointe(d.document)} target="_blank" rel="noopener noreferrer"
                                  title={`Ouvrir la pièce jointe (${DOC_LABEL[d.typeDoc] ?? d.typeDoc})`}
                                  className="inline-flex shrink-0 items-center gap-1 rounded-md bg-ciel-clair px-2 py-0.5 text-2xs font-medium text-marine ring-1 ring-ciel/40 hover:bg-ciel/20">
                                  <FiPaperclip size={11} /> Pièce jointe
                                </a>
                              ) : (
                                <span className="shrink-0 text-2xs italic text-slate-400">Pas de pièce jointe</span>
                              )}
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </Carte>
              </>
            )}
            <CartesFideliteBeneficiaire beneficiaireId={benef.id} />
            <Carte titre="Préférences de service">
              <PreferencesBeneficiaire beneficiaireId={benef.id} />
            </Carte>
            <div className="flex flex-wrap gap-1.5">
              <button
                onClick={() => navigate(`/dossiers-communs/client-beneficiaire/${benef.id}/infos`)}
                className="flex items-center gap-1 rounded-md bg-slate-100 px-2 py-1 text-2xs font-semibold text-slate-600 hover:bg-slate-200 hover:text-slate-900"
              >
                <FiExternalLink size={11} /> Fiche passager
              </button>
            </div>
          </div>
        ) : onglet === 'profil' ? (
          <ProfilClientCarte cible="BENEFICIAIRE" clientId={benef.id} />
        ) : onglet === 'historique' ? (
          <HistoriqueApercu clientType="BENEFICIAIRE" clientId={benef.id} />
        ) : onglet === 'notes' ? (
          <ClientNotesSection clientType="BENEFICIAIRE" clientId={benef.id} candidats={facturesRefs} module={moduleDossier} />
        ) : factures.length === 0 ? (
          <p className="py-8 text-center text-xs italic text-slate-400">Ce bénéficiaire n’est rattaché à aucun client facturé.</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {factures.map((f) => (
              <li key={f.id}>
                <button
                  onClick={() => dispatch(selectPanelClientFacture(f.id))}
                  className="flex w-full items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-left hover:border-slate-300 hover:shadow-sm"
                  title="Ouvrir la fiche de ce client facturé"
                >
                  <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-2xs font-bold ${AVATAR[f.typeClient ?? 'SIMPLE'] ?? AVATAR.SIMPLE}`}>
                    {initiales(f.libelle)}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium text-slate-800">{f.libelle}</span>
                    <span className="block font-mono text-2xs text-slate-400">
                      {f.code}{f.statut === 'INACTIF' && <span className="ml-1.5 font-sans text-red-400">inactif</span>}
                    </span>
                  </span>
                  <TypeClientBadge type={f.typeClient} />
                  <FiChevronRight size={14} className="shrink-0 text-slate-400" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
