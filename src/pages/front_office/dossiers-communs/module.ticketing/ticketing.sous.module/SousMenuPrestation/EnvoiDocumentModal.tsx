// Envoi d'un document au client (devis ou réservation) : version Simple / Détaillée, format WhatsApp / PDF / Image /
// Copier. L'envoi lui-même se fait hors application ; `enregistrer` note ensuite l'envoi côté serveur (facultatif).
// Format WhatsApp : l'image est copiée puis la conversation wa.me du client s'ouvre ; l'agent colle (Ctrl+V).
// wa.me ne peut pas joindre de fichier, seulement un texte pré-rempli.
import { useState, type FormEvent, type ReactNode } from 'react';
import { useSelector } from 'react-redux';
import { Send } from 'lucide-react';
import { ModalAdmin } from '../../../../../../components/admin';
import { toast } from '../../../../../../components/Toast/toast';
import type { RootState } from '../../../../../../app/store';
import { modeleDevisTicketingParDefaut } from '../../../../../../app/parametresAgence';
import { lienWhatsapp, numeroWhatsapp } from '../../../../../../utils/whatsapp';
import { useDevisPdf } from '../../../module.pdf/pdf.generation/hooks/usePdfGenerator';
import type { VarianteDevisPdf } from '../../../module.pdf/pdf.generation/generators/devis.generator';
import type { DevisListItem } from '../../../module.pdf/pdf.generation/types/devis.types';

type Format = 'whatsapp' | 'pdf' | 'image' | 'copier';

const FORMATS: { id: Format; libelle: string; aide: string }[] = [
  { id: 'whatsapp', libelle: 'WhatsApp', aide: 'Image copiée, conversation du client ouverte' },
  { id: 'pdf', libelle: 'PDF', aide: 'Fichier à joindre à un e-mail' },
  { id: 'image', libelle: 'Image', aide: 'PNG téléchargé, pour WhatsApp' },
  { id: 'copier', libelle: "Copier l'image", aide: 'À coller (Ctrl+V) dans WhatsApp Web ou un e-mail' },
];

const VARIANTES: { id: VarianteDevisPdf; libelle: string; aide: string }[] = [
  { id: 'simple', libelle: 'Simple', aide: 'Trajet, services et prix par compagnie' },
  { id: 'detaillee', libelle: 'Détaillée', aide: 'Itinéraire complet, tableaux et conditions' },
  { id: 'moderne', libelle: 'Moderne', aide: 'Détaillée en style facture : tableau Qté / désignation / prix' },
];

const choixCls = (actif: boolean) =>
  `flex cursor-pointer flex-col rounded-lg border px-3 py-2 text-left transition-colors ${
    actif ? 'border-blue-300 bg-blue-50 ring-1 ring-blue-200' : 'border-slate-200 bg-white hover:border-slate-300'
  }`;

