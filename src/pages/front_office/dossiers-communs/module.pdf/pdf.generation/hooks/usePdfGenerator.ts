import { useState } from 'react';
import { PDF_DESIGNS } from '../config/pdf-designs';
import { generateDevisPdf, type VarianteDevisPdf } from '../generators/devis.generator';
import { generateAttestationPdf } from '../generators/attestation.generator';
import type { BilletStyleId, PdfAudience, PdfDesignId } from '../types/pdf-design.types';
import type {DevisListItem } from '../types/devis.types';
import type { AttestationEnteteItem, AttestationPdfMode, AttestationPdfSelection } from '../types/attestation.types';
import type { HotelPdfSelection, HotelProspectionEnteteItem } from '../types/hotel.types';
import { generateHotelPdf } from '../generators/hotel.generator';
import type { AssuranceDevisDetail } from '../types/assurance.types';
import { generateAssurancePdf } from '../generators/assurance.generator';
import type { VisaDevisDetail } from '../types/visa.types';
import { generateVisaPdf } from '../generators/visa.generator';
import type { Passager } from '../../../../../../app/front_office/parametre_liste_passager/passagerListeSlice';
import { generatePassagerPdf, type PassagerPdfFilters } from '../generators/passager.generator';
import { generateBilletPassagerPdf, type BilletPassagerData } from '../generators/billet-passager.generator';
import { BILLET_STYLES } from '../config/billet-styles';
import { agence, designPdfDe, imagesAgence } from '../../../../../../app/parametresAgence';
import { toast } from '../../../../../../components/Toast/toast';
import { copierImage, copieImagePossible, pdfVersPng, telechargerBlob } from '../lib/pdf-image';

// ─── Config globale ──────────────────────────────────────────────────
// Logo, cachet et design par défaut : Paramètres de l'application (en base, communs à tous les postes).
// Avant le 2026-12-03 ils étaient gardés dans le navigateur (localStorage), donc propres à chaque poste.
export function usePdfConfig() {
  return {
    getLogo:          () => imagesAgence().logo,
    getStamp:         () => imagesAgence().cachet,
    getDefaultDesign: (): PdfDesignId => {
      const m = designPdfDe(agence().modelePdfParDefaut);
      return m && m in PDF_DESIGNS ? (m as PdfDesignId) : 'classique';
    },
  };
}

// ─── Hooks spécialisés ───────────────────────────────────────────────
// Devis et réservation : plus de choix de design (Classique / AL Bouraq), mais une version simple ou détaillée.
// Le design reste fixe en attendant la refonte graphique.
export const useDevisPdf = () => {
  const [loading, setLoading] = useState(false);
  const config = usePdfConfig();

  const creer = (data: DevisListItem, audience: PdfAudience, variante: VarianteDevisPdf) =>
    generateDevisPdf(data, PDF_DESIGNS.classique, audience, config.getLogo(), config.getStamp(), undefined, {
      returnDoc: true,
      variante,
    });

  const generate = (
    data: DevisListItem,
    audience: PdfAudience = 'client',
    variante: VarianteDevisPdf = 'detaillee',
    filename?: string,
  ) => {
    setLoading(true);
    try {
      const doc = creer(data, audience, variante);
      const base = (filename ?? `${data.reference}.pdf`).replace(/\.pdf$/i, '');
      doc?.save(`${base}${audience === 'direction' ? '_direction' : ''}${variante === 'simple' ? '_simple' : variante === 'moderne' ? '_moderne' : ''}.pdf`);
    } finally {
      setLoading(false);
    }
  };

  const preview = (data: DevisListItem, audience: PdfAudience = 'client', variante: VarianteDevisPdf = 'detaillee') => {
    setLoading(true);
    try {
      const doc = creer(data, audience, variante);
      if (doc) {
        const url = URL.createObjectURL(doc.output('blob'));
        window.open(url, '_blank');
        setTimeout(() => URL.revokeObjectURL(url), 10_000);
      }
    } finally {
      setLoading(false);
    }
  };

  /** Image PNG (toutes les pages dans une seule image) : téléchargée ou copiée pour WhatsApp / e-mail */
  const image = async (
    data: DevisListItem,
    audience: PdfAudience,
    variante: VarianteDevisPdf,
    action: 'telecharger' | 'copier',
    filename?: string,
    /** Pas de message « Image copiée » (l'appelant affiche le sien) */
    silencieux = false,
  ): Promise<'copiee' | 'telechargee' | null> => {
    const base = `${(filename ?? `${data.reference}.pdf`).replace(/\.pdf$/i, '')}${audience === 'direction' ? '_direction' : ''}${variante === 'simple' ? '_simple' : variante === 'moderne' ? '_moderne' : ''}`;
    setLoading(true);
    try {
      const doc = creer(data, audience, variante);
      if (!doc) return null;
      const png = pdfVersPng(doc);
      if (action === 'copier' && copieImagePossible()) {
        try {
          await copierImage(png);
          if (!silencieux) toast.success('Image copiée : collez-la (Ctrl+V) dans WhatsApp ou un e-mail');
          return 'copiee';
        } catch {
          toast.info('Copie refusée par le navigateur : l’image est téléchargée à la place');
        }
      } else if (action === 'copier') {
        toast.info('Copie impossible sur cette adresse (http) : l’image est téléchargée à la place');
      }
      telechargerBlob(await png, `${base}.png`);
      return 'telechargee';
    } catch {
      toast.error('L’image n’a pas pu être générée', 'Image');
      return null;
    } finally {
      setLoading(false);
    }
  };

  /** Même document en fichier (PDF ou PNG), pour le garder côté serveur (document envoyé au client) */
  const fichier = async (
    data: DevisListItem,
    audience: PdfAudience,
    variante: VarianteDevisPdf,
    type: 'pdf' | 'png',
    filename?: string,
  ): Promise<File | null> => {
    const base = (filename ?? `${data.reference}.pdf`).replace(/\.pdf$/i, '');
    try {
      const doc = creer(data, audience, variante);
      if (!doc) return null;
      if (type === 'pdf') return new File([doc.output('blob')], `${base}.pdf`, { type: 'application/pdf' });
      return new File([await pdfVersPng(doc)], `${base}.png`, { type: 'image/png' });
    } catch {
      return null;
    }
  };

  return { generate, preview, image, fichier, loading };
};

