// « Paramètres de l'application » : réglages réels de l'agence, stockés en base et communs à tous les postes
// (GET / PUT /parametres-agence — réponse backend 2026-12-02_PARAMETRES_AGENCE_REPONSE.md).
// Remplace l'ancienne page factice (typographie, thème, langue… jamais appliqués) et l'ancienne page
// « Paramètres PDF » (logo, cachet et design gardés dans le navigateur de chaque poste).
// Lecture pour tous ; modification réservée aux administrateurs (le serveur renvoie 403 ADMIN_REQUIS sinon).
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  FiBell, FiBriefcase, FiCheck, FiEye, FiFileText, FiImage, FiLoader, FiLock, FiPlus, FiRotateCcw,
  FiSave, FiSettings, FiShield, FiTrash2, FiUpload, FiX,
} from 'react-icons/fi';
import { PageAdmin, BoutonAdmin, ChampAdmin, MessageAdmin, inputAdmin, textareaAdmin } from '../../../../components/admin';
import {
  POSITIONS_NOTIFICATION, envoyerImageAgence, modifierParametresAgence, nomModifiePar, retirerImageAgence,
  urlFichierAgence, useParametresAgence, chargerParametresAgence,
  MODELES_DEVIS_TICKETING, modeleDevisTicketingParDefaut, designPdfDe,
  type ModificationAgence, type ParametresAgence, type PositionNotification, type ModeleDevisTicketing,
} from '../../../../app/parametresAgence';
import { PDF_DESIGNS } from '../module.pdf/pdf.generation/config/pdf-designs';
import { DEVIS_EXEMPLE } from '../module.pdf/pdf.generation/config/devisExemple';
import { generateDevisPdf } from '../module.pdf/pdf.generation/generators/devis.generator';
import { pdfVersPng } from '../module.pdf/pdf.generation/lib/pdf-image';
import { useEstAdmin } from '../../../../hooks/useEstAdmin';
import { toast } from '../../../../components/Toast/toast';
import { messageErreurApi } from '../../../../components/modals/commissionEntete';

type Onglet = 'identite' | 'legal' | 'documents' | 'notifications';
const ONGLETS: { id: Onglet; libelle: string; desc: string; icone: ReactNode }[] = [
  { id: 'identite', libelle: 'Identité de l’agence', desc: 'Nom, adresse, contacts', icone: <FiBriefcase size={15} /> },
  { id: 'legal', libelle: 'Références légales', desc: 'IATA, NIF, STAT, mentions', icone: <FiShield size={15} /> },
  { id: 'documents', libelle: 'Documents PDF', desc: 'Logo, cachet, design, validité', icone: <FiFileText size={15} /> },
  { id: 'notifications', libelle: 'Notifications', desc: 'Durée et position', icone: <FiBell size={15} /> },
];
const estOnglet = (v: string | null): v is Onglet => ONGLETS.some((o) => o.id === v);

// Champs texte du formulaire (téléphones et nombres à part)
const CHAMPS_TEXTE = [
  'nomCommercial', 'raisonSociale', 'slogan', 'adresse', 'ville', 'pays', 'email', 'siteWeb',
  'numeroIata', 'codeAgence', 'nif', 'stat', 'rcs', 'mentionsLegales', 'modelePdfParDefaut',
] as const;
type ChampTexte = typeof CHAMPS_TEXTE[number];

interface Brouillon {
  texte: Record<ChampTexte, string>;
  telephones: string[];
  validiteDevisJours: string;
  notificationDureeS: string;
  notificationPosition: PositionNotification;
  modeleDevisTicketing: ModeleDevisTicketing;
}

const versBrouillon = (p: ParametresAgence): Brouillon => ({
  texte: {
    ...Object.fromEntries(CHAMPS_TEXTE.map((c) => [c, (p[c] as string | null) ?? ''])) as Record<ChampTexte, string>,
    modelePdfParDefaut: designPdfDe(p.modelePdfParDefaut) ?? '',
  },
  telephones: p.telephones.length ? [...p.telephones] : [''],
  validiteDevisJours: String(p.validiteDevisJours),
  notificationDureeS: String(Math.round(p.notificationDureeMs / 100) / 10),
  notificationPosition: p.notificationPosition,
  modeleDevisTicketing: modeleDevisTicketingParDefaut(p),
});

