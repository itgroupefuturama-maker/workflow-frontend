// src/components/modals/EmissionModal.tsx
import React, { useState, useEffect } from 'react';
import { FiX } from 'react-icons/fi';
import { toast } from '../Toast/toast';
import { useEscapeKey } from '../../hooks/useEscapeKey';
import { ChampPreuve, MiniaturePreuve } from '../ui/Preuve';
import { telechargerPreuve } from '../ui/preuveFichier';
import { Download } from 'lucide-react';
import type { BilletEntete, BilletLigne } from '../../app/front_office/billetSlice';
import { useBilletPassagerPdf } from '../../pages/front_office/dossiers-communs/module.pdf/pdf.generation/hooks/usePdfGenerator';
import FenetreBilletPdf from '../../pages/front_office/dossiers-communs/module.ticketing/ticketing.sous.module/components.billet/FenetreBilletPdf';
import { buildBilletData, collectExigences } from '../../pages/front_office/dossiers-communs/module.ticketing/ticketing.sous.module/components.billet/utils/billetPassagerPdf';
import { groupeDeLigne } from '../../pages/front_office/dossiers-communs/module.ticketing/ticketing.sous.module/components.billet/utils/packageLigne';

interface PassagerEmission {
  billetId: string;           // ID du billet (de la table billet)
  infoId: string;             // clientbeneficiaireInfoId
  nomComplet: string;
  numeroBillet: string;
  /** Nouvel e-billet choisi par l'agent (envoyé avec nouveauPjBillet: true) */
  pjBillet: File | null;
  /** E-billet déjà enregistré (chemin serveur) : gardé tel quel s'il n'est pas remplacé */
  pjExistant: string | null;
}

interface EmissionModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (data: any) => void;
  ligne: any;
  numeroBillet?: string;      // plus vraiment utilisé car multi
  // Requête en cours : bouton d'envoi bloqué (évite le double envoi)
  loading?: boolean;
  /** Billet (en-tête) : nécessaire pour générer le billet agence (PDF) */
  billetEntete?: BilletEntete | null;
  /** Retour d'un aller-retour : ligne billet de l'aller (taux et preuve d'achat repris) */
  ligneAller?: BilletLigne | null;
}

// Formatage des montants (séparateur de milliers, "—" si vide)
const fmt = (value: any, suffix = '') => {
  if (value === null || value === undefined || value === '') return '—';
  const n = Number(value);
  const txt = isNaN(n) ? String(value) : n.toLocaleString('fr-FR');
  return suffix ? `${txt} ${suffix}` : txt;
};

// Correction (ligne déjà CLOTURER) : on repart du taux saisi ; ligne de package : taux figé du package
const tauxInitial = (
  l: { emissionTauxChange?: number | null; resaTauxEchange?: number | null } | null | undefined,
  tauxPackage: number | null,
) => tauxPackage || l?.emissionTauxChange || l?.resaTauxEchange || 4850;

