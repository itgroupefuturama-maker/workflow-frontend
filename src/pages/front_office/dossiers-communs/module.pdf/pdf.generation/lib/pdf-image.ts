// PDF (jsPDF) → une seule image PNG : toutes les pages l'une sous l'autre.
// pdf.js n'est chargé qu'au premier export en image (chunk séparé), pas au démarrage de l'application.
import type jsPDF from 'jspdf';

/** Hauteur maximale d'un canvas sûre dans Chrome / Safari (au-delà, toBlob renvoie une image vide) */
const HAUTEUR_MAX = 30_000;
const ECHELLE = 2; // netteté sur mobile (WhatsApp)
const ESPACE = 16; // px entre deux pages

async function chargerPdfJs() {
  const [pdfjs, worker] = await Promise.all([
    import('pdfjs-dist'),
    import('pdfjs-dist/build/pdf.worker.min.mjs?url'),
  ]);
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
  return pdfjs;
}

export async function pdfVersPng(doc: jsPDF): Promise<Blob> {
  return pdfOctetsVersPng(new Uint8Array(doc.output('arraybuffer')));
}

/** PDF quelconque (ex. e-billet de la compagnie) → une seule image PNG */
export async function pdfOctetsVersPng(octets: Uint8Array): Promise<Blob> {
  const pdfjs = await chargerPdfJs();
  const pdf = await pdfjs.getDocument({ data: octets }).promise;
  try {
    const pages = await Promise.all(Array.from({ length: pdf.numPages }, (_, i) => pdf.getPage(i + 1)));
    const tailles = pages.map((p) => p.getViewport({ scale: 1 }));
    const hauteur1 = tailles.reduce((s, v) => s + v.height, 0) + ESPACE * (pages.length - 1);
    const echelle = Math.min(ECHELLE, HAUTEUR_MAX / hauteur1);

    const largeur = Math.ceil(Math.max(...tailles.map((v) => v.width)) * echelle);
    const hauteur = Math.ceil(hauteur1 * echelle);
    const canvas = document.createElement('canvas');
    canvas.width = largeur;
    canvas.height = hauteur;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas indisponible');
    ctx.fillStyle = '#e2e8f0'; // séparation grise entre les pages
    ctx.fillRect(0, 0, largeur, hauteur);

    let y = 0;
    for (const page of pages) {
      const viewport = page.getViewport({ scale: echelle });
      const c = document.createElement('canvas');
      c.width = Math.ceil(viewport.width);
      c.height = Math.ceil(viewport.height);
      const pc = c.getContext('2d');
      if (!pc) throw new Error('Canvas indisponible');
      pc.fillStyle = '#ffffff';
      pc.fillRect(0, 0, c.width, c.height);
      await page.render({ canvasContext: pc, viewport }).promise;
      ctx.drawImage(c, 0, Math.round(y));
      y += viewport.height + ESPACE * echelle;
    }

    return await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Image non générée'))), 'image/png'),
    );
  } finally {
    void pdf.destroy();
  }
}

export function telechargerBlob(blob: Blob, nom: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = nom;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/** Copie possible ? (https ou localhost, et navigateur qui gère les images dans le presse-papiers) */
export const copieImagePossible = () =>
  typeof window !== 'undefined' && window.isSecureContext && !!navigator.clipboard?.write && typeof ClipboardItem !== 'undefined';

/**
 * Copie l'image dans le presse-papiers. La promesse est passée directement à ClipboardItem :
 * Safari exige que l'écriture démarre pendant le clic, avant la fin de la génération.
 */
export async function copierImage(blob: Promise<Blob>) {
  await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
}

/** Image quelconque (JPEG, WEBP…) → PNG : le presse-papiers n'accepte que le PNG */
export async function imageVersPng(blob: Blob): Promise<Blob> {
  if (blob.type === 'image/png') return blob;
  const bitmap = await createImageBitmap(blob);
  const canvas = document.createElement('canvas');
  canvas.width = bitmap.width;
  canvas.height = bitmap.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas indisponible');
  ctx.drawImage(bitmap, 0, 0);
  bitmap.close();
  return new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Image non générée'))), 'image/png'),
  );
}

/** Fichier enregistré (PDF ou image) → PNG, pour WhatsApp */
export async function fichierVersPng(url: string): Promise<Blob> {
  const res = await fetch(url, { credentials: 'include' });
  if (!res.ok) throw new Error(`Fichier illisible (${res.status})`);
  const blob = await res.blob();
  const pdf = blob.type === 'application/pdf' || /\.pdf($|\?)/i.test(url);
  if (pdf) return pdfOctetsVersPng(new Uint8Array(await blob.arrayBuffer()));
  if (blob.type.startsWith('image/') || /\.(png|jpe?g|webp)($|\?)/i.test(url)) return imageVersPng(blob);
  throw new Error('Format non pris en charge (PDF ou image attendus)');
}

/**
 * Fichier enregistré (PDF ou image) → PDF, pour l'envoyer tel quel (e-billet joint à WhatsApp).
 * Un PDF est rendu sans conversion ; une image est posée sur une page A4 (jsPDF chargé à la demande).
 */
export async function fichierVersPdf(url: string): Promise<Blob> {
  const res = await fetch(url, { credentials: 'include' });
  if (!res.ok) throw new Error(`Fichier illisible (${res.status})`);
  const blob = await res.blob();
  if (blob.type === 'application/pdf' || /\.pdf($|\?)/i.test(url)) {
    return blob.type === 'application/pdf' ? blob : new Blob([blob], { type: 'application/pdf' });
  }
  if (!(blob.type.startsWith('image/') || /\.(png|jpe?g|webp)($|\?)/i.test(url))) {
    throw new Error('Format non pris en charge (PDF ou image attendus)');
  }
  const png = await imageVersPng(blob);
  const bitmap = await createImageBitmap(png);
  const { width, height } = bitmap;
  bitmap.close();
  const { jsPDF } = await import('jspdf');
  const doc = new jsPDF({ unit: 'mm', format: 'a4', orientation: width > height ? 'landscape' : 'portrait' });
  const pw = doc.internal.pageSize.getWidth();
  const ph = doc.internal.pageSize.getHeight();
  const marge = 8;
  const echelle = Math.min((pw - 2 * marge) / width, (ph - 2 * marge) / height);
  const w = width * echelle;
  const h = height * echelle;
  doc.addImage(new Uint8Array(await png.arrayBuffer()), 'PNG', (pw - w) / 2, marge, w, h);
  return doc.output('blob');
}