// Dans hooks/usePdfGenerator.ts — remplacer useAttestationPdf

export const useAttestationPdf = () => {
  const [loading, setLoading] = useState(false);
  const config = usePdfConfig();

  const generate = (
    data: AttestationEnteteItem[],
    selection: AttestationPdfSelection[],
    mode: AttestationPdfMode,          // ← nouveau
    designId?: PdfDesignId,
    filename?: string
  ) => {
    setLoading(true);
    try {
      const d = PDF_DESIGNS[designId ?? config.getDefaultDesign()];
      generateAttestationPdf(data, selection, mode, d, config.getLogo(), config.getStamp(), filename);
    } finally {
      setLoading(false);
    }
  };

  const preview = (
    data: AttestationEnteteItem[],
    selection: AttestationPdfSelection[],
    mode: AttestationPdfMode,          // ← nouveau
    designId?: PdfDesignId
  ) => {
    setLoading(true);
    try {
      const d = PDF_DESIGNS[designId ?? config.getDefaultDesign()];
      const doc = generateAttestationPdf(data, selection, mode, d, config.getLogo(), config.getStamp(), undefined, { returnDoc: true });
      if (doc) {
        const blob = doc.output('blob');
        const url = URL.createObjectURL(blob);
        window.open(url, '_blank');
        setTimeout(() => URL.revokeObjectURL(url), 10_000);
      }
    } finally {
      setLoading(false);
    }
  };

  return { generate, preview, loading };
};

export const useAssurancePdf = () => {
  const [loading, setLoading] = useState(false);
  const config = usePdfConfig();

  const generate = (
    data: AssuranceDevisDetail,
    audience: PdfAudience,
    designId?: PdfDesignId,
    filename?: string
  ) => {
    setLoading(true);
    try {
      const d = PDF_DESIGNS[designId ?? config.getDefaultDesign()];
      generateAssurancePdf(data, audience, d, config.getLogo(), config.getStamp(), filename);
    } finally {
      setLoading(false);
    }
  };

  const preview = (
    data: AssuranceDevisDetail,
    audience: PdfAudience,
    designId?: PdfDesignId
  ) => {
    setLoading(true);
    try {
      const d = PDF_DESIGNS[designId ?? config.getDefaultDesign()];
      const doc = generateAssurancePdf(data, audience, d, config.getLogo(), config.getStamp(), undefined, { returnDoc: true });
      if (doc) {
        const blob = doc.output('blob');
        const url = URL.createObjectURL(blob);
        window.open(url, '_blank');
        setTimeout(() => URL.revokeObjectURL(url), 10_000);
      }
    } finally {
      setLoading(false);
    }
  };

  return { generate, preview, loading };
};

