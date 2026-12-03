// Profilage d'un client bénéficiaire (Base de données → détail).
// Même présentation que les pages récentes (État de vente) : en-tête compact sur une ligne, onglets soulignés,
// fond slate. Reprend aussi les blocs de la fiche client du panneau : coordonnées, documents de voyage,
// préférences de service, notes, clients facturés rattachés et historique.
import { useEffect, useState, type ReactNode } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { useDispatch, useSelector } from "react-redux";
import { FiArrowLeft, FiAlertCircle, FiLoader, FiPhone, FiMessageCircle, FiCalendar, FiFlag, FiUser, FiChevronRight } from "react-icons/fi";
import type { RootState, AppDispatch } from "../../../../../app/store";
import { fetchClientBeneficiaireDetail } from "../../../../../app/front_office/parametre_baseDonnee/clientBeneficiaireDetailSlice";
import { ouvrirClientPanelSur } from "../../../../../app/front_office/clientPanelSlice";
import axiosInstance from "../../../../../service/Axios";
import TypeClientBadge from "../../../../../components/ui/TypeClientBadge";
import ClientNotesSection from "../../../../../components/clientPanel/notes/ClientNotesSection";
import type { ClientRef } from "../../../../../components/clientPanel/notes/clientNotes";
import HistoriqueApercu from "../../../../../components/clientPanel/historique/HistoriqueApercu";
import PreferencesBeneficiaire from "../../../../../components/clientPanel/PreferencesBeneficiaire";
import { Carte, Ligne } from "../../../../../components/clientPanel/FicheBlocs";
import { AVATAR, CATEGORIE_LABEL, DOC_LABEL, formatDate, initiales, validite } from "../../../../../components/clientPanel/ficheUtils";
import TabProfil from "./TabProfil";
import TabVisa from "./TabVisa";
import TabAssurance from "./TabAssurance";
import { formatStatut } from "../../../../../utils/statut";

type Onglet = "profil" | "notes" | "factures" | "historique" | "visa" | "assurance";

interface FactureLiee { id: string; code: string; libelle: string; statut: string; typeClient?: string | null }
interface BeneficiaireResume { typeClient?: string | null; factures?: { clientFacture: FactureLiee }[] }