export default function EnvoiDocumentModal({
  titre, sousTitre, resume, document, nomFichier, messageDefaut, enregistrer, enregistrementLibelle = "enregistrer l'envoi",
  note, onFermer, onTermine, garderDocument = false,
}: {
  titre: string;
  sousTitre?: string;
  /** Récapitulatif affiché en haut (lignes envoyées…) */
  resume?: ReactNode;
  document: DevisListItem;
  /** Nom du fichier PDF (le PNG reprend la même base) */
  nomFichier: string;
  /** Texte pré-rempli dans la conversation WhatsApp */
  messageDefaut: string;
  /** Enregistre l'envoi côté serveur après la production du document ; renvoie false en cas d'échec.
   *  `fichier` : le document produit (PDF, ou PNG pour WhatsApp / image), si `garderDocument` */
  enregistrer?: (fichier: File | null) => Promise<boolean>;
  /** Produit aussi le document en fichier pour `enregistrer` (réservation : joint à la vente Odoo) */
  garderDocument?: boolean;
  /** Fin du libellé du bouton (« enregistrer l'envoi ») ; sans `enregistrer`, le bouton ne le mentionne pas */
  enregistrementLibelle?: string;
  note?: ReactNode;
  onFermer: () => void;
  /** Document produit (et envoi enregistré s'il y a lieu) */
  onTermine: () => void;
}) {
  const { generate, image, fichier } = useDevisPdf();
  const whatsappDossier = useSelector((s: RootState) => s.dossierCommun.currentClientFactureId?.whatsapp ?? '');
  // Modèle proposé : celui choisi dans Paramètres > Documents PDF (« Simple » s'il n'est pas défini)
  const [variante, setVariante] = useState<VarianteDevisPdf>(() => modeleDevisTicketingParDefaut());
  const [format, setFormat] = useState<Format>(whatsappDossier ? 'whatsapp' : 'pdf');
  const [enCours, setEnCours] = useState(false);
  const [numero, setNumero] = useState(whatsappDossier);
  const [message, setMessage] = useState(messageDefaut);
  const numeroWa = numeroWhatsapp(numero);
  // Ouverture de WhatsApp bloquée par le navigateur : lien à cliquer, affiché une fois le document produit
  const [lienBloque, setLienBloque] = useState<string | null>(null);

  const valider = async (e: FormEvent) => {
    e.preventDefault();
    if (enCours) return;
    if (format === 'whatsapp' && !numeroWa) {
      toast.warning('Saisissez le numéro WhatsApp du client (ex. 034 12 345 67 ou +261 34 12 345 67).');
      return;
    }
    setEnCours(true);
    try {
      // Le document d'abord : la copie d'image doit démarrer pendant le clic (exigence du navigateur)
      let lienNonOuvert: string | null = null;
      if (format === 'pdf') generate(document, 'client', variante, nomFichier);
      else if (format === 'whatsapp' && numeroWa) {
        const resultat = await image(document, 'client', variante, 'copier', nomFichier, true);
        if (!resultat) return;
        const lien = lienWhatsapp(numeroWa, message.trim() || undefined);
        // Ouverte tout de suite, pendant que le clic compte encore pour le navigateur
        const fenetre = window.open(lien, '_blank');
        if (fenetre) fenetre.opener = null;
        else lienNonOuvert = lien;
        toast.success(resultat === 'copiee'
          ? 'Image copiée : collez-la (Ctrl+V) dans la conversation WhatsApp, puis envoyez.'
          : 'Image téléchargée : joignez-la dans la conversation WhatsApp, puis envoyez.', 'WhatsApp');
      } else if (!(await image(document, 'client', variante, format === 'image' ? 'telecharger' : 'copier', nomFichier))) return;

      // Même version (simple / détaillée) et même format que ce que reçoit le client
      const doc = enregistrer && garderDocument
        ? await fichier(document, 'client', variante, format === 'pdf' ? 'pdf' : 'png', nomFichier)
        : null;
      if (enregistrer && !(await enregistrer(doc))) return;
      if (lienNonOuvert) setLienBloque(lienNonOuvert);
      else onTermine();
    } finally {
      setEnCours(false);
    }
  };

  if (lienBloque) {
    return (
      <ModalAdmin ouvert onFermer={onTermine} titre="Document prêt" sousTitre="Le navigateur a bloqué l'ouverture de WhatsApp"
        icone={<Send size={16} aria-hidden="true" />} largeur="max-w-md"
        pied={<a href={lienBloque} target="_blank" rel="noopener noreferrer" onClick={onTermine}
          className="inline-flex h-9 items-center gap-2 rounded-lg bg-emerald-600 px-4 text-sm font-medium text-white hover:bg-emerald-700">
          Ouvrir la conversation WhatsApp</a>}>
        <p className="text-sm text-slate-700">L'image est prête. Ouvrez la conversation du client, puis collez-la (Ctrl+V) et envoyez.</p>
      </ModalAdmin>
    );
  }

  const action = format === 'whatsapp' ? 'Ouvrir WhatsApp' : format === 'copier' ? 'Copier' : 'Télécharger';
  return (
    <ModalAdmin ouvert onFermer={onFermer} onSubmit={valider} enCours={enCours} largeur="max-w-xl"
      libelleValider={enregistrer ? `${action} et ${enregistrementLibelle}` : action}
      titre={titre} sousTitre={sousTitre} icone={<Send size={16} aria-hidden="true" />}>
      {resume}

      <fieldset className="mb-3">
        <legend className="mb-1.5 text-2xs font-medium uppercase tracking-wide text-slate-500">Version</legend>
        <div className="grid grid-cols-2 gap-2">
          {VARIANTES.map((v) => (
            <label key={v.id} className={choixCls(variante === v.id)}>
              <input type="radio" name="variante" className="sr-only" checked={variante === v.id} onChange={() => setVariante(v.id)} />
              <span className="text-xs font-semibold text-slate-800">{v.libelle}</span>
              <span className="text-2xs text-slate-500">{v.aide}</span>
            </label>
          ))}
        </div>
      </fieldset>

      <fieldset>
        <legend className="mb-1.5 text-2xs font-medium uppercase tracking-wide text-slate-500">Format</legend>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {FORMATS.map((f) => (
            <label key={f.id} className={choixCls(format === f.id)}>
              <input type="radio" name="format" className="sr-only" checked={format === f.id} onChange={() => setFormat(f.id)} />
              <span className="text-xs font-semibold text-slate-800">{f.libelle}</span>
              <span className="text-2xs text-slate-500">{f.aide}</span>
            </label>
          ))}
        </div>
      </fieldset>

      {format === 'whatsapp' && (
        <div className="mt-3 grid grid-cols-1 gap-3 rounded-lg border border-emerald-200 bg-emerald-50/50 p-3">
          <label className="flex flex-col gap-1">
            <span className="text-2xs font-medium uppercase tracking-wide text-slate-500">Numéro WhatsApp du client</span>
            <input type="tel" value={numero} onChange={(e) => setNumero(e.target.value)} placeholder="034 12 345 67"
              className="h-9 rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-800 outline-none focus:ring-2 focus:ring-emerald-200" />
            <span className={`text-2xs ${numero && !numeroWa ? 'text-red-600' : 'text-slate-500'}`}>
              {!numero ? (whatsappDossier ? '' : 'Aucun numéro WhatsApp sur le dossier : saisissez-le.')
                : numeroWa ? `Conversation : +${numeroWa}` : 'Numéro non reconnu'}
            </span>
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-2xs font-medium uppercase tracking-wide text-slate-500">Message</span>
            <textarea value={message} onChange={(e) => setMessage(e.target.value)} rows={2}
              className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 outline-none focus:ring-2 focus:ring-emerald-200" />
            <span className="text-2xs text-slate-500">Écrit d'office dans la conversation ; l'image se colle ensuite (Ctrl+V).</span>
          </label>
        </div>
      )}

      {note && <p className="mt-3 text-2xs text-slate-500">{note}</p>}
    </ModalAdmin>
  );
}
