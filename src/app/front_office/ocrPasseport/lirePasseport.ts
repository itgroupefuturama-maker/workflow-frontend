// Lecture d'un passeport dans le navigateur (OCR Tesseract, rien n'est envoyé à un service extérieur).
// On ne lit que la bande MRZ du bas de la page : elle suffit à remplir la fiche et ses chiffres de contrôle disent
// si la lecture est juste. Le moteur (≈ 5 Mo, servi par notre site sous /tesseract/) n’est chargé qu’à la
// première lecture, puis gardé quelques minutes pour les passeports suivants.
import type { Worker } from 'tesseract.js';
import { combinerLectures, lectureSuffisante, lireMrz, type LectureMrz } from './mrz';
import {
  angleDuTexte, bas, contraste, dimensionsOrientees, localiserBande, rendre, seuillageAdaptatif, texteVertical, tourner,
  versCanvas, type Gris,
} from './imagePasseport';

const INACTIVITE_MS = 3 * 60 * 1000;

/**
 * Modèle Tesseract (fichier /tesseract/lang/<modele>.traineddata.gz). « mrz » : modèle entraîné sur des bandes MRZ
 * réelles (tesseractMRZ de Doubango, version « fast », la seule que le moteur WebAssembly sait exécuter).
 */
export type ModeleOcr = 'mrz';
let modeleCharge: ModeleOcr | null = null;
let moteur: Promise<Worker> | null = null;
let minuterie: ReturnType<typeof setTimeout> | null = null;

async function obtenirMoteur(modele: ModeleOcr): Promise<Worker> {
  if (moteur && modeleCharge !== modele) {
    const ancien = moteur;
    moteur = null;
    void ancien.then((w) => w.terminate()).catch(() => undefined);
  }
  if (!moteur) {
    modeleCharge = modele;
    moteur = (async () => {
      const { createWorker, OEM, PSM } = await import('tesseract.js');
      const base = `${window.location.origin}${import.meta.env.BASE_URL.replace(/\/$/, '')}/tesseract`;
      const w = await createWorker(modele, OEM.LSTM_ONLY, {
        workerPath: `${base}/worker.min.js`,
        corePath: `${base}/core`,
        langPath: `${base}/lang`,
        gzip: true,
      });
      await w.setParameters({
        tessedit_char_whitelist: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789<',
        tessedit_pageseg_mode: PSM.SINGLE_BLOCK,
      });
      return w;
    })();
    moteur.catch(() => { moteur = null; });
  }
  return moteur;
}

/** Libère le moteur après quelques minutes sans lecture */
function programmerArret() {
  if (minuterie) clearTimeout(minuterie);
  minuterie = setTimeout(() => {
    const m = moteur;
    moteur = null;
    void m?.then((w) => w.terminate()).catch(() => undefined);
  }, INACTIVITE_MS);
}

async function versImage(source: Blob, nom = ''): Promise<ImageBitmap> {
  const pdf = source.type === 'application/pdf' || /\.pdf$/i.test(nom);
  if (pdf) {
    const { pdfOctetsVersPng } = await import('../../../pages/front_office/dossiers-communs/module.pdf/pdf.generation/lib/pdf-image');
    return createImageBitmap(await pdfOctetsVersPng(new Uint8Array(await source.arrayBuffer())));
  }
  return createImageBitmap(source);
}

const ORIENTATIONS: (0 | 90 | 180 | 270)[] = [0, 180, 90, 270];
/** Hauteur d'une ligne de la bande, en pixels, pour une bonne lecture */
const HAUTEUR_LIGNE_CIBLE = 40;

/** Le texte lu contient-il une ligne qui ressemble à la bande (suite de chevrons) ? */
const ressembleBande = (texte: string) => texte.split('\n').some((x) => /[A-Z0-9]{4}<{5,}|<{8,}/.test(x.replace(/\s/g, '')));

/**
 * Lit la bande MRZ d'un passeport (image ou PDF). Renvoie null si aucune bande n'a pu être lue.
 * 1. La bande (2 lignes) est repérée sur une version réduite et redressée de la photo, puis seule cette bande est
 *    lue, redessinée en pleine netteté depuis l'image d'origine : c'est rapide (≈ 0,3 s par lecture).
 * 2. On s'arrête dès qu'une lecture est sûre (ligne 2 cohérente, ligne 1 propre) ; sinon d'autres préparations
 *    sont lues et combinées champ par champ (chiffres de contrôle, vote).
 * 3. Les autres orientations ne sont essayées que si aucune bande n'a été vue.
 * `jourDuVol` sert au type de passager (bébé, enfant, adulte).
 */