const PageDetailClient = () => {
  const { clientId } = useParams();
  const navigate = useNavigate();
  const dispatch = useDispatch<AppDispatch>();
  const { data, loading, error } = useSelector((s: RootState) => s.clientBeneficiaireDetail);
  const [onglet, setOnglet] = useState<Onglet>("profil");

  // Type de client et clients facturés rattachés (absents du détail complet)
  const [resume, setResume] = useState<BeneficiaireResume | null>(null);

  useEffect(() => {
    if (!clientId) return;
    dispatch(fetchClientBeneficiaireDetail(clientId));
    let annule = false;
    axiosInstance
      .get(`/client-beneficiaires/${clientId}`)
      .then((res) => { if (!annule && res.data?.success) setResume(res.data.data as BeneficiaireResume); })
      .catch(() => { /* bloc « Clients facturés » vide : le reste de la page s'affiche */ });
    return () => { annule = true; };
  }, [clientId, dispatch]);

  const enCours = loading || (!!data && data.id !== clientId);

  if (enCours) return (
    <div className="flex h-full items-center justify-center gap-3 bg-slate-50 text-slate-400">
      <FiLoader size={18} className="animate-spin text-slate-500" /> <span className="text-sm">Chargement du profil…</span>
    </div>
  );

  if (error || !data) return (
    <div className="flex h-full items-center justify-center bg-slate-50 p-6">
      <div className="flex items-center gap-3 rounded-lg border border-red-100 bg-red-50 px-4 py-3 text-tableau text-red-700">
        <FiAlertCircle size={18} /> <span>{error || "Données introuvables."}</span>
      </div>
    </div>
  );

  const infos = data.clientbeneficiaireInfo ?? [];
  const assuranceForms = data.clientAssuranceForm ?? [];
  const personnes = infos.flatMap((i) => i.clientBeneficiaireForm?.clientBeneficiairePerson ?? []);
  // Infos les plus récentes : identité et coordonnées
  const principal = [...infos].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())[0];
  const formulaire = principal?.clientBeneficiaireForm;
  const nomComplet = principal ? [principal.prenom, principal.nom].filter(Boolean).join(" ") : null;

  const factures = (resume?.factures ?? []).map((f) => f.clientFacture).filter(Boolean);
  const facturesRefs: ClientRef[] = factures
    .filter((f) => f.statut !== "INACTIF")
    .map((f) => ({ clientType: "FACTURE", clientId: f.id, code: f.code, libelle: f.libelle }));
  const typeClient = resume?.typeClient ?? null;

  const ONGLETS: { key: Onglet; label: string; compteur?: number }[] = [
    { key: "profil", label: "Profil" },
    { key: "notes", label: "Notes" },
    { key: "factures", label: "Clients facturés", compteur: factures.length },
    { key: "historique", label: "Historique" },
    { key: "visa", label: "Visa", compteur: infos.length },
    { key: "assurance", label: "Assurance", compteur: assuranceForms.length },
  ];

  return (
    <div className="flex h-full flex-col overflow-hidden bg-slate-50 font-sans text-sm text-slate-900">

      {/* ── En-tête : retour, identité et résumé sur une ligne ── */}
      <header className="shrink-0 border-b border-slate-200 bg-white px-4">
        <div className="flex h-14 items-center gap-3">
          <button type="button" onClick={() => navigate(-1)} title="Retour"
            className="rounded-lg p-1.5 text-slate-400 transition-all hover:bg-slate-100 hover:text-slate-900">
            <FiArrowLeft size={16} />
          </button>
          <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-bold ${AVATAR[typeClient ?? "SIMPLE"] ?? AVATAR.SIMPLE}`}>
            {initiales(data.libelle ?? "")}
          </span>
          <div className="min-w-0">
            <h1 className="truncate text-base font-semibold leading-tight tracking-tight text-slate-900" title={data.libelle}>{data.libelle}</h1>
            <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-2xs">
              <span className="text-slate-400">Bénéficiaire</span>
              <span className="font-mono text-slate-500">{data.code}</span>
              <TypeClientBadge type={typeClient} />
              <span className={`rounded border px-1.5 py-0.5 font-semibold ${data.statut === "ACTIF"
                ? "border-emerald-200 bg-emerald-50 text-emerald-700" : "border-red-200 bg-red-50 text-red-600"}`}>
                {formatStatut(data.statut)}
              </span>
            </div>
          </div>

          {/* Résumé, à droite */}
          <p className="ml-auto hidden min-w-0 truncate text-xs text-slate-500 lg:block">
            <span className="font-semibold text-slate-900">{infos.length}</span> dossier{infos.length > 1 ? "s" : ""} visa
            <span className="mx-1.5 text-slate-300">·</span>
            <span className="font-semibold text-slate-900">{assuranceForms.length}</span> assurance{assuranceForms.length > 1 ? "s" : ""}
            <span className="mx-1.5 text-slate-300">·</span>
            <span className="font-semibold text-slate-900">{personnes.length}</span> personne{personnes.length > 1 ? "s" : ""} liée{personnes.length > 1 ? "s" : ""}
            <span className="mx-1.5 text-slate-300">·</span>
            Créé le {formatDate(data.dateCreation)}
          </p>
        </div>

        {/* Onglets soulignés */}
        <nav className="-mb-px flex h-10 items-stretch gap-5 overflow-x-auto">
          {ONGLETS.map((o) => (
            <button key={o.key} type="button" onClick={() => setOnglet(o.key)}
              className={`relative flex items-center gap-1.5 whitespace-nowrap text-tableau font-medium transition-colors ${onglet === o.key ? "text-slate-900" : "text-slate-400 hover:text-slate-700"}`}>
              {o.label}
              {o.compteur !== undefined && o.compteur > 0 && (
                <span className={`rounded-full px-1.5 text-2xs font-semibold ${onglet === o.key ? "bg-slate-900 text-white" : "bg-slate-100 text-slate-500"}`}>{o.compteur}</span>
              )}
              <span className={`absolute inset-x-0 bottom-0 h-0.5 rounded-full ${onglet === o.key ? "bg-slate-900" : "bg-transparent"}`} />
            </button>
          ))}
        </nav>
      </header>

      <main className="min-h-0 flex-1 overflow-y-auto px-4 py-3">
        {onglet === "profil" && (
          <div className="grid gap-3 xl:grid-cols-[minmax(0,1fr)_340px]">
            <div className="min-w-0 overflow-hidden rounded-xl border border-slate-200 bg-white">
              {clientId && <TabProfil clientId={clientId} />}
            </div>

            {/* Colonne : ce que montre la fiche client du panneau */}
            <aside className="flex flex-col gap-3">
              <Carte titre="Identité">
                <Ligne icon={<FiUser size={12} />} label="Nom complet" valeur={nomComplet} />
                <Ligne icon={<FiCalendar size={12} />} label="Date de naissance"
                  valeur={principal?.clientBeneficiaireForm?.dateNaissance ? formatDate(principal.clientBeneficiaireForm.dateNaissance) : null} vide="Non renseignée" />
                <Ligne icon={<FiFlag size={12} />} label="Nationalité" valeur={principal?.nationalite || formulaire?.nationalite} vide="Non renseignée" />
                {(principal as { clientType?: string } | undefined)?.clientType && (
                  <p className="text-2xs text-slate-400">
                    Catégorie : {CATEGORIE_LABEL[(principal as { clientType?: string }).clientType!] ?? (principal as { clientType?: string }).clientType}
                  </p>
                )}
              </Carte>
              <Carte titre="Coordonnées">
                <Ligne icon={<FiPhone size={12} />} label="Téléphone" valeur={principal?.tel || formulaire?.numero} />
                <Ligne icon={<FiMessageCircle size={12} />} label="WhatsApp" valeur={(principal as { whatsapp?: string } | undefined)?.whatsapp} />
                {formulaire?.email && <Ligne icon={<FiUser size={12} />} label="Email" valeur={formulaire.email} />}
              </Carte>
              <Carte titre="Documents de voyage">
                {infos.length === 0 ? (
                  <p className="text-xs italic text-slate-400">Aucun document enregistré.</p>
                ) : (
                  <ul className="flex flex-col divide-y divide-slate-100">
                    {infos.map((d) => {
                      const v = validite(d.dateValiditeDoc);
                      return (
                        <li key={d.id} className="py-1.5 first:pt-0 last:pb-0">
                          <p className="flex items-center gap-1.5 text-sm text-slate-800">
                            <span className="rounded bg-slate-100 px-1.5 py-0.5 text-2xs font-semibold text-slate-600">{DOC_LABEL[d.typeDoc] ?? d.typeDoc}</span>
                            <span className="truncate font-mono text-xs">{d.referenceDoc || "—"}</span>
                          </p>
                          <p className={`mt-0.5 text-2xs ${v.classe}`}>{v.texte}</p>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </Carte>
              <Carte titre="Préférences de service">
                <PreferencesBeneficiaire beneficiaireId={data.id} />
              </Carte>
            </aside>
          </div>
        )}

        {onglet === "notes" && (
          <section className="max-w-3xl rounded-xl border border-slate-200 bg-white p-4">
            <ClientNotesSection clientType="BENEFICIAIRE" clientId={data.id} candidats={facturesRefs} />
          </section>
        )}

        {onglet === "factures" && (
          factures.length === 0 ? (
            <Vide>Ce bénéficiaire n’est rattaché à aucun client facturé.</Vide>
          ) : (
            <ul className="grid max-w-5xl gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {factures.map((f) => (
                <li key={f.id}>
                  <button type="button" onClick={() => dispatch(ouvrirClientPanelSur(f.id))} title="Ouvrir la fiche de ce client facturé"
                    className="flex w-full items-center gap-2.5 rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-left transition-shadow hover:border-slate-300 hover:shadow-sm">
                    <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-2xs font-bold ${AVATAR[f.typeClient ?? "SIMPLE"] ?? AVATAR.SIMPLE}`}>
                      {initiales(f.libelle)}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium text-slate-800">{f.libelle}</span>
                      <span className="block font-mono text-2xs text-slate-400">
                        {f.code}{f.statut === "INACTIF" && <span className="ml-1.5 font-sans text-red-400">inactif</span>}
                      </span>
                    </span>
                    <TypeClientBadge type={f.typeClient} />
                    <FiChevronRight size={14} className="shrink-0 text-slate-400" />
                  </button>
                </li>
              ))}
            </ul>
          )
        )}

        {onglet === "historique" && (
          <section className="max-w-3xl rounded-xl border border-slate-200 bg-white p-4">
            <HistoriqueApercu clientType="BENEFICIAIRE" clientId={data.id} />
          </section>
        )}

        {onglet === "visa" && (
          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white"><TabVisa infos={infos} /></div>
        )}
        {onglet === "assurance" && (
          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white"><TabAssurance assuranceForms={assuranceForms} /></div>
        )}
      </main>
    </div>
  );
};

const Vide = ({ children }: { children: ReactNode }) => (
  <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-slate-200 bg-white py-12 text-tableau text-slate-400">
    {children}
  </div>
);

export default PageDetailClient;
