import type React from "react";
import { FiCheck, FiSend, FiArrowRight, FiUserCheck, FiCheckCircle, FiFileText } from "react-icons/fi";
import type { BilletLigne } from "../../../../../../app/front_office/billetSlice";
import {
  CLASSES_TON,
  estTerminee,
  libelleDossier,
  motifBlocageApprouver,
  motifBlocageEmettre,
  texteResumeLignes,
} from "./utils/billetStatuts";

interface BilletActionsProps {
  billet: any;
  // Toutes les lignes du dossier (y compris annulées et frais) : les règles portent sur l'ensemble
  lignes: BilletLigne[];
  // Envoi à Odoo en cours (jusqu'à ~10 s) : bouton concerné désactivé
  envoiEnCours?: 'VENTE' | 'ACHAT' | null;
  onApprouver: (billetId: string) => void;
  onShowEmission: () => void;
  /** Limite de crédit dépassée : messages de blocage (null = autorisé) */
  blocageVente?: string | null;
  blocageEmission?: string | null;
  onAnnulerReservation?: () => void;     // ← nouveau
  onAnnulerEmission?: () => void;        // ← nouveau
  /** Onglet du dossier : Réservation (envoi à Odoo de la vente) ou Émission (achat). Absent : les deux. */
  mode?: 'reservation' | 'emission';
  /** « Envoyer au client » (lignes confirmées, ou renvoi des lignes déjà envoyées) : absent, pas de bouton */
  onEnvoyerClient?: (lignes: BilletLigne[]) => void;
  /** « Accord du client » (lignes envoyées au client) : absent, pas de bouton */
  onAccordClient?: (lignes: BilletLigne[]) => void;
  /** « Transformer en émission » (lignes validées par Odoo) : absent, pas de bouton */
  onTransformerEmission?: (lignes: BilletLigne[]) => void;
  /** Boutons fournis par la page parente, en fin de ligne (PDF client / direction de la réservation) */
  actionsFin?: React.ReactNode;
  /** Choix des lignes à envoyer à Odoo ouvert (bandeau bleu) : ce bouton-ci est grisé, l'envoi se fait depuis le bandeau */
  choixOdooOuvert?: boolean;
}

// Composant de bouton réutilisable pour garder le code propre
const ActionButton = ({
  onClick,
  disabled,
  icon: Icon,
  label,
  variant = "blue",
  motif,
}: {
  onClick: () => void;
  disabled: boolean;
  icon: any;
  label: string;
  variant?: "amber" | "emerald" | "blue" | "purple" | "cyan" | "indigo";
  // Raison du blocage, en infobulle (sur le span : un bouton désactivé n'affiche pas toujours son title)
  motif?: string | null;
}) => {
  const themes = {
    amber:   "text-amber-700 bg-amber-50 border-amber-200 hover:bg-amber-100 hover:border-amber-300",
    emerald: "text-emerald-700 bg-emerald-50 border-emerald-200 hover:bg-emerald-100 hover:border-emerald-300",
    blue:    "text-blue-700 bg-blue-50 border-blue-200 hover:bg-blue-100 hover:border-blue-300",
    purple:  "text-purple-700 bg-purple-50 border-purple-200 hover:bg-purple-100 hover:border-purple-300",
    cyan:    "text-cyan-700 bg-cyan-50 border-cyan-200 hover:bg-cyan-100 hover:border-cyan-300",
    indigo:  "text-indigo-700 bg-indigo-50 border-indigo-200 hover:bg-indigo-100 hover:border-indigo-300",
  };

  return (
    <span title={disabled && motif ? motif : undefined}>
      <button
        disabled={disabled}
        onClick={onClick}
        className={`
          flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-bold transition-all duration-200 border shadow-sm
          active:scale-95
          ${disabled
            ? "bg-slate-50 text-slate-300 border-slate-100 cursor-not-allowed shadow-none"
            : themes[variant]}
        `}
      >
        <Icon size={14} className={disabled ? "text-slate-200" : ""} />
        {label}
        {!disabled && <FiArrowRight size={12} className="ml-1 opacity-50" />}
      </button>
    </span>
  );
};