export async function lirePasseport(source: Blob, options: { nom?: string; jourDuVol?: Date; modele?: ModeleOcr } = {}): Promise<LectureMrz | null> {
  const img = await versImage(source, options.nom ?? (source instanceof File ? source.name : ''));
  try {
    const w = await obtenirMoteur(options.modele ?? 'mrz');
    const lectures: LectureMrz[] = [];
    let bandeVue = false;
    /** Lit une image préparée ; vrai quand la lecture est suffisante pour s'arrêter */
    const lire = async (g: Gris) => {
      const { data } = await w.recognize(versCanvas(g));
      if (ressembleBande(data.text)) bandeVue = true;
      const lu = lireMrz(data.text, options.jourDuVol);
      if (lu) lectures.push(lu);
      return lectureSuffisante(lectures);
    };
    const resultat = () => combinerLectures(lectures, options.jourDuVol);

    /**
     * Angle et bande repérés dans un sens donné. La bande est en bas de la page : on la cherche dans les 60 % du bas.
     * Deux angles candidats : celui de la page entière, et celui du bas seul (photo en perspective) ; on garde celui
     * où les 2 lignes de la bande apparaissent.
     */
    const reperer = (o: 0 | 90 | 180 | 270) => {
      const { l, h } = dimensionsOrientees(img, o);
      const echelle = Math.min(1, 1000 / Math.max(l, h));
      const reduit = rendre(img, o, echelle);
      const angles = [angleDuTexte(reduit), angleDuTexte(bas(reduit, 0.6))].filter((a, i, t) => i === 0 || Math.abs(a - t[0]) >= 1);
      const essais = angles.map((angle) => ({ echelle, angle, bande: localiserBande(rendre(img, o, echelle, angle), 0.4) }));
      // Bandes à lire, celles où les 2 lignes apparaissent d'abord
      return { echelle, angles, essais: [...essais.filter((e) => e.bande?.deuxLignes), ...essais.filter((e) => e.bande && !e.bande.deuxLignes)] };
    };
    // Bande visible à l'endroit : on commence par là. Sinon, texte vertical : passeport tourné d'un quart de tour.
    const aLEndroit = reperer(0);
    const apercu = rendre(img, 0, Math.min(1, 800 / Math.max(img.width, img.height)));
    const orientations: (0 | 90 | 180 | 270)[] = !aLEndroit.essais.length && texteVertical(apercu) ? [90, 270, 0, 180]
      : img.height > img.width ? ORIENTATIONS : [0, 180];

    for (const o of orientations) {
      const { l } = dimensionsOrientees(img, o);
      const { echelle, angles, essais } = o === 0 ? aLEndroit : reperer(o);
      for (const { angle: angleEssai, bande } of essais) {
        if (!bande) continue;
        let ruban = rendre(img, o, echelle, angleEssai, bande.zone, Math.min(5, HAUTEUR_LIGNE_CIBLE / bande.hauteurLigne));
        // Photo en perspective : la bande n'a pas tout à fait l'angle du reste de la page
        const angleBande = angleDuTexte(ruban);
        if (Math.abs(angleBande) >= 0.4) ruban = tourner(ruban, -angleBande);
        for (const preparer of [contraste, (g: Gris) => seuillageAdaptatif(g, 1 / 20, 0.15), (g: Gris) => seuillageAdaptatif(g, 1 / 10, 0.1)]) {
          if (await lire(preparer(ruban))) return resultat();
        }
      }
      // Secours : bas de la page (bande non repérée, ou mal lue), avec chacun des angles candidats
      for (const a of angles) {
        const page = rendre(img, o, Math.min(2.5, 1600 / l), a);
        for (const preparer of [(g: Gris) => contraste(bas(g, 0.45)), (g: Gris) => seuillageAdaptatif(bas(g, 0.45))]) {
          if (await lire(preparer(page))) return resultat();
        }
      }
      // Bande vue dans ce sens : inutile d'essayer les autres orientations
      if (lectures.length || bandeVue) break;
    }
    return resultat();
  } finally {
    img.close();
    programmerArret();
  }
}

/** Passeport déjà enregistré sur le serveur (lien par /api) */
export async function lirePasseportDepuisUrl(url: string, options: { nom?: string; jourDuVol?: Date } = {}) {
  const res = await fetch(url, { credentials: 'include' });
  if (!res.ok) throw new Error(`Passeport illisible (${res.status})`);
  return lirePasseport(await res.blob(), { nom: options.nom ?? url, jourDuVol: options.jourDuVol });
}