/** Champs modifiés uniquement (PUT partiel) ; erreurs de saisie bloquantes */
function differences(p: ParametresAgence, b: Brouillon): { modif: ModificationAgence; erreurs: string[] } {
  const modif: Record<string, unknown> = {};
  const erreurs: string[] = [];
  for (const c of CHAMPS_TEXTE) {
    if (c === 'modelePdfParDefaut') continue; // comparé ci-dessous (ancien format « design|ticketing=… » à nettoyer)
    const v = b.texte[c].trim();
    if (v !== ((p[c] as string | null) ?? '')) modif[c] = v || null;
  }
  if (!b.texte.nomCommercial.trim()) erreurs.push('Le nom commercial est obligatoire.');
  if (b.texte.email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(b.texte.email.trim())) erreurs.push('Adresse e-mail invalide.');
  const tels = b.telephones.map((t) => t.trim()).filter(Boolean);
  if (tels.join('|') !== p.telephones.join('|')) modif.telephones = tels;
  const jours = Number(b.validiteDevisJours);
  if (!Number.isInteger(jours) || jours < 1 || jours > 365) erreurs.push('Validité des devis : un nombre entier de 1 à 365 jours.');
  else if (jours !== p.validiteDevisJours) modif.validiteDevisJours = jours;
  const ms = Math.round(Number(b.notificationDureeS.replace(',', '.')) * 1000);
  if (!Number.isFinite(ms) || ms < 1000 || ms > 60000) erreurs.push('Durée des notifications : de 1 à 60 secondes.');
  else if (ms !== p.notificationDureeMs) modif.notificationDureeMs = ms;
  if (b.notificationPosition !== p.notificationPosition) modif.notificationPosition = b.notificationPosition;
  // Design seul dans modelePdfParDefaut (l'ancien format provisoire « classique|ticketing=… » est remis au design seul)
  const design = b.texte.modelePdfParDefaut.trim() || null;
  if (design !== (p.modelePdfParDefaut || null)) modif.modelePdfParDefaut = design;
  // Modèle de devis ticketing : champ serveur dédié (null = simple)
  const modeleServeur = p.modeleDevisTicketing ?? null;
  if (b.modeleDevisTicketing !== (modeleServeur ?? 'simple') || (!modeleServeur && b.modeleDevisTicketing !== 'simple')) {
    modif.modeleDevisTicketing = b.modeleDevisTicketing;
  } else if (!modeleServeur && modeleDevisTicketingParDefaut(p) !== 'simple') {
    modif.modeleDevisTicketing = b.modeleDevisTicketing;
  }
  return { modif: modif as ModificationAgence, erreurs };
}

const fmtDateHeure = (iso?: string) =>
  iso ? new Date(iso).toLocaleString('fr-FR', { dateStyle: 'long', timeStyle: 'short' }) : null;

// ─── Bloc de section ────────────────────────────────────────────────────────
function Section({ titre, desc, children }: { titre: string; desc?: string; children: ReactNode }) {
  return (
    <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
      <header className="flex items-center gap-2 border-b border-slate-100 bg-linear-to-r from-ciel-clair/70 to-white px-4 py-2.5">
        <span className="h-3.5 w-0.5 rounded-full bg-ciel" aria-hidden="true" />
        <div className="min-w-0">
          <h2 className="text-sm font-semibold text-marine">{titre}</h2>
          {desc && <p className="text-2xs text-slate-500">{desc}</p>}
        </div>
      </header>
      <div className="flex flex-col gap-4 p-4">{children}</div>
    </section>
  );
}