const EmissionModal: React.FC<EmissionModalProps> = ({
  isOpen,
  onClose,
  onSubmit,
  ligne,
  loading = false,
  billetEntete,
  ligneAller,
}) => {
  // Retour d'un aller-retour : prix compris dans l'aller ; taux et preuve d'achat de l'aller, pas de saisie
  const estRetour = !!ligne?.billetLigneAllerId && !!ligneAller;
  const tauxAller = estRetour ? Number(ligneAller.emissionTauxChange) || Number(ligneAller.resaTauxEchange) || null : null;
  const [preparation, setPreparation] = useState(false);
  // La preuve de l'aller n'a pas pu être téléchargée : l'agent la joint à la main
  const [preuveAllerIntrouvable, setPreuveAllerIntrouvable] = useState(false);
  const repriseAller = estRetour && !ligne?.preuveAchat && !preuveAllerIntrouvable;
  // Billet agence (PDF) : aperçu, ou génération jointe comme e-billet du passager
  const { preview: apercuPdf, generateFile, loading: pdfLoading } = useBilletPassagerPdf();
  const [pdfPassager, setPdfPassager] = useState<number | null>(null);
  // Ligne de package (FRONTEND_PROMPT_PACKAGE_BILLET_LOT4.md §2) : émise au taux figé du package,
  // le taux envoyé est ignoré par le backend ; on envoie quand même celui du package.
  const groupePackage = groupeDeLigne(ligne, billetEntete);
  const tauxPackage = groupePackage ? Number(groupePackage.tauxEchange) || null : (tauxAller ?? null);
  const [tauxChange, setTauxChange] = useState<number | ''>(tauxInitial(ligne, tauxPackage));
  const [passagers, setPassagers] = useState<PassagerEmission[]>([]);
  // Justificatif du paiement à la compagnie (un par ligne)
  const [preuveAchat, setPreuveAchat] = useState<File | null>(null);
  // Correction : ligne déjà émise → tous les fichiers sont facultatifs (l'existant est gardé)
  const estCorrection = ligne?.statut === 'CLOTURER';

  useEffect(() => {
    if (!isOpen || !ligne?.billet?.length) return;

    setTauxChange(tauxInitial(ligne, tauxPackage));
    setPreuveAchat(null);
    setPassagers(
      ligne.billet.map((b: any) => {
        const info = b.clientbeneficiaireInfo;
        const nom = `${info.prenom || ''} ${info.nom || ''}`.trim() || 'Passager inconnu';
        return {
          billetId: b.id,
          infoId: info.id,
          nomComplet: nom,
          numeroBillet: b.numeroBillet ?? '',
          pjBillet: null,
          pjExistant: b.pjBillet ?? null,
        };
      })
    );
    // Plus de retéléchargement des anciens e-billets : grâce à nouveauPjBillet, seuls les fichiers
    // remplacés sont envoyés (FRONTEND_PROMPT_PJ_BILLET_ET_PREUVE_ACHAT.md)
  }, [isOpen, ligne, tauxPackage]);

  // Fermeture avec la touche Échap
  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !loading) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, loading, onClose]);

  const updatePassager = (index: number, patch: Partial<PassagerEmission>) => {
    setPassagers(prev => prev.map((p, i) => (i === index ? { ...p, ...patch } : p)));
  };

  const removePassager = (index: number) => {
    setPassagers(prev => prev.filter((_, i) => i !== index));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading || preparation) return;

    if (passagers.length === 0) {
      toast.warning('Aucun passager à émettre');
      return;
    }

    if (!tauxChange || Number(tauxChange) <= 0) {
      toast.warning('Veuillez saisir un taux de change valide');
      return;
    }

    const sansNumero = passagers.find(p => !p.numeroBillet.trim());
    if (sansNumero) {
      toast.warning(`Le numéro de billet de ${sansNumero.nomComplet} est obligatoire`);
      return;
    }
    // 1re émission : un e-billet par passager et la preuve d'achat sont obligatoires (mêmes messages que le backend)
    if (!estCorrection) {
      const sansEbillet = passagers.find(p => !p.pjBillet && !p.pjExistant);
      if (sansEbillet) {
        toast.warning(`L'e-billet de ${sansEbillet.nomComplet} est obligatoire`);
        return;
      }
      if (!preuveAchat && !ligne?.preuveAchat && !(repriseAller && ligneAller?.preuveAchat)) {
        toast.warning("La preuve d'achat est obligatoire");
        return;
      }
    }

    // Retour : la preuve d'achat est celle de l'aller, renvoyée telle quelle
    let preuveAchatEnvoyee = preuveAchat;
    if (repriseAller && !preuveAchat && ligneAller?.preuveAchat) {
      setPreparation(true);
      try {
        preuveAchatEnvoyee = await telechargerPreuve(ligneAller.preuveAchat);
      } catch (err) {
        console.error("Preuve d'achat de l'aller introuvable :", ligneAller.preuveAchat, err);
        setPreuveAllerIntrouvable(true);
        toast.error("La preuve d'achat de l'aller est introuvable sur le serveur : joignez-la ci-dessous.", "Preuve d'achat");
        return;
      } finally {
        setPreparation(false);
      }
    }

    const data = {
      emissionTauxChange: Number(tauxChange),
      billets: passagers.map(p => ({
        billetId: p.billetId,
        numeroBillet: p.numeroBillet.trim(),
        nouveauPjBillet: !!p.pjBillet,
      })),
      // Uniquement les nouveaux e-billets, dans l'ordre des passagers marqués nouveauPjBillet
      pjBillets: passagers.filter(p => p.pjBillet).map(p => p.pjBillet as File),
      preuveAchat: preuveAchatEnvoyee,
    };

    onSubmit(data);
  };

  useEscapeKey(isOpen, onClose);

  const donneesPdf = (index: number, choix: { exigencesImportantesIds: string[] }) => {
    const p = passagers[index];
    const b = ligne?.billet?.find((x: any) => x.id === p.billetId);
    if (!b || !billetEntete) return null;
    const data = buildBilletData(
      { ...b, numeroBillet: p.numeroBillet.trim() },
      { ...ligne, emissionTauxChange: Number(tauxChange) || ligne.emissionTauxChange },
      billetEntete,
    );
    if (choix.exigencesImportantesIds.length > 0) data.exigencesImportantesIds = choix.exigencesImportantesIds;
    return data;
  };

  const ouvrirPdf = (index: number) => {
    const p = passagers[index];
    if (!p.numeroBillet.trim()) {
      toast.warning(`Saisissez d'abord le numéro de billet de ${p.nomComplet}`);
      return;
    }
    setPdfPassager(index);
  };

  if (!isOpen) return null;

  const pl = ligne?.prospectionLigne || {};
  const completed = passagers.filter(p => p.numeroBillet.trim() && (p.pjBillet || p.pjExistant)).length;

  // Package avec prix total : les prix client des lignes sont « Inclus »
  const inclus = !!groupePackage?.avecTotal;
  // Retour : tous les prix (compagnie et client) sont compris dans l'aller
  const inclusRetour = (
    <span className="text-xs font-medium text-sky-700" title={`Compris dans le prix de l'aller ${ligneAller?.referenceLine ?? ''}`}>Inclus</span>
  );
  const tarifRows = [
    {
      label: 'Billet',
      values: [
        fmt(pl.montantBilletCompagnieDevise),
        fmt(pl.montantBilletCompagnieAriary, 'Ar'),
        fmt(pl.montantBilletClientDevise),
        fmt(pl.montantBilletClientAriary, 'Ar'),
      ],
    },
    {
      label: 'Service',
      values: [
        fmt(pl.montantServiceCompagnieDevise),
        fmt(pl.montantServiceCompagnieAriary, 'Ar'),
        fmt(pl.montantServiceClientDevise),
        fmt(pl.montantServiceClientAriary, 'Ar'),
      ],
    },
    {
      label: 'Pénalité',
      values: [
        fmt(pl.montantPenaliteCompagnieDevise),
        fmt(pl.montantPenaliteCompagnieAriary, 'Ar'),
        fmt(pl.montantPenaliteClientDevise),
        fmt(pl.montantPenaliteClientAriary, 'Ar'),
      ],
    },
  ];

  const inputClass =
    'w-full h-10 px-3 text-sm text-slate-900 bg-white border border-slate-300 rounded-md ' +
    'placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
      onMouseDown={e => {
        if (e.target === e.currentTarget && !loading) onClose();
      }}
    >
      <form
        onSubmit={handleSubmit}
        className="flex w-full max-w-4xl max-h-[92vh] flex-col overflow-hidden rounded-lg bg-white shadow-xl"
        role="dialog"
        aria-modal="true"
        aria-labelledby="emission-modal-title"
      >
        {/* Header */}
        <div className="flex items-start justify-between border-b border-slate-200 px-6 py-4">
          <div>
            <h2 id="emission-modal-title" className="text-lg font-semibold text-slate-900">
              {ligne?.statut === 'CLOTURER' ? 'Corriger les numéros de billet' : 'Émission des billets'}
            </h2>
            <p className="mt-0.5 text-sm text-slate-500">
              Itinéraire : <span className="font-medium text-slate-700">{pl.itineraire || '—'}</span>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={loading}
            className="-mr-2 rounded-md p-2 text-slate-400 transition hover:bg-slate-100 hover:text-slate-600 disabled:opacity-50"
            aria-label="Fermer"
          >
            <FiX size={20} />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-8 overflow-y-auto px-6 py-6">
          {/* Informations tarifaires */}
          <section>
            <h3 className="mb-3 text-sm font-semibold text-slate-900">Informations tarifaires</h3>
            <div className="overflow-x-auto rounded-md border border-slate-200">
              <table className="w-full text-sm">
                <thead>
                  <tr className="bg-slate-50 text-slate-500">
                    <th rowSpan={2} className="px-4 py-2 text-left font-medium align-bottom border-b border-slate-200" />
                    <th colSpan={2} className="px-4 pt-2 pb-1 text-center text-xs font-semibold uppercase tracking-wide text-slate-600 border-l border-slate-200">
                      Compagnie
                    </th>
                    <th colSpan={2} className="px-4 pt-2 pb-1 text-center text-xs font-semibold uppercase tracking-wide text-slate-600 border-l border-slate-200">
                      Client
                    </th>
                  </tr>
                  <tr className="bg-slate-50 text-xs text-slate-500 border-b border-slate-200">
                    <th className="px-4 pb-2 text-right font-medium border-l border-slate-200">Devise</th>
                    <th className="px-4 pb-2 text-right font-medium">Ariary</th>
                    <th className="px-4 pb-2 text-right font-medium border-l border-slate-200">Devise</th>
                    <th className="px-4 pb-2 text-right font-medium">Ariary</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {tarifRows.map(row => (
                    <tr key={row.label}>
                      <td className="px-4 py-2.5 text-slate-600">{row.label}</td>
                      {row.values.map((v, i) => (
                        <td
                          key={i}
                          className={`px-4 py-2.5 text-right tabular-nums font-medium text-slate-900 ${
                            i % 2 === 0 ? 'border-l border-slate-200' : ''
                          }`}
                        >
                          {estRetour ? inclusRetour : inclus && i >= 2 ? <span className="text-xs font-medium text-violet-700">Inclus</span> : v}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {/* Taux de change (figé pour une ligne de package ; celui de l'aller pour un retour) */}
          {estRetour ? (
            <section className="rounded-md border border-sky-200 bg-sky-50/50 px-4 py-3">
              <p className="text-sm font-medium text-slate-800">
                Retour de {ligneAller.referenceLine} : taux de l'aller <span className="tabular-nums">{fmt(tauxAller, 'Ar')}</span>
              </p>
              <p className="mt-0.5 text-xs text-slate-500">
                Prix compris dans l'aller. Taux et preuve d'achat repris de l'aller : saisissez seulement les numéros de billet et les e-billets.
              </p>
            </section>
          ) : groupePackage ? (
            <section className="rounded-md border border-violet-200 bg-violet-50/50 px-4 py-3">
              <p className="text-sm font-medium text-slate-800">
                Taux figé du package : <span className="tabular-nums">{fmt(tauxPackage, 'Ar')}</span>
                <span className="ml-1 text-xs font-normal text-slate-500">/ {groupePackage.devise}</span>
              </p>
              <p className="mt-0.5 text-xs text-slate-500">
                Package {groupePackage.libelle} : la ligne est émise au taux du package, les montants d'émission sont égaux aux montants initiaux.
              </p>
            </section>
          ) : (
          <section>
            <label htmlFor="taux-change" className="mb-1.5 block text-sm font-medium text-slate-700">
              Taux de change <span className="text-red-500">*</span>
            </label>
            <div className="relative max-w-xs">
              <input
                id="taux-change"
                type="number"
                step="1"
                min="0"
                value={tauxChange}
                onChange={e => setTauxChange(e.target.value === '' ? '' : Number(e.target.value))}
                className={`${inputClass} pr-10 tabular-nums`}
                placeholder="Ex : 4500"
                required
              />
              <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-sm text-slate-400">
                Ar
              </span>
            </div>
            <p className="mt-1.5 text-xs text-slate-500">Valeur d'une unité de devise en Ariary.</p>
          </section>
          )}

          {/* Preuve d'achat (une pour la ligne) — retour : celle de l'aller */}
          {repriseAller ? (
            <section>
              <h3 className="mb-1 text-sm font-semibold text-slate-900">Preuve d'achat</h3>
              <div className="flex items-center gap-3 text-xs text-slate-500">
                {ligneAller.preuveAchat && <MiniaturePreuve chemin={ligneAller.preuveAchat} libelle="Preuve d'achat de l'aller" taille="sm" />}
                <span>Celle de l'aller {ligneAller.referenceLine}, reprise automatiquement.</span>
              </div>
            </section>
          ) : (
          <section>
            <h3 className="mb-1 text-sm font-semibold text-slate-900">
              Preuve d'achat {!estCorrection && <span className="text-red-500">*</span>}
            </h3>
            <p className="mb-2 text-xs text-slate-500">
              Justificatif du paiement à la compagnie pour cette ligne : reçu, facture, capture du paiement.
            </p>
            <ChampPreuve
              libelleErreur="La preuve d'achat"
              placeholder="Choisir la preuve d'achat"
              file={preuveAchat}
              onChange={setPreuveAchat}
              existant={ligne?.preuveAchat ?? null}
              onErreur={(m) => toast.error(m)}
            />
          </section>
          )}

          {/* Passagers */}
          <section>
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900">
                Passagers <span className="ml-1 font-normal text-slate-500">({passagers.length})</span>
              </h3>
              {passagers.length > 0 && (
                <span className="text-xs text-slate-500">
                  {completed}/{passagers.length} complété{completed > 1 ? 's' : ''}
                </span>
              )}
            </div>

            {passagers.length === 0 ? (
              <div className="rounded-md border border-dashed border-slate-300 py-10 text-center text-sm text-slate-500">
                Aucun passager associé à cette ligne
              </div>
            ) : (
              <div className="divide-y divide-slate-200 rounded-md border border-slate-200">
                {passagers.map((p, index) => (
                  <div key={p.billetId} className="p-4">
                    {/* Ligne passager */}
                    <div className="mb-3 flex items-center justify-between gap-3">
                      <div className="flex min-w-0 items-center gap-3">
                        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-slate-100 text-xs font-semibold text-slate-600">
                          {index + 1}
                        </span>
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium text-slate-900">{p.nomComplet}</p>
                          <p className="font-mono text-xs text-slate-400">Réf. {p.billetId.slice(-8)}</p>
                        </div>
                      </div>
                      {passagers.length > 1 && (
                        <button
                          type="button"
                          onClick={() => removePassager(index)}
                          className="rounded-md px-2 py-1 text-xs font-medium text-slate-500 transition hover:bg-red-50 hover:text-red-600"
                        >
                          Retirer
                        </button>
                      )}
                    </div>

                    {/* Champs */}
                    <div className="grid grid-cols-1 gap-3 pl-10 md:grid-cols-2">
                      <div>
                        <label
                          htmlFor={`numero-${p.billetId}`}
                          className="mb-1.5 block text-xs font-medium text-slate-600"
                        >
                          Numéro de billet <span className="text-red-500">*</span>
                        </label>
                        <input
                          id={`numero-${p.billetId}`}
                          type="text"
                          value={p.numeroBillet}
                          onChange={e => updatePassager(index, { numeroBillet: e.target.value })}
                          placeholder="Ex : TKT-2026-001"
                          className={inputClass}
                          required
                        />
                      </div>

                      <div>
                        <span className="mb-1.5 block text-xs font-medium text-slate-600">
                          E-billet compagnie {!estCorrection && <span className="text-red-500">*</span>}
                        </span>
                        <span className="-mt-1 mb-1.5 block text-2xs text-slate-400">
                          Le billet électronique émis par la compagnie pour ce passager
                        </span>
                        <ChampPreuve
                          libelleErreur="L'e-billet"
                          placeholder="Choisir un fichier"
                          file={p.pjBillet}
                          onChange={(f) => updatePassager(index, { pjBillet: f })}
                          existant={p.pjExistant}
                          onErreur={(m) => toast.error(m)}
                        />
                        {/* … ou générer le billet agence et le joindre directement */}
                        {billetEntete && (() => {
                          const info = ligne?.billet?.find((x: any) => x.id === p.billetId)?.clientbeneficiaireInfo;
                          const sansDocument = !info?.document;
                          return (
                            <button
                              type="button"
                              disabled={pdfLoading || sansDocument}
                              onClick={() => ouvrirPdf(index)}
                              title={sansDocument ? 'Fichier du document du passager (ex. passeport) manquant' : 'Choisir les exigences, prévisualiser puis joindre le billet généré'}
                              className="mt-1.5 inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-xs font-medium text-violet-700 transition hover:bg-violet-50 disabled:cursor-not-allowed disabled:opacity-40"
                            >
                              <Download size={13} /> Générer le billet agence et le joindre
                              {sansDocument && <span className="text-amber-700">(document manquant)</span>}
                            </button>
                          );
                        })()}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between border-t border-slate-200 bg-slate-50 px-6 py-3">
          <p className="text-xs text-slate-500">
            <span className="text-red-500">*</span> Champs obligatoires
          </p>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={onClose}
              disabled={loading}
              className="h-9 rounded-md border border-slate-300 bg-white px-4 text-sm font-medium text-slate-700 transition hover:bg-slate-50 disabled:opacity-50"
            >
              Annuler
            </button>
            <button
              type="submit"
              disabled={passagers.length === 0 || loading || preparation}
              className="inline-flex h-9 items-center gap-2 rounded-md bg-blue-600 px-4 text-sm font-medium text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {loading && (
                <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />
              )}
              {loading ? 'Enregistrement…' : ligne?.statut === 'CLOTURER' ? 'Enregistrer la correction' : "Confirmer l'émission"}
            </button>
          </div>
        </div>
      </form>

      {pdfPassager !== null && passagers[pdfPassager] && (
        <FenetreBilletPdf
          nomPassager={passagers[pdfPassager].nomComplet}
          exigences={collectExigences(ligne)}
          loading={pdfLoading}
          actions={[
            { id: 'apercu', label: 'Aperçu' },
            { id: 'joindre', label: 'Générer et joindre', principal: true },
          ]}
          onConfirm={(action, choix) => {
            const data = donneesPdf(pdfPassager, choix);
            if (!data) return;
            if (action === 'apercu') {
              apercuPdf(data, choix.styleId); // la fenêtre reste ouverte pour joindre ensuite
              return;
            }
            const p = passagers[pdfPassager];
            const nom = `billet-${p.numeroBillet.trim()}-${p.nomComplet}`.replace(/[^\w.-]+/g, '_');
            const fichier = generateFile(data, choix.styleId, `${nom}.pdf`);
            if (fichier) {
              updatePassager(pdfPassager, { pjBillet: fichier });
              toast.success(`Billet généré et joint pour ${p.nomComplet}`);
            }
            setPdfPassager(null);
          }}
          onClose={() => setPdfPassager(null)}
        />
      )}
    </div>
  );
};

export default EmissionModal;