export const BilletActions = ({
  billet,
  lignes,
  envoiEnCours = null,
  onApprouver,
  onShowEmission,
  blocageVente = null,
  blocageEmission = null,
  mode,
  onEnvoyerClient,
  onAccordClient,
  onTransformerEmission,
  actionsFin,
  choixOdooOuvert = false,
}: BilletActionsProps) => {
  // Statut et etatOdoo calculés par le backend : le front ne fait qu'afficher l'état
  const etatDossier = libelleDossier(billet);
  const resume = texteResumeLignes(billet?.resumeLignes);

  // Règles du dossier d'abord, puis la limite de crédit du client
  const motifApprouver = motifBlocageApprouver(billet, lignes) ?? blocageVente;
  const motifEmettre = motifBlocageEmettre(billet, lignes) ?? blocageEmission;

  // Ordre du 2026-12-11 : client d'abord, puis Odoo
  const actives = lignes.filter((l) => !estTerminee(l));
  const aEnvoyerClient = actives.filter((l) => l.etape === 'PRETE');
  const envoyeesClient = actives.filter((l) => l.etape === 'ENVOYEE_CLIENT');
  const valideesOdoo = actives.filter((l) => l.etape === 'VALIDEE_ODOO');

  return (
    <div className="flex flex-wrap gap-2 justify-end items-center">
      <div className="flex flex-col items-end gap-0.5 mr-1">
        <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold border ${CLASSES_TON[etatDossier.ton]}`}>
          {etatDossier.texte}
          {billet?.etatOdoo === 'REJETE' && <span className="font-medium">· À corriger</span>}
        </span>
        {resume && <span className="text-2xs text-slate-500">{resume}</span>}
      </div>

      {/* Dossier annulé : aucun bouton. Facturer / Régler : déclenchés par Odoo, pas de bouton */}
      {billet?.statut !== 'ANNULER' && (
        <>
          {/* Envoyer au client : dès qu'une ligne est confirmée, sans quitter la réservation */}
          {mode !== 'emission' && onEnvoyerClient && (aEnvoyerClient.length > 0 || envoyeesClient.length > 0) && <ActionButton
            label={aEnvoyerClient.length ? `Envoyer au client (${aEnvoyerClient.length})` : 'Renvoyer au client'}
            icon={FiUserCheck}
            variant="cyan"
            onClick={() => onEnvoyerClient(aEnvoyerClient.length ? aEnvoyerClient : envoyeesClient)}
            disabled={envoiEnCours !== null}
          />}

          {/* Accord du client : lignes envoyées que le client accepte, elles pourront partir à Odoo */}
          {mode !== 'emission' && onAccordClient && envoyeesClient.length > 0 && <ActionButton
            label={`Accord du client (${envoyeesClient.length})`}
            icon={FiCheckCircle}
            variant="amber"
            onClick={() => onAccordClient(envoyeesClient)}
            disabled={envoiEnCours !== null}
          />}

          {/* Confirmer (refonte §4.2) : ouvre la sélection des lignes acceptées par le client ; leur vente part à Odoo */}
          {mode !== 'emission' && <ActionButton
            label={envoiEnCours === 'VENTE' ? 'Envoi à Odoo…' : 'Envoyer à Odoo'}
            icon={FiSend}
            variant="blue"
            onClick={() => onApprouver(billet.id)}
            disabled={envoiEnCours !== null || !!motifApprouver || choixOdooOuvert}
            motif={motifApprouver ?? (choixOdooOuvert ? 'Cochez les lignes, puis cliquez sur « Envoyer à Odoo » dans le bandeau bleu' : null)}
          />}

          {/* Transformer en émission : lignes validées par Odoo, elles passent dans l'onglet Émission */}
          {mode !== 'emission' && onTransformerEmission && valideesOdoo.length > 0 && <ActionButton
            label={`Transformer en émission (${valideesOdoo.length})`}
            icon={FiFileText}
            variant="indigo"
            onClick={() => onTransformerEmission(valideesOdoo)}
            disabled={envoiEnCours !== null}
          />}

          {/* Envoie à Odoo les achats : toutes les lignes actives ont leurs numéros de billet */}
          {mode !== 'reservation' && <ActionButton
            label={envoiEnCours === 'ACHAT' ? 'Envoi à Odoo…' : 'Émettre'}
            icon={FiCheck}
            variant="purple"
            onClick={onShowEmission}
            disabled={envoiEnCours !== null || !!motifEmettre}
            motif={motifEmettre}
          />}

        </>
      )}

      {actionsFin}
    </div>
  );
};