// ─── Logo / cachet ──────────────────────────────────────────────────────────
function ImageAgence({ type, libelle, aide, apercu, chemin, admin }: {
  type: 'logo' | 'cachet'; libelle: string; aide: string; apercu?: string; chemin: string | null; admin: boolean;
}) {
  const ref = useRef<HTMLInputElement>(null);
  const [envoi, setEnvoi] = useState(false);
  const src = apercu ?? urlFichierAgence(chemin) ?? undefined;

  const envoyer = async (fichier?: File) => {
    if (!fichier) return;
    if (!/^image\/(png|jpe?g)$/.test(fichier.type)) { toast.warning('Choisissez une image PNG ou JPG (utilisable dans les PDF).'); return; }
    setEnvoi(true);
    try { await envoyerImageAgence(type, fichier); toast.success(`${libelle} enregistré`); }
    catch (e) { toast.error(messageErreurApi(e, 'Envoi impossible')); }
    finally { setEnvoi(false); if (ref.current) ref.current.value = ''; }
  };
  const retirer = async () => {
    setEnvoi(true);
    try { await retirerImageAgence(type); toast.success(`${libelle} retiré`); }
    catch (e) { toast.error(messageErreurApi(e, 'Suppression impossible')); }
    finally { setEnvoi(false); }
  };

  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-2xs font-medium uppercase tracking-wide text-slate-500">{libelle}</span>
      <div className="flex items-center gap-3 rounded-lg border border-slate-200 bg-slate-50/60 p-3">
        <span className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-dashed border-slate-300 bg-white">
          {chemin && src ? <img src={src} alt={libelle} className="h-full w-full object-contain" /> : <FiImage size={20} className="text-slate-300" />}
        </span>
        <div className="min-w-0 flex-1">
          <p className={`text-xs ${chemin ? 'font-medium text-emerald-700' : 'italic text-slate-400'}`}>{chemin ? 'Enregistré' : 'Aucune image'}</p>
          <p className="text-2xs text-slate-400">{aide}</p>
        </div>
        {admin && (
          <div className="flex shrink-0 gap-1">
            <BoutonAdmin variante="secondaire" disabled={envoi} onClick={() => ref.current?.click()}
              icone={envoi ? <FiLoader className="animate-spin" size={13} /> : <FiUpload size={13} />}>
              {chemin ? 'Remplacer' : 'Importer'}
            </BoutonAdmin>
            {chemin && (
              <button type="button" onClick={retirer} disabled={envoi} title={`Retirer le ${libelle.toLowerCase()}`} aria-label={`Retirer le ${libelle.toLowerCase()}`}
                className="rounded-lg p-2 text-slate-400 hover:bg-red-50 hover:text-red-600 disabled:opacity-50"><FiTrash2 size={14} /></button>
            )}
          </div>
        )}
        <input ref={ref} type="file" accept="image/png,image/jpeg" className="hidden" onChange={(e) => envoyer(e.target.files?.[0])} />
      </div>
    </div>
  );
}

// ─── Aperçu des modèles de devis ticketing (devis fictif, logo et cachet de l'agence) ──────────
const pdfExemple = (modele: ModeleDevisTicketing, logo?: string, cachet?: string) =>
  generateDevisPdf(DEVIS_EXEMPLE, PDF_DESIGNS.classique, 'client', logo, cachet, undefined, { returnDoc: true, variante: modele });

/** Miniatures PNG des trois modèles, refaites quand le logo ou le cachet change */
function useApercusModeles(actif: boolean, logo?: string, cachet?: string): Partial<Record<ModeleDevisTicketing, string>> {
  const [urls, setUrls] = useState<Partial<Record<ModeleDevisTicketing, string>>>({});
  useEffect(() => {
    if (!actif) return;
    let annule = false;
    const crees: string[] = [];
    (async () => {
      for (const m of MODELES_DEVIS_TICKETING) {
        try {
          const doc = pdfExemple(m.id, logo, cachet);
          if (!doc) continue;
          const url = URL.createObjectURL(await pdfVersPng(doc));
          crees.push(url);
          if (annule) return;
          setUrls((u) => ({ ...u, [m.id]: url }));
        } catch { /* aperçu indisponible : la carte reste sans image */ }
      }
    })();
    return () => { annule = true; crees.forEach((u) => URL.revokeObjectURL(u)); };
  }, [actif, logo, cachet]);
  return urls;
}