export const useHotelPdf = () => {
  const [loading, setLoading] = useState(false);
  const config = usePdfConfig();

  const generate = (
    data: HotelProspectionEnteteItem,
    selection: HotelPdfSelection[],
    audience: PdfAudience = 'client',
    designId?: PdfDesignId,
    filename?: string
  ) => {
    setLoading(true);
    try {
      const d = PDF_DESIGNS[designId ?? config.getDefaultDesign()];
      generateHotelPdf(data, selection, d, audience, config.getLogo(), config.getStamp(), filename);
    } finally {
      setLoading(false);
    }
  };

  const preview = (
    data: HotelProspectionEnteteItem,
    selection: HotelPdfSelection[],
    audience: PdfAudience = 'client',
    designId?: PdfDesignId
  ) => {
    setLoading(true);
    try {
      const d = PDF_DESIGNS[designId ?? config.getDefaultDesign()];
      const doc = generateHotelPdf(data, selection, d, audience, config.getLogo(), config.getStamp(), undefined, { returnDoc: true });
      if (doc) {
        const blob = doc.output('blob');
        const url = URL.createObjectURL(blob);
        window.open(url, '_blank');
        setTimeout(() => URL.revokeObjectURL(url), 10_000);
      }
    } finally {
      setLoading(false);
    }
  };

  return { generate, preview, loading };
};

export const useVisaPdf = () => {
  const [loading, setLoading] = useState(false);
  const config = usePdfConfig();

  const generate = (
    data: VisaDevisDetail,
    audience: PdfAudience,
    designId?: PdfDesignId,
    filename?: string
  ) => {
    setLoading(true);
    try {
      const d = PDF_DESIGNS[designId ?? config.getDefaultDesign()];
      generateVisaPdf(data, audience, d, config.getLogo(), config.getStamp(), filename);
    } finally {
      setLoading(false);
    }
  };

  const preview = (
    data: VisaDevisDetail,
    audience: PdfAudience,
    designId?: PdfDesignId
  ) => {
    setLoading(true);
    try {
      const d = PDF_DESIGNS[designId ?? config.getDefaultDesign()];
      const doc = generateVisaPdf(data, audience, d, config.getLogo(), config.getStamp(), undefined, { returnDoc: true });
      if (doc) {
        const blob = doc.output('blob');
        const url  = URL.createObjectURL(blob);
        window.open(url, '_blank');
        setTimeout(() => URL.revokeObjectURL(url), 10_000);
      }
    } finally {
      setLoading(false);
    }
  };

  return { generate, preview, loading };
};

export const usePassagerPdf = () => {
  const [loading, setLoading] = useState(false);
  const config = usePdfConfig();

  const generate = (
    passagers: Passager[],
    filters: PassagerPdfFilters,
    designId?: PdfDesignId,
    filename?: string
  ) => {
    setLoading(true);
    try {
      const d = PDF_DESIGNS[designId ?? config.getDefaultDesign()];
      generatePassagerPdf(passagers, filters, d, config.getLogo(), config.getStamp(), filename);
    } finally {
      setLoading(false);
    }
  };

  const preview = (
    passagers: Passager[],
    filters: PassagerPdfFilters,
    designId?: PdfDesignId
  ) => {
    setLoading(true);
    try {
      const d = PDF_DESIGNS[designId ?? config.getDefaultDesign()];
      const doc = generatePassagerPdf(passagers, filters, d, config.getLogo(), config.getStamp(), undefined, { returnDoc: true });
      if (doc) {
        const blob = doc.output('blob');
        const url  = URL.createObjectURL(blob);
        window.open(url, '_blank');
        setTimeout(() => URL.revokeObjectURL(url), 10_000);
      }
    } finally {
      setLoading(false);
    }
  };

  return { generate, preview, loading };
};

export const useBilletPassagerPdf = () => {
  const [loading, setLoading] = useState(false);
  const config = usePdfConfig();

  const generate = (
    data: BilletPassagerData,
    styleId: BilletStyleId = 'elegant'
  ) => {
    setLoading(true);
    try {
      const style = BILLET_STYLES[styleId];
      generateBilletPassagerPdf(data, style, config.getLogo());
    } finally {
      setLoading(false);
    }
  };

  const preview = (
    data: BilletPassagerData,
    styleId: BilletStyleId = 'elegant'
  ) => {
    setLoading(true);
    try {
      const style = BILLET_STYLES[styleId];
      const doc = generateBilletPassagerPdf(data, style, config.getLogo(), undefined, { returnDoc: true });
      if (doc) {
        const blob = doc.output('blob');
        const url  = URL.createObjectURL(blob);
        window.open(url, '_blank');
        setTimeout(() => URL.revokeObjectURL(url), 10_000);
      }
    } finally {
      setLoading(false);
    }
  };

  /** Génère le PDF en mémoire et le renvoie comme fichier (ex. pour le joindre comme e-billet) */
  const generateFile = (
    data: BilletPassagerData,
    styleId: BilletStyleId = 'elegant',
    nomFichier = 'billet.pdf',
  ): File | null => {
    setLoading(true);
    try {
      const style = BILLET_STYLES[styleId];
      const doc = generateBilletPassagerPdf(data, style, config.getLogo(), undefined, { returnDoc: true });
      if (!doc) return null;
      return new File([doc.output('blob')], nomFichier, { type: 'application/pdf' });
    } finally {
      setLoading(false);
    }
  };

  return { generate, preview, generateFile, loading };
};