/** Ouvre le PDF d'exemple du modèle dans un nouvel onglet */
function ouvrirExemple(modele: ModeleDevisTicketing, logo?: string, cachet?: string) {
  const doc = pdfExemple(modele, logo, cachet);
  if (!doc) return;
  const url = URL.createObjectURL(doc.output('blob'));
  window.open(url, '_blank');
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

// ─── Page ───────────────────────────────────────────────────────────────────
export default function Parametre() {
  const admin = useEstAdmin();
  const { parametres, images, charge } = useParametresAgence();
  const [params, setParams] = useSearchParams();
  const onglet: Onglet = estOnglet(params.get('onglet')) ? (params.get('onglet') as Onglet) : 'identite';
  const apercus = useApercusModeles(onglet === 'documents', images.logo, images.cachet);
  const choisir = (o: Onglet) => setParams((p) => { const n = new URLSearchParams(p); n.set('onglet', o); return n; }, { replace: true });

  // Brouillon lié à la version du serveur : une mise à jour (autre poste, enregistrement) le réinitialise
  const version = parametres.updatedAt ?? 'defaut';
  const [etat, setEtat] = useState<{ version: string; brouillon: Brouillon } | null>(null);
  const brouillon = etat && etat.version === version ? etat.brouillon : versBrouillon(parametres);
  const maj = (f: (b: Brouillon) => Brouillon) => setEtat({ version, brouillon: f(brouillon) });
  const setTexte = (c: ChampTexte, v: string) => maj((b) => ({ ...b, texte: { ...b.texte, [c]: v } }));

  const { modif, erreurs } = useMemo(() => differences(parametres, brouillon), [parametres, brouillon]);
  const nbModifs = Object.keys(modif).length;
  const [envoi, setEnvoi] = useState(false);
  const [erreurServeur, setErreurServeur] = useState<string | null>(null);

  const enregistrer = async () => {
    if (erreurs.length || nbModifs === 0) return;
    setEnvoi(true); setErreurServeur(null);
    try {
      await modifierParametresAgence(modif);
      setEtat(null);
      toast.success(nbModifs === 1 ? 'Paramètre enregistré' : `${nbModifs} paramètres enregistrés`);
    } catch (e) {
      const statut = (e as { response?: { status?: number } }).response?.status;
      setErreurServeur(statut === 403 ? 'Seul un administrateur peut modifier les paramètres de l’agence.' : messageErreurApi(e, 'Enregistrement impossible'));
    } finally {
      setEnvoi(false);
    }
  };

  const champ = (c: ChampTexte, libelle: string, opts: { requis?: boolean; max?: number; placeholder?: string; aide?: ReactNode; type?: string; mono?: boolean } = {}) => (
    <ChampAdmin libelle={libelle} requis={opts.requis} aide={opts.aide}>
      <input type={opts.type ?? 'text'} value={brouillon.texte[c]} maxLength={opts.max} placeholder={opts.placeholder}
        disabled={!admin || envoi} onChange={(e) => setTexte(c, e.target.value)}
        className={`${inputAdmin} ${opts.mono ? 'font-mono' : ''}`} />
    </ChampAdmin>
  );

  const auteur = nomModifiePar(parametres);
  const quand = fmtDateHeure(parametres.updatedAt);

  return (
    <PageAdmin
      surtitre="Paramètres globaux"
      titre="Paramètres de l’application"
      description="Informations de l’agence utilisées dans les PDF, les exports compagnies et les notifications. Communes à tous les postes."
      icone={<FiSettings size={16} />}
      accent="marine"
      retour="/"
      actions={admin ? (
        <>
          {nbModifs > 0 && (
            <BoutonAdmin variante="secondaire" icone={<FiRotateCcw size={14} />} disabled={envoi} onClick={() => { setEtat(null); setErreurServeur(null); }}>
              Annuler
            </BoutonAdmin>
          )}
          <BoutonAdmin disabled={envoi || nbModifs === 0 || erreurs.length > 0} onClick={enregistrer}
            icone={envoi ? <FiLoader className="animate-spin" size={14} /> : <FiSave size={14} />}>
            Enregistrer{nbModifs > 0 ? ` (${nbModifs})` : ''}
          </BoutonAdmin>
        </>
      ) : undefined}
    >
      <div className="mx-auto grid w-full max-w-6xl gap-4 lg:grid-cols-[15rem_minmax(0,1fr)]">
        {/* ── Navigation ── */}
        <nav aria-label="Sections des paramètres" className="flex gap-1 overflow-x-auto lg:sticky lg:top-4 lg:flex-col lg:self-start">
          {ONGLETS.map((o) => {
            const actif = o.id === onglet;
            return (
              <button key={o.id} type="button" onClick={() => choisir(o.id)} aria-current={actif ? 'page' : undefined}
                className={`flex shrink-0 items-center gap-2.5 rounded-lg px-3 py-2 text-left transition-colors ${
                  actif ? 'bg-white text-marine shadow-sm ring-1 ring-slate-200' : 'text-slate-600 hover:bg-white/70 hover:text-slate-900'
                }`}>
                <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-md ${actif ? 'bg-linear-to-br from-marine to-marine-clair text-white' : 'bg-slate-100 text-slate-500'}`}>{o.icone}</span>
                <span className="min-w-0">
                  <span className="block text-sm font-medium">{o.libelle}</span>
                  <span className="hidden text-2xs text-slate-400 lg:block">{o.desc}</span>
                </span>
              </button>
            );
          })}
          {(auteur || quand) && (
            <p className="mt-3 hidden px-3 text-2xs text-slate-400 lg:block">
              Dernière modification{quand && <> le {quand}</>}{auteur && <> par {auteur}</>}.
            </p>
          )}
        </nav>

        {/* ── Contenu ── */}
        <div className="flex min-w-0 flex-col gap-4">
          {!admin && (
            <p className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-600">
              <FiLock size={13} className="shrink-0 text-slate-400" /> Lecture seule : seul un administrateur peut modifier ces paramètres.
            </p>
          )}
          {!charge && (
            <p className="flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
              <FiLoader size={13} className="shrink-0 animate-spin" /> Lecture des paramètres sur le serveur…
              <button type="button" onClick={() => void chargerParametresAgence(true)} className="ml-auto font-medium underline">Réessayer</button>
            </p>
          )}
          <MessageAdmin texte={erreurServeur} erreur />
          {admin && nbModifs > 0 && erreurs.map((e) => <MessageAdmin key={e} texte={e} erreur />)}

          {onglet === 'identite' && (
            <Section titre="Identité de l’agence" desc="En-tête des devis, attestations, billets et exports compagnies.">
              <div className="grid gap-3 sm:grid-cols-2">
                {champ('nomCommercial', 'Nom commercial', { requis: true, max: 150 })}
                {champ('raisonSociale', 'Raison sociale', { max: 200 })}
              </div>
              {champ('slogan', 'Slogan', { max: 200, aide: 'Sous le nom, dans l’en-tête des PDF.' })}
              <ChampAdmin libelle="Adresse" aide="Une ou plusieurs lignes ; les deux premières figurent sur les PDF.">
                <textarea value={brouillon.texte.adresse} maxLength={500} rows={3} disabled={!admin || envoi}
                  onChange={(e) => setTexte('adresse', e.target.value)} className={textareaAdmin} />
              </ChampAdmin>
              <div className="grid gap-3 sm:grid-cols-2">
                {champ('ville', 'Ville', { max: 100 })}
                {champ('pays', 'Pays', { max: 100 })}
              </div>
              <div className="flex flex-col gap-1.5">
                <span className="text-2xs font-medium uppercase tracking-wide text-slate-500">Téléphones</span>
                {brouillon.telephones.map((t, i) => (
                  <div key={i} className="flex items-center gap-2">
                    <input value={t} maxLength={40} placeholder="+261 …" disabled={!admin || envoi} aria-label={`Téléphone ${i + 1}`}
                      onChange={(e) => maj((b) => ({ ...b, telephones: b.telephones.map((x, j) => (j === i ? e.target.value : x)) }))}
                      className={`${inputAdmin} font-mono sm:max-w-xs`} />
                    {i === 0 && <span className="text-2xs text-slate-400">Principal (PDF)</span>}
                    {admin && brouillon.telephones.length > 1 && (
                      <button type="button" onClick={() => maj((b) => ({ ...b, telephones: b.telephones.filter((_, j) => j !== i) }))}
                        aria-label={`Retirer le téléphone ${i + 1}`} className="rounded p-1 text-slate-400 hover:text-red-600"><FiX size={14} /></button>
                    )}
                  </div>
                ))}
                {admin && brouillon.telephones.length < 10 && (
                  <button type="button" onClick={() => maj((b) => ({ ...b, telephones: [...b.telephones, ''] }))}
                    className="inline-flex w-fit items-center gap-1 text-xs font-medium text-marine hover:underline"><FiPlus size={12} /> Ajouter un numéro</button>
                )}
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                {champ('email', 'E-mail', { type: 'email', placeholder: 'contact@…' })}
                {champ('siteWeb', 'Site web', { max: 200, placeholder: 'https://…' })}
              </div>
            </Section>
          )}

          {onglet === 'legal' && (
            <Section titre="Références légales" desc="IATA et code agence figurent sur les exports envoyés aux compagnies.">
              <div className="grid gap-3 sm:grid-cols-2">
                {champ('numeroIata', 'Numéro IATA', { max: 50, mono: true })}
                {champ('codeAgence', 'Code agence', { max: 50, mono: true, aide: 'Ex. MD 0614 (exports Air Madagascar).' })}
                {champ('nif', 'NIF', { max: 50, mono: true })}
                {champ('stat', 'STAT', { max: 50, mono: true })}
                {champ('rcs', 'RCS', { max: 50, mono: true })}
              </div>
              <ChampAdmin libelle="Mentions légales">
                <textarea value={brouillon.texte.mentionsLegales} maxLength={5000} rows={4} disabled={!admin || envoi}
                  onChange={(e) => setTexte('mentionsLegales', e.target.value)} className={textareaAdmin} />
              </ChampAdmin>
            </Section>
          )}

          {onglet === 'documents' && (
            <>
              <Section titre="Logo et cachet" desc="Enregistrés sur le serveur : les mêmes sur tous les postes. PNG ou JPG.">
                <div className="grid gap-3 md:grid-cols-2">
                  <ImageAgence type="logo" libelle="Logo" aide="En-tête des PDF." apercu={images.logo} chemin={parametres.logoUrl} admin={admin} />
                  <ImageAgence type="cachet" libelle="Cachet" aide="Bloc « Cachet et signature » des devis." apercu={images.cachet} chemin={parametres.cachetUrl} admin={admin} />
                </div>
              </Section>
              <Section titre="Design et validité des devis">
                <div className="flex flex-col gap-1.5">
                  <span className="text-2xs font-medium uppercase tracking-wide text-slate-500">Design des PDF par défaut</span>
                  <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
                    {Object.values(PDF_DESIGNS).map((d) => {
                      const choisi = (brouillon.texte.modelePdfParDefaut || 'classique') === d.id;
                      return (
                        <button key={d.id} type="button" disabled={!admin || envoi} onClick={() => setTexte('modelePdfParDefaut', d.id)}
                          aria-pressed={choisi}
                          className={`relative flex flex-col gap-2 rounded-lg border p-2.5 text-left transition-colors disabled:cursor-default ${
                            choisi ? 'border-marine/40 bg-ciel-clair/40 ring-1 ring-marine/20' : 'border-slate-200 bg-white hover:border-slate-300'
                          }`}>
                          <span className="flex h-9 w-full flex-col overflow-hidden rounded-md ring-1 ring-slate-200">
                            <span className="h-3" style={{ background: d.preview }} />
                            <span className="flex-1 bg-slate-50" />
                            <span className="h-1.5" style={{ background: d.preview }} />
                          </span>
                          <span className="text-xs font-medium text-slate-800">{d.label}</span>
                          <span className="text-2xs leading-snug text-slate-500">{d.description}</span>
                          {choisi && <span className="absolute right-2 top-2 flex h-4 w-4 items-center justify-center rounded-full bg-marine text-white"><FiCheck size={10} /></span>}
                        </button>
                      );
                    })}
                  </div>
                </div>
                <div className="flex flex-col gap-1.5">
                  <span className="text-2xs font-medium uppercase tracking-wide text-slate-500">Modèle des devis ticketing par défaut</span>
                  <span className="text-2xs text-slate-400">Proposé à l’envoi du devis au client (PDF, image, WhatsApp) ; l’agent peut toujours en choisir un autre.</span>
                  <div className="grid gap-2 sm:grid-cols-3">
                    {MODELES_DEVIS_TICKETING.map((m) => {
                      const choisi = brouillon.modeleDevisTicketing === m.id;
                      return (
                        <div key={m.id} className={`relative flex flex-col overflow-hidden rounded-lg border transition-colors ${
                          choisi ? 'border-marine/40 bg-ciel-clair/40 ring-1 ring-marine/20' : 'border-slate-200 bg-white hover:border-slate-300'
                        }`}>
                          {/* Miniature : haut de la première page du devis d'exemple ; clic = PDF en grand */}
                          <button type="button" onClick={() => ouvrirExemple(m.id, images.logo, images.cachet)}
                            title="Voir l’exemple en grand (PDF)"
                            className="group relative block h-44 overflow-hidden border-b border-slate-200 bg-slate-100">
                            {apercus[m.id]
                              ? <img src={apercus[m.id]} alt={`Aperçu du modèle ${m.libelle}`} className="h-full w-full object-cover object-top" />
                              : <span className="flex h-full items-center justify-center text-2xs text-slate-400"><FiLoader className="mr-1.5 animate-spin" size={12} />Aperçu…</span>}
                            <span className="absolute inset-x-0 bottom-0 flex items-center justify-center gap-1 bg-slate-900/60 py-1 text-2xs font-medium text-white opacity-0 transition-opacity group-hover:opacity-100">
                              <FiEye size={11} /> Voir en grand
                            </span>
                          </button>
                          <button type="button" disabled={!admin || envoi} aria-pressed={choisi}
                            onClick={() => maj((b) => ({ ...b, modeleDevisTicketing: m.id }))}
                            className="flex flex-1 flex-col gap-1 p-2.5 text-left disabled:cursor-default">
                            <span className="text-xs font-medium text-slate-800">{m.libelle}</span>
                            <span className="pr-4 text-2xs leading-snug text-slate-500">{m.aide}</span>
                          </button>
                          {choisi && <span className="absolute right-2 top-2 flex h-5 w-5 items-center justify-center rounded-full bg-marine text-white shadow"><FiCheck size={11} /></span>}
                        </div>
                      );
                    })}
                  </div>
                </div>
                <div className="sm:max-w-xs">
                  <ChampAdmin libelle="Validité des devis (jours)" requis aide="Date « valable jusqu’au » imprimée sur les devis.">
                    <input type="number" min={1} max={365} value={brouillon.validiteDevisJours} disabled={!admin || envoi}
                      onChange={(e) => maj((b) => ({ ...b, validiteDevisJours: e.target.value }))} className={inputAdmin} />
                  </ChampAdmin>
                </div>
              </Section>
            </>
          )}

          {onglet === 'notifications' && (
            <Section titre="Notifications" desc="Messages de confirmation et d’erreur affichés à l’écran, pour tous les agents.">
              <div className="grid gap-3 sm:grid-cols-2">
                <ChampAdmin libelle="Durée d’affichage (secondes)" requis aide="Les erreurs restent 2 s de plus, les avertissements 1 s.">
                  <input type="number" min={1} max={60} step={0.5} value={brouillon.notificationDureeS} disabled={!admin || envoi}
                    onChange={(e) => maj((b) => ({ ...b, notificationDureeS: e.target.value }))} className={inputAdmin} />
                </ChampAdmin>
                <ChampAdmin libelle="Position à l’écran">
                  <select value={brouillon.notificationPosition} disabled={!admin || envoi}
                    onChange={(e) => maj((b) => ({ ...b, notificationPosition: e.target.value as PositionNotification }))} className={inputAdmin}>
                    {POSITIONS_NOTIFICATION.map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}
                  </select>
                </ChampAdmin>
              </div>
              <div>
                <BoutonAdmin variante="secondaire" icone={<FiBell size={13} />}
                  onClick={() => toast.success('Voici à quoi ressemble une notification.', 'Exemple')}>
                  Afficher un exemple
                </BoutonAdmin>
                <p className="mt-1 text-2xs text-slate-400">L’exemple utilise les réglages enregistrés.</p>
              </div>
            </Section>
          )}
        </div>
      </div>
    </PageAdmin>
  );
}
