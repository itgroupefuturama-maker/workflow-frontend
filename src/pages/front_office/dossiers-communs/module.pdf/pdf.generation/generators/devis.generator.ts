import jsPDF from 'jspdf';
import type { DevisListItem, DevisLigne, DevisExigence } from '../types/devis.types';
import type { PdfDesign, PdfAudience } from '../types/pdf-design.types';
import { drawWatermark, fmt } from '../lib/pdf-base';
import { adresseUneLigne, agence, contactUneLigne } from '../../../../../../app/parametresAgence';
import { libelleClasse } from '../../../../../../app/front_office/classeVol';

// ---------------------------------------------------------------------
// DEVIS PDF - deux variantes (simple / détaillée) x deux audiences, lignes groupées par compagnie :
//   - client    : itineraire, prix clair, conditions, signature
//   - direction : + synthese financiere, commissions (% / devise / Ar),
//                 detail achat compagnie vs vente client par vol
// Les couleurs, le logo, le cachet et les textes viennent du PdfDesign.
// ---------------------------------------------------------------------

type RGB = [number, number, number];
type Align = 'left' | 'center' | 'right';
type Cell = string | string[];

const PW = 210;
const PH = 297;
const M = 14;
const CW = PW - 2 * M;
const BOTTOM = PH - 20; // zone reservee au pied de page

const C: Record<
  'ink' | 'text' | 'muted' | 'light' | 'line' | 'soft' | 'white' | 'sub'
  | 'green' | 'greenBg' | 'red' | 'amber' | 'amberBg',
  RGB
> = {
  ink:     [15, 23, 42],
  text:    [51, 65, 85],
  muted:   [100, 116, 139],
  light:   [148, 163, 184],
  line:    [226, 232, 240],
  soft:    [248, 250, 252],
  white:   [255, 255, 255],
  sub:     [203, 213, 225],
  green:   [4, 120, 87],
  greenBg: [236, 253, 245],
  red:     [185, 28, 28],
  amber:   [180, 83, 9],
  amberBg: [255, 251, 235],
};

// Identité de l'agence lue au moment de la génération (Paramètres de l'application, en base)
const AGENCE = {
  get nom() { return agence().nomCommercial; },
  get slogan() { return agence().slogan || `Agence de voyages - ${agence().pays ?? 'Madagascar'}`; },
  get adresse() { return adresseUneLigne(); },
  get contact() { return contactUneLigne(agence(), 1, '  |  '); },
};

// --- Texte : helvetica = Latin-1 uniquement --------------------------
function sanitize(s: string): string {
  return s
    .replace(/\u2192/g, '>').replace(/\u2190/g, '<').replace(/\u2194/g, '<>')
    .replace(/\u21D2/g, '=>').replace(/\u21D0/g, '<=')
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D\u00AB\u00BB]/g, '"')
    .replace(/[\u00A0\u202F]/g, ' ')
    .replace(/\u00B7/g, '|').replace(/\u2022/g, '-').replace(/\u2026/g, '...')
    .replace(/\u00D7/g, 'x').replace(/\u00F7/g, '/')
    // eslint-disable-next-line no-control-regex
    .replace(/[^\u0000-\u00FF]/g, '');
}

const t = (v: unknown, fb = '-'): string =>
  v === null || v === undefined || v === '' ? fb : sanitize(String(v));
const num = (v: unknown): number => {
  const x = Number(v);
  return Number.isFinite(x) ? x : 0;
};
const ar = (v: unknown) => fmt.ariary(Math.round(num(v)));
const dev = (v: unknown, devise?: string | null) =>
  `${fmt.number(num(v), 2)}${devise ? ` ${t(devise, '')}` : ''}`;
const pct = (v: unknown) => `${fmt.number(num(v), 2)} %`;
const label = (s: unknown): string => {
  const x = t(s, '');
  if (!x) return '-';
  const clean = x.replace(/_/g, ' ').toLowerCase();
  return clean.charAt(0).toUpperCase() + clean.slice(1);
};

function validDate(iso?: string | null): Date | null {
  if (!iso) return null;
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? null : d;
}
const longDate = (iso?: string | null) => {
  const d = validDate(iso);
  return d
    ? sanitize(d.toLocaleDateString('fr-FR', { weekday: 'short', day: '2-digit', month: 'short', year: 'numeric' }))
    : '-';
};
const shortDate = (iso?: string | null) => (validDate(iso) ? fmt.date(iso as string) : '-');
const hour = (iso?: string | null) => {
  const d = validDate(iso);
  return d ? sanitize(d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })) : '--:--';
};

// --- Primitives de dessin --------------------------------------------
interface Ctx {
  doc: jsPDF;
  y: number;
  design: PdfDesign;
  logo?: string;
  ref: string;
  direction: boolean;
  /** Services inclus dans tout billet, relevés sur toutes les lignes du devis */
  inclus: ServiceInclus[];
}

const fillC = (doc: jsPDF, c: RGB) => doc.setFillColor(c[0], c[1], c[2]);
const drawC = (doc: jsPDF, c: RGB) => doc.setDrawColor(c[0], c[1], c[2]);
const textC = (doc: jsPDF, c: RGB) => doc.setTextColor(c[0], c[1], c[2]);
function font(doc: jsPDF, size: number, style: 'normal' | 'bold' = 'normal', color: RGB = C.text) {
  doc.setFont('helvetica', style);
  doc.setFontSize(size);
  textC(doc, color);
}
function fit(doc: jsPDF, s: string, w: number): string {
  if (doc.getTextWidth(s) <= w) return s;
  let r = s;
  while (r.length > 1 && doc.getTextWidth(`${r}...`) > w) r = r.slice(0, -1);
  return `${r}...`;
}
const primary = (ctx: Ctx): RGB => ctx.design.colors.headerBg;
const accent = (ctx: Ctx): RGB => ctx.design.colors.accentLine;

function drawMiniHeader(ctx: Ctx) {
  const { doc } = ctx;
  fillC(doc, primary(ctx));
  doc.rect(0, 0, PW, 14, 'F');
  fillC(doc, accent(ctx));
  doc.rect(0, 14, PW, 0.8, 'F');
  font(doc, 10, 'bold', C.white);
  doc.text(AGENCE.nom, M, 9);
  font(doc, 8, 'normal', C.sub);
  doc.text(
    `Devis N° ${ctx.ref}${ctx.direction ? '  |  USAGE INTERNE' : ''}  (suite)`,
    PW - M, 9, { align: 'right' },
  );
  ctx.y = 22;
}

/** Saute de page si la hauteur demandee ne tient pas. Retourne true si saut. */
function ensure(ctx: Ctx, h: number): boolean {
  if (ctx.y + h <= BOTTOM) return false;
  ctx.doc.addPage();
  drawWatermark(ctx.doc, ctx.design);
  drawMiniHeader(ctx);
  return true;
}

function section(ctx: Ctx, title: string, hint?: string) {
  ensure(ctx, 30);
  const { doc } = ctx;
  fillC(doc, accent(ctx));
  doc.rect(M, ctx.y, 1.4, 5.5, 'F');
  font(doc, 11, 'bold', C.ink);
  doc.text(title, M + 4, ctx.y + 4.4);
  if (hint) {
    font(doc, 7.5, 'normal', C.muted);
    doc.text(hint, PW - M, ctx.y + 4.4, { align: 'right' });
  }
  ctx.y += 9;
}

// --- En-tete principal -----------------------------------------------
function drawMainHeader(ctx: Ctx, title: string, dateEmission: string, references?: string) {
  const { doc } = ctx;
  const H = 32;
  fillC(doc, primary(ctx));
  doc.rect(0, 0, PW, H, 'F');
  fillC(doc, accent(ctx));
  doc.rect(0, H, PW, 1.2, 'F');

  let x = M;
  if (ctx.logo) {
    try {
      fillC(doc, C.white);
      doc.roundedRect(M, 6, 20, 20, 2, 2, 'F');
      doc.addImage(ctx.logo, 'PNG', M + 1, 7, 18, 18);
      x = M + 25;
    } catch {
      x = M;
    }
  }
  font(doc, 14, 'bold', C.white);
  doc.text(AGENCE.nom, x, 12.5);
  font(doc, 7.5, 'normal', C.sub);
  doc.text(t(ctx.design.staticTexts?.headerSubtitle, AGENCE.slogan), x, 17.5);
  doc.text(AGENCE.adresse, x, 22);
  doc.text(AGENCE.contact, x, 26.5);

  font(doc, 20, 'bold', C.white);
  doc.text(title, PW - M, 14, { align: 'right' });
  font(doc, 9, 'bold', C.white);
  doc.text(`N° ${ctx.ref}`, PW - M, 20.5, { align: 'right' });
  font(doc, 7.5, 'normal', C.sub);
  doc.text(`Émis le ${dateEmission}`, PW - M, 25.5, { align: 'right' });
  if (references) doc.text(fit(doc, references, 90), PW - M, 29.5, { align: 'right' });

  ctx.y = H + 1.2;
  if (ctx.direction) {
    fillC(doc, C.red);
    doc.rect(0, ctx.y, PW, 7, 'F');
    font(doc, 7.5, 'bold', C.white);
    doc.text(
      'DOCUMENT INTERNE DIRECTION  |  CONFIDENTIEL - NE PAS TRANSMETTRE AU CLIENT',
      PW / 2, ctx.y + 4.7, { align: 'center' },
    );
    ctx.y += 7;
  }
  ctx.y += 7;
}

// --- Tableau generique -----------------------------------------------
interface Col { label: string; w: number; align?: Align }
interface TableOpts { foot?: Cell[]; size?: number; boldCols?: number[]; headBg?: RGB }

function cellText(doc: jsPDF, s: string, x: number, w: number, y: number, align: Align = 'left') {
  const pad = 2.2;
  if (align === 'right') doc.text(s, x + w - pad, y, { align: 'right' });
  else if (align === 'center') doc.text(s, x + w / 2, y, { align: 'center' });
  else doc.text(s, x + pad, y);
}

function table(ctx: Ctx, cols: Col[], rows: Cell[][], opts: TableOpts = {}) {
  const { doc } = ctx;
  const size = opts.size ?? 7.8;
  const pad = 2.2;
  const asc = size * 0.3528;
  const lh = asc * 1.3;

  const head = () => {
    const hh = 7.5;
    fillC(doc, opts.headBg ?? primary(ctx));
    doc.rect(M, ctx.y, CW, hh, 'F');
    font(doc, 7, 'bold', C.white);
    let x = M;
    cols.forEach(c => {
      cellText(doc, fit(doc, c.label, c.w - 3), x, c.w, ctx.y + 4.9, c.align);
      x += c.w;
    });
    ctx.y += hh;
  };

  ensure(ctx, 7.5 + 12);
  head();
  rows.forEach((r, ri) => {
    const lines = r.map(c => (Array.isArray(c) ? c : [c]));
    const n = Math.max(1, ...lines.map(l => l.length));
    const hRow = pad * 2 + asc + (n - 1) * lh + 0.6;
    if (ensure(ctx, hRow)) head();
    if (ri % 2 === 1) {
      fillC(doc, C.soft);
      doc.rect(M, ctx.y, CW, hRow, 'F');
    }
    let x = M;
    lines.forEach((ls, ci) => {
      const col = cols[ci];
      ls.forEach((s, li) => {
        const first = li === 0;
        font(
          doc,
          first ? size : size - 1,
          first && opts.boldCols?.includes(ci) ? 'bold' : 'normal',
          first ? C.ink : C.muted,
        );
        cellText(doc, fit(doc, s, col.w - 4.4), x, col.w, ctx.y + pad + asc + li * lh, col.align);
      });
      x += col.w;
    });
    drawC(doc, C.line);
    doc.setLineWidth(0.2);
    doc.line(M, ctx.y + hRow, M + CW, ctx.y + hRow);
    ctx.y += hRow;
  });

  if (opts.foot) {
    const hf = 8;
    ensure(ctx, hf);
    fillC(doc, [241, 245, 249]);
    doc.rect(M, ctx.y, CW, hf, 'F');
    drawC(doc, C.light);
    doc.setLineWidth(0.3);
    doc.line(M, ctx.y, M + CW, ctx.y);
    let x = M;
    opts.foot.forEach((c, ci) => {
      const s = Array.isArray(c) ? c[0] : c;
      font(doc, size, 'bold', C.ink);
      cellText(doc, fit(doc, s, cols[ci].w - 4.4), x, cols[ci].w, ctx.y + 5.2, cols[ci].align);
      x += cols[ci].w;
    });
    ctx.y += hf;
  }
  ctx.y += 5;
}

// --- Pastilles -------------------------------------------------------
interface Chip { text: string; tone: 'green' | 'neutral' | 'amber' }
function chips(ctx: Ctx, list: Chip[]) {
  const { doc } = ctx;
  const h = 6;
  ensure(ctx, h + 3);
  let x = M;
  list.forEach(c => {
    font(doc, 7.3, 'bold', c.tone === 'green' ? C.green : c.tone === 'amber' ? C.amber : C.text);
    const w = Math.min(doc.getTextWidth(c.text) + 6, CW);
    if (x + w > M + CW) {
      x = M;
      ctx.y += h + 2;
      ensure(ctx, h + 3);
    }
    fillC(doc, c.tone === 'green' ? C.greenBg : c.tone === 'amber' ? C.amberBg : [241, 245, 249]);
    doc.roundedRect(x, ctx.y, w, h, 3, 3, 'F');
    doc.text(fit(doc, c.text, w - 6), x + 3, ctx.y + 4.1);
    x += w + 2.5;
  });
  ctx.y += h + 6;
}

// --- Donnees d'une ligne ---------------------------------------------
function airport(l: DevisLigne, side: 'dep' | 'arr'): { code: string; name: string } {
  const raw = side === 'dep' ? l.aeroportDepart : l.aeroportArrivee;
  const parts = (l.itineraire ?? '').split(/\s*(?:->|>|\/|–|—|-)\s*/).filter(Boolean);
  const fromItin = side === 'dep' ? parts[0] : parts[parts.length - 1];
  const m = (raw ?? '').match(/\b([A-Z]{3})\b/);
  const code = t(m ? m[1] : (fromItin ?? raw), '---');
  const name = t(raw ?? fromItin, '');
  return { code, name: name === code ? '' : name };
}

const pax = (l: DevisLigne) => `${num(l.nombre) || 1} x ${label(l.typePassager)}`;
const trajet = (l: DevisLigne) => `${airport(l, 'dep').code} > ${airport(l, 'arr').code}`;
const venteAr = (l: DevisLigne) =>
  num(l.montantBilletClientAriary) + num(l.montantServiceClientAriary) + num(l.montantPenaliteClientAriary);
const achatAr = (l: DevisLigne) =>
  num(l.montantBilletCompagnieAriary) + num(l.montantServiceCompagnieAriary) + num(l.montantPenaliteCompagnieAriary);
const enDevise = (ariary: unknown, l: DevisLigne) =>
  num(l.tauxEchange) > 0 ? num(ariary) / num(l.tauxEchange) : 0;

/** « Escale RUN 2h00 » ('' = vol direct) */
const texteEscale = (l: DevisLigne) =>
  l.dureeEscale || l.aeroportEscale ? ['Escale', t(l.aeroportEscale, ''), t(l.dureeEscale, '')].filter(Boolean).join(' ') : '';
/** « Changement d'avion > A320 (MD051) » ; court : « Chgt d'avion > A320 » ('' sans changement) */
const texteChangementAvion = (l: DevisLigne, court = false) => {
  if (!l.changementAvion || !texteEscale(l)) return '';
  const avion = l.avionCorrespondance ? ` > ${t(l.avionCorrespondance)}` : '';
  const vol = !court && l.numeroVolCorrespondance ? ` (${t(l.numeroVolCorrespondance)})` : '';
  return `${court ? 'Chgt d\'avion' : 'Changement d\'avion'}${avion}${vol}`;
};

/** Un passager par ligne : « Passager : RAKOTO Jean » ou « Passager 1 : … », « Passager 2 : … » ([] : devis) */
const lignesPassagers = (l: DevisLigne): string[] => {
  const noms = (l.passagers ?? []).map((x) => t(x, '')).filter(Boolean);
  return noms.length === 1 ? [`Passager : ${noms[0]}`] : noms.map((n, i) => `Passager ${i + 1} : ${n}`);
};

/** Retour d'un aller-retour : pas de prix propre (« Inclus dans l'aller » au lieu de « 0 Ar ») */
const estRetour = (l: DevisLigne) => l.typeTrajet === 'RETOUR' || !!l.ligneAllerId;
const INCLUS = 'Inclus';

// --- Carte d'un vol --------------------------------------------------
function flightCard(ctx: Ctx, l: DevisLigne, i: number, n: number) {
  const { doc } = ctx;
  const h = 37;
  ensure(ctx, h + 4);
  const y = ctx.y;

  fillC(doc, C.white);
  doc.roundedRect(M, y, CW, h, 2, 2, 'F');
  fillC(doc, C.soft);
  doc.rect(M + 0.3, y + 0.3, CW - 0.6, 8.4, 'F');

  // Bandeau : n de vol, classe, appareil, passagers
  fillC(doc, primary(ctx));
  doc.roundedRect(M + 4, y + 2, 17, 4.8, 1, 1, 'F');
  font(doc, 6.5, 'bold', C.white);
  doc.text(n > 1 ? `VOL ${i + 1}/${n}` : 'VOL', M + 12.5, y + 5.3, { align: 'center' });
  font(doc, 8.5, 'bold', C.ink);
  const vol = t(l.numeroVol);
  doc.text(vol, M + 24, y + 5.6);
  const wVol = doc.getTextWidth(vol);
  font(doc, 7.5, 'normal', C.muted);
  const det = [`Classe ${libelleClasse(l.classe) || '-'}`, l.avion ? `Appareil ${t(l.avion)}` : '']
    .filter(Boolean).join('   |   ');
  doc.text(fit(doc, `   |   ${det}`, 95), M + 24 + wVol, y + 5.6);
  font(doc, 8, 'bold', C.ink);
  doc.text(pax(l), PW - M - 4, y + 5.6, { align: 'right' });

  // Corps : depart / trajet / arrivee
  const dep = airport(l, 'dep');
  const arr = airport(l, 'arr');
  const by = y + 19;
  const big = (code: string) => (code.length <= 4 ? 17 : 12);

  font(doc, big(dep.code), 'bold', C.ink);
  doc.text(fit(doc, dep.code, 55), M + 6, by + 1);
  font(doc, 7, 'normal', C.muted);
  if (dep.name) doc.text(fit(doc, dep.name, 55), M + 6, by + 6);
  font(doc, 8, 'bold', C.text);
  doc.text(`${hour(l.dateHeureDepart)}   ${longDate(l.dateHeureDepart)}`, M + 6, by + 11.5);

  font(doc, big(arr.code), 'bold', C.ink);
  doc.text(fit(doc, arr.code, 55), PW - M - 6, by + 1, { align: 'right' });
  font(doc, 7, 'normal', C.muted);
  if (arr.name) doc.text(fit(doc, arr.name, 55), PW - M - 6, by + 6, { align: 'right' });
  font(doc, 8, 'bold', C.text);
  doc.text(`${hour(l.dateHeureArrive)}   ${longDate(l.dateHeureArrive)}`, PW - M - 6, by + 11.5, { align: 'right' });

  const x1 = M + 66;
  const x2 = PW - M - 66;
  const mx = (x1 + x2) / 2;
  drawC(doc, C.light);
  doc.setLineWidth(0.3);
  doc.setLineDashPattern([1, 1], 0);
  doc.line(x1, by - 1, x2, by - 1);
  doc.setLineDashPattern([], 0);
  fillC(doc, accent(ctx));
  doc.circle(x1, by - 1, 0.9, 'F');
  doc.circle(x2, by - 1, 0.9, 'F');
  fillC(doc, primary(ctx));
  doc.triangle(mx - 2.2, by - 2.8, mx - 2.2, by + 0.8, mx + 2.4, by - 1, 'F');
  font(doc, 7, 'normal', C.muted);
  doc.text(l.dureeVol ? `Durée ${t(l.dureeVol)}` : 'Durée -', mx, by - 4.5, { align: 'center' });
  doc.text(fit(doc, texteEscale(l) || 'Vol direct', x2 - x1 - 4), mx, by + 4.5, { align: 'center' });
  if (texteChangementAvion(l)) {
    font(doc, 6.6, 'bold', C.amber);
    doc.text(fit(doc, texteChangementAvion(l), x2 - x1 + 16), mx, by + 8.2, { align: 'center' });
  }

  drawC(doc, C.line);
  doc.setLineWidth(0.25);
  doc.roundedRect(M, y, CW, h, 2, 2, 'S');
  ctx.y += h + 4;
}

// --- Bande total -----------------------------------------------------
function totalBand(ctx: Ctx, title: string, sub: string, amount: string) {
  const { doc } = ctx;
  ensure(ctx, 21);
  fillC(doc, primary(ctx));
  doc.roundedRect(M, ctx.y, CW, 16, 2, 2, 'F');
  font(doc, 10, 'bold', C.white);
  doc.text(title, M + 6, ctx.y + 7);
  font(doc, 7, 'normal', C.sub);
  doc.text(sub, M + 6, ctx.y + 12);
  font(doc, 16, 'bold', C.white);
  doc.text(amount, PW - M - 6, ctx.y + 10.5, { align: 'right' });
  ctx.y += 21;
}

function note(ctx: Ctx, text: string, tone: 'muted' | 'amber' = 'muted') {
  const { doc } = ctx;
  font(doc, 7.3, 'normal', tone === 'amber' ? C.amber : C.muted);
  const lines = doc.splitTextToSize(text, CW - (tone === 'amber' ? 8 : 0)) as string[];
  const h = lines.length * 3.4 + (tone === 'amber' ? 4 : 0);
  ensure(ctx, h + 2);
  font(doc, 7.3, 'normal', tone === 'amber' ? C.amber : C.muted);
  if (tone === 'amber') {
    fillC(doc, C.amberBg);
    doc.roundedRect(M, ctx.y - 1, CW, h, 1.5, 1.5, 'F');
    doc.text(lines, M + 4, ctx.y + 2.6);
  } else {
    doc.text(lines, M, ctx.y + 2);
  }
  ctx.y += h + 3;
}

// --- Tuiles KPI (direction) ------------------------------------------
interface Kpi { label: string; value: string; sub?: string; tone?: 'green' | 'default' }
function kpis(ctx: Ctx, list: Kpi[]) {
  const { doc } = ctx;
  const gap = 3;
  const w = (CW - gap * (list.length - 1)) / list.length;
  const h = 21;
  ensure(ctx, h + 4);
  list.forEach((k, i) => {
    const x = M + i * (w + gap);
    const green = k.tone === 'green';
    fillC(doc, green ? C.greenBg : C.soft);
    drawC(doc, green ? [167, 243, 208] : C.line);
    doc.setLineWidth(0.25);
    doc.roundedRect(x, ctx.y, w, h, 2, 2, 'FD');
    font(doc, 6.6, 'bold', green ? C.green : C.muted);
    doc.text(k.label.toUpperCase(), x + 3.5, ctx.y + 5.5);
    font(doc, 11, 'bold', green ? C.green : C.ink);
    doc.text(fit(doc, k.value, w - 7), x + 3.5, ctx.y + 12.5);
    if (k.sub) {
      font(doc, 6.6, 'normal', C.muted);
      doc.text(fit(doc, k.sub, w - 7), x + 3.5, ctx.y + 17.5);
    }
  });
  ctx.y += h + 6;
}

// --- Exigences -------------------------------------------------------
function collectExigences(devis: DevisListItem, lignes: DevisLigne[]): DevisExigence[] {
  const all: DevisExigence[] = [...(devis.data?.exigencesVoyage ?? [])];
  lignes.forEach(l =>
    (l.destinationVoyage?.pays?.paysVoyage ?? []).forEach(pv => {
      if (pv?.exigenceVoyage) all.push(pv.exigenceVoyage);
    }),
  );
  const seen = new Set<string>();
  return all.filter(e => {
    const key = e.id ?? `${e.type}|${e.description}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function drawExigences(ctx: Ctx, list: DevisExigence[]) {
  const { doc } = ctx;
  list.forEach(e => {
    font(doc, 7.8, 'normal', C.text);
    const lines = doc.splitTextToSize(t(e.description, ''), CW - 10) as string[];
    const h = 5 + lines.length * 3.6 + 2;
    ensure(ctx, h);
    fillC(doc, accent(ctx));
    doc.rect(M + 1, ctx.y + 0.6, 1.8, 1.8, 'F');
    font(doc, 8, 'bold', C.ink);
    doc.text(label(e.type), M + 6, ctx.y + 2.4);
    if (e.perimetre) {
      font(doc, 7, 'normal', C.muted);
      doc.text(label(e.perimetre), PW - M, ctx.y + 2.4, { align: 'right' });
    }
    font(doc, 7.8, 'normal', C.text);
    doc.text(lines, M + 6, ctx.y + 6.4);
    ctx.y += h;
  });
  ctx.y += 3;
}

// --- Signatures ------------------------------------------------------
function signatures(ctx: Ctx, stamp?: string) {
  const { doc } = ctx;
  const h = 34;
  ensure(ctx, h + 4);
  const w = (CW - 6) / 2;
  const boxes = [
    { title: ctx.direction ? 'Visa de la Direction' : 'Bon pour accord - Client', sub: 'Date, nom et signature' },
    { title: `Pour ${AGENCE.nom}`, sub: 'Cachet et signature' },
  ];
  boxes.forEach((b, i) => {
    const x = M + i * (w + 6);
    drawC(doc, C.line);
    doc.setLineWidth(0.25);
    doc.roundedRect(x, ctx.y, w, h, 2, 2, 'S');
    font(doc, 8, 'bold', C.ink);
    doc.text(b.title, x + 4, ctx.y + 6);
    font(doc, 7, 'normal', C.muted);
    doc.text(b.sub, x + 4, ctx.y + 10.5);
    if (i === 1 && stamp) {
      try {
        doc.addImage(stamp, 'PNG', x + w - 34, ctx.y + 8, 30, 24);
      } catch { /* cachet illisible : cadre laisse vide */ }
    }
  });
  ctx.y += h + 4;
}

// --- Pied de page sur toutes les pages -------------------------------
function footers(ctx: Ctx, ligne2: string) {
  const { doc } = ctx;
  const n = doc.getNumberOfPages();
  for (let p = 1; p <= n; p++) {
    doc.setPage(p);
    drawC(doc, C.line);
    doc.setLineWidth(0.3);
    doc.line(M, PH - 15, PW - M, PH - 15);
    font(doc, 7, 'bold', C.text);
    doc.text(AGENCE.nom, M, PH - 10.5);
    const wn = doc.getTextWidth(AGENCE.nom);
    font(doc, 7, 'normal', C.muted);
    doc.text(`  |  ${AGENCE.contact}`, M + wn, PH - 10.5);
    font(doc, 6.5, 'normal', ctx.direction ? C.red : C.light);
    doc.text(fit(doc, ligne2, CW - 25), M, PH - 6.5);
    font(doc, 7, 'bold', C.muted);
    doc.text(`Page ${p} / ${n}`, PW - M, PH - 10.5, { align: 'right' });
  }
}

// --- Regroupement par compagnie (devis multi-compagnies) --------------
interface GroupeCompagnie {
  cle: string;
  nom: string;
  lignes: DevisLigne[];
  vente: number;
  achat: number;
  com: number;
}

type FournisseurPdf = { id?: string; code?: string; libelle?: string } | null | undefined;

function grouperParCompagnie(lignes: DevisLigne[], defaut: FournisseurPdf): GroupeCompagnie[] {
  const groupes = new Map<string, GroupeCompagnie>();
  lignes.forEach(l => {
    const f = l.fournisseur ?? defaut;
    const cle = f?.id || f?.code || f?.libelle || '-';
    let g = groupes.get(cle);
    if (!g) {
      g = { cle, nom: t(f?.libelle ?? f?.code, 'Compagnie'), lignes: [], vente: 0, achat: 0, com: 0 };
      groupes.set(cle, g);
    }
    g.lignes.push(l);
    g.vente += venteAr(l);
    g.achat += achatAr(l);
    g.com += num(l.commissionEnAriary);
  });
  return [...groupes.values()];
}

/** % appliqué d'une ligne (sur la ligne depuis la refonte, sinon celui de l'entête) */
const tauxCom = (l: DevisLigne, defaut: number) =>
  l.commissionAppliquer != null && l.commissionAppliquer !== '' ? num(l.commissionAppliquer) : defaut;

const plageTaux = (lignes: DevisLigne[], defaut: number): string => {
  const taux = lignes.map(l => tauxCom(l, defaut));
  if (!taux.length) return pct(defaut);
  const min = Math.min(...taux);
  const max = Math.max(...taux);
  return min === max ? pct(min) : `${pct(min)} à ${pct(max)}`;
};

// --- Services (2026-12-16_SERVICES_INCLUS_PAR_DEFAUT_REPONSE) ---------
// Un service « inclus par défaut » (ex. bagage à main) est affiché sur CHAQUE vol, même non coché sur la ligne,
// avec la précision de la ligne si elle en a une, sinon sa valeur par défaut. Puis les services choisis.
interface ServiceInclus { cle: string; nom: string; type: string; defaut: string }
interface ServiceAffiche { nom: string; type: string; valeur: string; inclus: boolean }

const cleService = (s: DevisLigne['serviceProspectionLigne'][number]) =>
  t(s.serviceSpecifique?.code ?? s.serviceSpecifique?.libelle, '');

/** Services inclus relevés sur toutes les lignes (une ligne ancienne peut ne pas avoir l'entrée) */
function servicesInclusDuDevis(lignes: DevisLigne[]): ServiceInclus[] {
  const vus = new Map<string, ServiceInclus>();
  lignes.forEach(l => (l.serviceProspectionLigne ?? []).forEach(s => {
    const cle = cleService(s);
    if (!s.serviceSpecifique?.inclusParDefaut || !cle || vus.has(cle)) return;
    vus.set(cle, {
      cle,
      nom: t(s.serviceSpecifique.libelle ?? s.serviceSpecifique.code, ''),
      type: label(s.serviceSpecifique.type ?? s.serviceSpecifique.typeService),
      defaut: t(s.serviceSpecifique.valeurParDefaut, ''),
    });
  }));
  return [...vus.values()];
}

/** Services à montrer pour un vol : inclus d'abord, puis ceux choisis sur la ligne ('false' = non choisi) */
function servicesAffiches(l: DevisLigne, inclus: ServiceInclus[]): ServiceAffiche[] {
  const entrees = l.serviceProspectionLigne ?? [];
  const precision = (v: string) => (v === '' || v === 'true' || v === 'false' ? '' : v);
  const liste: ServiceAffiche[] = inclus.map(i => {
    const e = entrees.find(s => cleService(s) === i.cle);
    return { nom: i.nom, type: i.type, valeur: precision(t(e?.valeur, '')) || i.defaut, inclus: true };
  });
  entrees.forEach(s => {
    const cle = cleService(s);
    const v = t(s.valeur, '');
    if (!cle || v === '' || v === 'false' || inclus.some(i => i.cle === cle)) return;
    liste.push({
      nom: t(s.serviceSpecifique?.libelle ?? s.serviceSpecifique?.code, ''),
      type: label(s.serviceSpecifique?.type ?? s.serviceSpecifique?.typeService),
      valeur: precision(v), inclus: false,
    });
  });
  return liste.filter(s => s.nom);
}

// --- Conditions tarifaires (2026-12-15_CONDITIONS_TARIFAIRES_LIGNE) ---
const LIB_REMBOURSEMENT: Record<string, string> = {
  NON_REMBOURSABLE: 'Non remboursable',
  REMBOURSABLE_AVEC_PENALITE: 'Remboursable avec pénalité',
};
const LIB_MODIFICATION: Record<string, string> = {
  MODIFIABLE: 'Modifiable',
  MODIFIABLE_AVEC_PENALITE: 'Modifiable avec pénalité',
  NON_MODIFIABLE: 'Non modifiable',
};

/** « Non remboursable · Modifiable avec pénalité · Bagage 2 PC · Billet perdu en cas de no show » ('' si rien) */
const conditionsTarifaires = (l: DevisLigne): string => {
  const v = num(l.franchiseBagageValeur);
  return [
    l.conditionRemboursement ? LIB_REMBOURSEMENT[l.conditionRemboursement] : '',
    l.conditionModification ? LIB_MODIFICATION[l.conditionModification] : '',
    l.franchiseBagageType && v > 0
      ? `Bagage ${v} ${l.franchiseBagageType === 'PIECE' ? `PC${num(l.franchiseBagagePoids) > 0 ? ` de ${num(l.franchiseBagagePoids)} kg` : ''}` : 'kg'}`
      : '',
    l.billetPerduNoShow ? 'Billet perdu en cas de no show' : '',
  ].filter(Boolean).join('  ·  ');
};

/**
 * Conditions tarifaires sous chaque itinéraire (plus par compagnie : le client s'y perdait).
 * Aller-retour aux mêmes conditions : une seule fois, sous le retour, marquée « aller-retour ».
 */
function conditionsDuVol(l: DevisLigne, lignes: DevisLigne[]): string {
  const txt = conditionsTarifaires(l);
  if (!txt) return '';
  const retour = lignes.find(x => x.ligneAllerId && x.ligneAllerId === l.id);
  if (retour && conditionsTarifaires(retour) === txt) return '';
  const aller = l.ligneAllerId ? lignes.find(x => x.id === l.ligneAllerId) : undefined;
  return aller && conditionsTarifaires(aller) === txt ? `Conditions (aller-retour) : ${txt}` : `Conditions : ${txt}`;
}

/** Bande des conditions sous la carte d'un vol (version détaillée) */
function bandeConditions(ctx: Ctx, texte: string) {
  const { doc } = ctx;
  font(doc, 7.5, 'bold', C.amber);
  const lignes = doc.splitTextToSize(texte, CW - 8) as string[];
  const h = lignes.length * 3.6 + 3;
  ensure(ctx, h + 3);
  ctx.y -= 2; // collée à la carte du vol
  fillC(doc, C.amberBg);
  doc.roundedRect(M, ctx.y, CW, h, 1.5, 1.5, 'F');
  let y = ctx.y + 4.2;
  lignes.forEach(x => { doc.text(x, M + 4, y); y += 3.6; });
  ctx.y += h + 4;
}

/** Noms des passagers sous la carte d'un vol (réservation) */
function bandePassagers(ctx: Ctx, noms: string[]) {
  const { doc } = ctx;
  font(doc, 7.8, 'bold', C.ink);
  const lignes = noms.flatMap((n) => doc.splitTextToSize(n, CW - 8) as string[]);
  const h = lignes.length * 3.6 + 3;
  ensure(ctx, h + 3);
  ctx.y -= 2; // collée à la carte du vol
  fillC(doc, C.soft);
  doc.roundedRect(M, ctx.y, CW, h, 1.5, 1.5, 'F');
  let y = ctx.y + 4.2;
  lignes.forEach(x => { doc.text(x, M + 4, y); y += 3.6; });
  ctx.y += h + 4;
}

// --- Sous-total d'une compagnie --------------------------------------

/** Récapitulatif par compagnie, avant le total général (seulement s'il y en a plusieurs) */
function recapCompagnies(ctx: Ctx, groupes: GroupeCompagnie[]) {
  if (groupes.length < 2) return;
  section(ctx, 'Récapitulatif par compagnie');
  table(
    ctx,
    ctx.direction
      ? [
          { label: 'Compagnie', w: 62 },
          { label: 'Vols', w: 16, align: 'center' },
          { label: 'Achat', w: 34, align: 'right' },
          { label: 'Commission', w: 34, align: 'right' },
          { label: 'Vente client', w: 36, align: 'right' },
        ]
      : [
          { label: 'Compagnie', w: 106 },
          { label: 'Vols', w: 20, align: 'center' },
          { label: 'Montant', w: 56, align: 'right' },
        ],
    groupes.map(g =>
      ctx.direction
        ? [g.nom, String(g.lignes.length), ar(g.achat), ar(g.com), ar(g.vente)]
        : [g.nom, String(g.lignes.length), ar(g.vente)],
    ),
    { boldCols: ctx.direction ? [0, 4] : [0, 2] },
  );
}

// --- Sections direction ----------------------------------------------
function syntheseDirection(ctx: Ctx, tot: { achat: number; vente: number; com: number; taux: string }) {
  const marge = tot.vente - tot.achat;
  section(ctx, 'Synthèse financière', 'Usage interne');
  kpis(ctx, [
    { label: 'Achat compagnie', value: ar(tot.achat), sub: 'Prix compagnie (billet + services)' },
    { label: 'Vente client', value: ar(tot.vente), sub: 'Montant facturé au client' },
    { label: 'Commission totale', value: ar(tot.com), sub: `Taux appliqué ${tot.taux}`, tone: 'green' },
    {
      label: 'Marge brute',
      value: ar(marge),
      sub: tot.vente > 0 ? `${fmt.number((marge / tot.vente) * 100, 2)} % du montant client` : 'Vente - achat',
    },
  ]);
}

/** Détail direction d'une compagnie : commission par vol, puis achat / vente par vol */
function detailDirection(ctx: Ctx, g: GroupeCompagnie, comDefaut: number) {
  const { doc } = ctx;
  // Retours : prix compris dans l'aller, rien à détailler
  const lignes = g.lignes.filter((l) => !estRetour(l));
  table(
    ctx,
    [
      { label: '#', w: 8, align: 'center' },
      { label: 'Vol / trajet', w: 42 },
      { label: 'Base (achat billet)', w: 34, align: 'right' },
      { label: 'Taux', w: 18, align: 'right' },
      { label: 'Commission devise', w: 28, align: 'right' },
      { label: 'Commission Ar', w: 30, align: 'right' },
      { label: 'Part', w: 22, align: 'right' },
    ],
    lignes.map((l, i) => {
      const base = num(l.montantBilletCompagnieDevise) || enDevise(l.montantBilletCompagnieAriary, l);
      return [
        String(i + 1),
        [t(l.numeroVol), trajet(l)],
        [dev(base, l.devise), ar(l.montantBilletCompagnieAriary)],
        pct(tauxCom(l, comDefaut)),
        dev(l.commissionEnDevise, l.devise),
        ar(l.commissionEnAriary),
        g.com > 0 ? pct((num(l.commissionEnAriary) / g.com) * 100) : '-',
      ];
    }),
    {
      boldCols: [5],
      foot: [
        '', 'Total commission',
        ar(lignes.reduce((s, l) => s + num(l.montantBilletCompagnieAriary), 0)),
        plageTaux(lignes, comDefaut), '', ar(g.com), g.com > 0 ? '100 %' : '-',
      ],
    },
  );

  lignes.forEach((l, i) => {
    ensure(ctx, 45);
    font(doc, 8.5, 'bold', C.ink);
    doc.text(
      fit(doc, `Vol ${i + 1}  -  ${t(l.numeroVol)}   |   ${trajet(l)}   |   ${pax(l)}`, CW * 0.62),
      M, ctx.y + 3,
    );
    font(doc, 7.5, 'normal', C.muted);
    doc.text(
      `${t(l.devise)}  |  1 ${t(l.devise)} = ${fmt.number(num(l.tauxEchange), 2)} Ar`,
      PW - M, ctx.y + 3, { align: 'right' },
    );
    ctx.y += 6;

    const poste = (
      nom: string, pu: unknown, achatDev: unknown, achatAriary: unknown, venteDev: unknown, venteAriary: unknown,
    ): Cell[] => [
      nom,
      dev(pu),
      dev(num(achatDev) || enDevise(achatAriary, l)),
      ar(achatAriary),
      dev(venteDev),
      ar(venteAriary),
      ar(num(venteAriary) - num(achatAriary)),
    ];
    const rows: Cell[][] = [
      poste('Billet', l.puBilletCompagnieDevise, l.montantBilletCompagnieDevise, l.montantBilletCompagnieAriary,
        l.montantBilletClientDevise, l.montantBilletClientAriary),
      poste('Services', l.puServiceCompagnieDevise, l.montantServiceCompagnieDevise, l.montantServiceCompagnieAriary,
        l.montantServiceClientDevise, l.montantServiceClientAriary),
    ];
    if (num(l.puPenaliteCompagnieDevise) || num(l.montantPenaliteClientAriary) || num(l.montantPenaliteCompagnieAriary)) {
      rows.push(poste('Pénalité', l.puPenaliteCompagnieDevise, l.montantPenaliteCompagnieDevise,
        l.montantPenaliteCompagnieAriary, l.montantPenaliteClientDevise, l.montantPenaliteClientAriary));
    }
    const achatDevTot =
      (num(l.montantBilletCompagnieDevise) || enDevise(l.montantBilletCompagnieAriary, l))
      + (num(l.montantServiceCompagnieDevise) || enDevise(l.montantServiceCompagnieAriary, l))
      + (num(l.montantPenaliteCompagnieDevise) || enDevise(l.montantPenaliteCompagnieAriary, l));
    const venteDevTot =
      num(l.montantBilletClientDevise) + num(l.montantServiceClientDevise) + num(l.montantPenaliteClientDevise);
    table(
      ctx,
      [
        { label: 'Poste', w: 28 },
        { label: 'PU Cie (devise)', w: 24, align: 'right' },
        { label: 'Achat (devise)', w: 25, align: 'right' },
        { label: 'Achat Cie (Ar)', w: 28, align: 'right' },
        { label: 'Vente (devise)', w: 25, align: 'right' },
        { label: 'Vente client (Ar)', w: 28, align: 'right' },
        { label: 'Écart (Ar)', w: 24, align: 'right' },
      ],
      rows,
      {
        size: 7.5,
        headBg: C.text,
        foot: ['Total', '', dev(achatDevTot), ar(achatAr(l)), dev(venteDevTot), ar(venteAr(l)), ar(venteAr(l) - achatAr(l))],
      },
    );
    ctx.y -= 2;
    const liste: Chip[] = [
      {
        text: `Commission ${pct(tauxCom(l, comDefaut))} : ${dev(l.commissionEnDevise, l.devise)} = ${ar(l.commissionEnAriary)}`,
        tone: 'green',
      },
    ];
    if (num(l.tauxTaxe) || num(l.montantTaxeAriary)) {
      liste.push({
        text: `Taxe ${pct(l.tauxTaxe)} : ${dev(l.montantTaxeDevise, l.devise)} = ${ar(l.montantTaxeAriary)}`,
        tone: 'neutral',
      });
    }
    chips(ctx, liste);
  });
}

// --- Version simple : une ligne lisible par vol ----------------------



// --- Version simple : format de l'agence (18/12) ----------------------
// Par compagnie et par trajet : un titre « Air France TANA - PARIS - TANA Du 25 Décembre au 30 Novembre 2027 »,
// les vols en lignes type GDS (« AF 935  25DEC  TNRCDG  0130 1110 »), puis chaque ligne du devis comme une option :
// « Modifiable avec pénalité (01*23 Kg) = 6 293 220 MGA TTC (réservation siège à l'aéroport) », regroupées par
// classe et trajet (« Éco aller simple », « Éco aller retour »). Prix par personne, et le total s'il y a plusieurs passagers.
const BLEU: RGB = [47, 84, 150];
const BANDE: RGB = [228, 231, 250];
const MOIS_GDS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
const MOIS_FR = ['Janvier', 'Février', 'Mars', 'Avril', 'Mai', 'Juin', 'Juillet', 'Août', 'Septembre', 'Octobre', 'Novembre', 'Décembre'];
const mga = (v: number) => `${fmt.number(Math.round(v), 0)} MGA`;
const villeDe = (l: DevisLigne, cote: 'dep' | 'arr') => {
  const x = l as DevisLigne & { departVoyage?: { ville?: string } | null };
  const v = cote === 'dep' ? x.departVoyage?.ville : x.destinationVoyage?.ville;
  if (v) return t(v, '').toUpperCase();
  const a = airport(l, cote);
  if (a.code === 'TNR') return 'TANA';
  return t(a.name.replace(/\s*\([A-Z]{3}\)\s*/g, ' ').trim() || a.code, '').toUpperCase();
};
/** « AF 935  25DEC  TNRCDG  0130 1110 » */
const ligneGds = (l: DevisLigne) => {
  const d = validDate(l.dateHeureDepart);
  const a = validDate(l.dateHeureArrive);
  const hh = (x: Date | null) => (x ? `${String(x.getHours()).padStart(2, '0')}${String(x.getMinutes()).padStart(2, '0')}` : '----');
  const jour = d ? `${String(d.getDate()).padStart(2, '0')}${MOIS_GDS[d.getMonth()]}` : '-----';
  return `${t(l.numeroVol, '').padEnd(9)} ${jour}   ${airport(l, 'dep').code}${airport(l, 'arr').code}   ${hh(d)} ${hh(a)}`;
};
const dateTitre = (iso?: string | null, annee = true) => {
  const d = validDate(iso);
  return d ? `${d.getDate()} ${MOIS_FR[d.getMonth()]}${annee ? ` ${d.getFullYear()}` : ''}` : '';
};
/** Conditions courtes d'une option : « Modifiable avec pénalité (01*23 Kg) » */
const conditionsOption = (l: DevisLigne): string => {
  const v = num(l.franchiseBagageValeur);
  const bagage = l.franchiseBagageType && v > 0
    ? (l.franchiseBagageType === 'PIECE'
      ? `(${String(v).padStart(2, '0')}${num(l.franchiseBagagePoids) > 0 ? `*${num(l.franchiseBagagePoids)} Kg` : ' PC'})`
      : `(${v} Kg)`)
    : '';
  const cond = l.conditionModification ? LIB_MODIFICATION[l.conditionModification]
    : l.conditionRemboursement ? LIB_REMBOURSEMENT[l.conditionRemboursement] : 'Tarif';
  const extra = [l.conditionModification && l.conditionRemboursement ? LIB_REMBOURSEMENT[l.conditionRemboursement] : '',
    l.billetPerduNoShow ? 'billet perdu en cas de no show' : ''].filter(Boolean).join(', ');
  return `${cond} ${bagage}`.trim() + (extra ? ` - ${extra}` : '');
};

/** Classe telle que l'agence l'écrit : « Éco », « Business »… */
const classeCourte = (c?: string | null) => {
  const k = t(c, '').toUpperCase().replace(/[^A-Z]/g, '');
  if (!k) return 'Classe';
  if (k.startsWith('PREMIUM')) return 'Premium éco';
  if (k.startsWith('ECO')) return 'Éco';
  if (k.startsWith('BUS') || k.startsWith('AFFAIRE')) return 'Business';
  if (k.startsWith('PREM') || k === 'FIRST') return 'Première';
  return libelleClasse(c) || t(c, '');
};

interface TrajetAgence { cle: string; allers: DevisLigne[]; retours: Map<string, DevisLigne> }

function devisAgence(ctx: Ctx, groupes: GroupeCompagnie[], comDefaut: number) {
  const { doc } = ctx;
  groupes.forEach(g => {
    const retours = new Map(g.lignes.filter(l => estRetour(l)).map(l => [t(l.ligneAllerId, ''), l]));
    // Trajets : allers (ou vols simples) qui ont le même vol aller
    const trajets: TrajetAgence[] = [];
    g.lignes.filter(l => !estRetour(l)).forEach(l => {
      const cle = `${t(l.numeroVol, '')}|${t(l.dateHeureDepart, '')}|${airport(l, 'dep').code}|${airport(l, 'arr').code}`;
      let tr = trajets.find(x => x.cle === cle);
      if (!tr) { tr = { cle, allers: [], retours: new Map() }; trajets.push(tr); }
      tr.allers.push(l);
      const r = retours.get(l.id);
      if (r) tr.retours.set(l.id, r);
    });
    // Retour sans son aller dans le devis : affiché seul
    g.lignes.filter(l => estRetour(l) && !g.lignes.some(a => a.id === l.ligneAllerId))
      .forEach(l => trajets.push({ cle: l.id, allers: [l], retours: new Map() }));

    trajets.forEach(tr => {
      const premier = tr.allers[0];
      const vols = [premier, ...[...tr.retours.values()].filter((r, i, arr) => arr.findIndex(x => ligneGds(x) === ligneGds(r)) === i)];
      const dernierRetour = vols.length > 1 ? vols[vols.length - 1] : null;
      ensure(ctx, 34 + vols.length * 5);

      // Titre : compagnie, villes, dates
      const villes = [villeDe(premier, 'dep'), villeDe(premier, 'arr'), ...(dernierRetour ? [villeDe(dernierRetour, 'arr')] : [])].filter(Boolean).join(' - ');
      const d1 = validDate(premier.dateHeureDepart);
      const d2 = dernierRetour ? validDate(dernierRetour.dateHeureDepart) : null;
      const dates = d2
        ? `Du ${dateTitre(premier.dateHeureDepart, !!d1 && d1.getFullYear() !== d2.getFullYear())} au ${dateTitre(dernierRetour!.dateHeureDepart)}`
        : `Le ${dateTitre(premier.dateHeureDepart)}`;
      font(doc, 11, 'bold', C.ink);
      doc.text(fit(doc, `${g.nom}  ${villes}  ${dates}`, CW), PW / 2, ctx.y + 4, { align: 'center' });
      ctx.y += 8;

      // Vols, façon GDS
      const hBande = vols.length * 4.6 + 2.4;
      fillC(doc, BANDE);
      doc.rect(M + 6, ctx.y, CW - 12, hBande, 'F');
      doc.setFont('courier', 'normal');
      doc.setFontSize(9);
      textC(doc, C.ink);
      vols.forEach((v, i) => doc.text(`${i + 1}  ${t(ligneGds(v), '')}`, M + 9, ctx.y + 4.2 + i * 4.6));
      ctx.y += hBande + 4;

      // Options, regroupées par classe + trajet (+ type de passager s'il n'est pas adulte)
      const titreOption = (l: DevisLigne) => {
        const ar = tr.retours.has(l.id);
        const pax = l.typePassager && l.typePassager !== 'ADULTE' ? ` - ${label(l.typePassager)}` : '';
        return `${classeCourte(l.classe)} ${estRetour(l) ? 'retour' : ar ? 'aller retour' : 'aller simple'}${pax}`;
      };
      const sections: { titre: string; lignes: DevisLigne[] }[] = [];
      tr.allers.forEach(l => {
        const ti = titreOption(l);
        const sct = sections.find(x => x.titre === ti);
        if (sct) sct.lignes.push(l); else sections.push({ titre: ti, lignes: [l] });
      });
      sections.forEach(sct => {
        ensure(ctx, 12);
        font(doc, 10, 'bold', BLEU);
        doc.text(sct.titre, M + 2, ctx.y + 4);
        ctx.y += 6.5;
        sct.lignes.forEach(l => {
          const retour = tr.retours.get(l.id);
          const total = venteAr(l) + (retour ? venteAr(retour) : 0);
          const n = num(l.nombre) || 1;
          const prix = `${mga(total / n)} TTC${n > 1 ? ` / pers. - ${mga(total)} pour ${n}` : ''}`;
          const services = [...new Set([
            ...servicesAffiches(l, []).filter(x => !x.inclus).map(x => (x.valeur ? `${x.nom} ${x.valeur}` : x.nom)),
            ...(retour ? servicesAffiches(retour, []).filter(x => !x.inclus).map(x => `retour : ${x.valeur ? `${x.nom} ${x.valeur}` : x.nom}`) : []),
          ])].join(', ');
          const debut = `${conditionsOption(l)} = ${prix}`;
          ensure(ctx, 6);
          font(doc, 9.5, 'bold', C.ink);
          const lignesDebut = doc.splitTextToSize(debut, CW - 4) as string[];
          lignesDebut.forEach((x, i) => doc.text(x, M + 2, ctx.y + 4 + i * 4.4));
          let y = ctx.y + 4 + (lignesDebut.length - 1) * 4.4;
          if (services) {
            const largeur = doc.getTextWidth(lignesDebut[lignesDebut.length - 1]);
            font(doc, 9.5, 'bold', BLEU);
            const reste = CW - 6 - largeur;
            const txt = `(${services})`;
            if (doc.getTextWidth(txt) <= reste) doc.text(txt, M + 4 + largeur, y);
            else { y += 4.4; (doc.splitTextToSize(txt, CW - 4) as string[]).forEach((x, i) => doc.text(x, M + 2, y + i * 4.4)); }
          }
          ctx.y = y + 2;
          // Réservation : passagers ; version interne : achat et commission
          const passagers = lignesPassagers(l);
          if (passagers.length) {
            font(doc, 8, 'normal', C.muted);
            doc.text(fit(doc, passagers.join('  |  '), CW - 6), M + 4, ctx.y + 3);
            ctx.y += 4;
          }
          if (ctx.direction) {
            font(doc, 7.5, 'normal', C.green);
            doc.text(`Achat ${ar(achatAr(l))}  |  Commission ${ar(l.commissionEnAriary)} (${pct(tauxCom(l, comDefaut))})`, M + 4, ctx.y + 3);
            ctx.y += 4;
          }
          ctx.y += 1.5;
        });
        ctx.y += 3;
      });
      ctx.y += 4;
    });
  });
}


// --- Version « Moderne » (18/12) : style facture -------------------------
// Titre vertical « Devis N° » à gauche, agence en rouge, filets rouges, bloc d'infos en 3 colonnes,
// tableau Qté / Désignation / Prix unitaire / Montant à en-tête rouge, total à droite, cachet, conditions en bas.
const ROUGE: RGB = [204, 43, 43];
const GRILLE: RGB = [200, 200, 200];

interface ParamsModerne {
  devis: DevisListItem;
  lignes: DevisLigne[];
  groupes: GroupeCompagnie[];
  titre: string;
  refsEnTete: string;
  totalClient: number;
  totaux: { achat: number; vente: number; com: number };
  comDefaut: number;
  stamp?: string;
}

function devisModerne(ctx: Ctx, p: ParamsModerne) {
  const { doc } = ctx;
  const X = 34; // marge gauche (la bande du titre vertical est à gauche)
  const W = PW - M - X;
  const titreVertical = () => {
    font(doc, 26, 'normal', C.ink);
    const mot = p.titre.charAt(0) + p.titre.slice(1).toLowerCase();
    doc.text(mot, 22, 92, { angle: 90 });
    const wMot = doc.getTextWidth(`${mot} `);
    textC(doc, ROUGE);
    doc.text(t(p.devis.reference, ''), 22, 92 - wMot, { angle: 90 });
  };
  const enTeteSuite = () => {
    font(doc, 9, 'bold', ROUGE);
    doc.text(AGENCE.nom, X, 14);
    font(doc, 8, 'normal', C.muted);
    doc.text(`${p.titre.charAt(0) + p.titre.slice(1).toLowerCase()} ${t(p.devis.reference, '')} (suite)`, PW - M, 14, { align: 'right' });
    drawC(doc, ROUGE);
    doc.setLineWidth(0.3);
    doc.line(X, 17, PW - M, 17);
    ctx.y = 24;
  };
  const place = (h: number) => {
    if (ctx.y + h <= BOTTOM) return false;
    doc.addPage();
    enTeteSuite();
    return true;
  };

  // En-tête : agence, logo
  titreVertical();
  font(doc, 17, 'normal', ROUGE);
  doc.text(AGENCE.nom, X, 22);
  font(doc, 8.5, 'normal', C.ink);
  const coord = [t(ctx.design.staticTexts?.headerSubtitle, AGENCE.slogan), AGENCE.adresse, AGENCE.contact].filter(Boolean);
  coord.forEach((l, i) => doc.text(fit(doc, l, W - 40), X, 29 + i * 4.6));
  const cx = PW - M - 14;
  if (ctx.logo) {
    try { doc.addImage(ctx.logo, 'PNG', cx - 13, 12, 26, 26); } catch { /* logo illisible */ }
  } else {
    fillC(doc, [160, 160, 160]);
    doc.circle(cx, 25, 13, 'F');
    font(doc, 12, 'bold', C.white);
    doc.text(AGENCE.nom.split(/\s+/).map(m => m.charAt(0)).join('').slice(0, 3), cx, 29, { align: 'center' });
  }
  let y = 52;
  drawC(doc, ROUGE);
  doc.setLineWidth(0.35);
  doc.line(X, y, PW - M, y);

  // Bloc d'infos : dossier | voyage | dates
  y += 8;
  const col = W / 3;
  const premiere = p.lignes.find(l => !estRetour(l)) ?? p.lignes[0];
  const derniere = [...p.lignes].sort((a, b) => t(a.dateHeureDepart, '').localeCompare(t(b.dateHeureDepart, ''))).pop();
  const compagnies = p.groupes.map(g => g.nom).join(', ');
  const blocs: { titre: string; lignes: string[] }[] = [
    { titre: 'Dossier', lignes: p.refsEnTete ? p.refsEnTete.split('  |  ') : ['-'] },
    {
      titre: 'Voyage',
      lignes: [
        compagnies,
        premiere ? `${villeDe(premiere, 'dep')} - ${villeDe(premiere, 'arr')}${p.lignes.some(estRetour) ? ` - ${villeDe(premiere, 'dep')}` : ''}` : '',
        ...(premiere && derniere && derniere !== premiere
          ? [`Du ${dateTitre(premiere.dateHeureDepart)}`, `au ${dateTitre(derniere.dateHeureDepart)}`]
          : premiere ? [`Le ${dateTitre(premiere.dateHeureDepart)}`] : []),
      ].filter(Boolean),
    },
  ];
  blocs.forEach((b, i) => {
    font(doc, 9, 'bold', ROUGE);
    doc.text(b.titre, X + i * col, y);
    font(doc, 8.5, 'normal', C.ink);
    b.lignes.forEach((l, j) => doc.text(fit(doc, l, col - 4), X + i * col, y + 6 + j * 4.6));
  });
  const infos: [string, string][] = [
    ['Date du devis', shortDate(p.devis.createdAt)],
    [p.devis.libelleReference ?? 'Devis n°', t(p.devis.reference)],
  ];
  infos.forEach(([k, v], j) => {
    font(doc, 9, 'bold', ROUGE);
    doc.text(k, PW - M - 28, y + j * 6, { align: 'right' });
    font(doc, 9, 'normal', C.ink);
    doc.text(v, PW - M, y + j * 6, { align: 'right' });
  });
  ctx.y = y + 6 + Math.max(...blocs.map(b => b.lignes.length)) * 4.6 + 6;

  if (ctx.direction) {
    fillC(doc, C.red);
    doc.rect(X, ctx.y, W, 6.5, 'F');
    font(doc, 7.5, 'bold', C.white);
    doc.text('DOCUMENT INTERNE DIRECTION  |  CONFIDENTIEL - NE PAS TRANSMETTRE AU CLIENT', X + W / 2, ctx.y + 4.4, { align: 'center' });
    ctx.y += 10;
  }

  // Tableau
  const cols = [
    { label: 'Qté', w: 13, align: 'center' as Align },
    { label: 'Désignation', w: W - 13 - 32 - 34, align: 'left' as Align },
    { label: 'Prix unit. TTC', w: 32, align: 'right' as Align },
    { label: 'Montant TTC', w: 34, align: 'right' as Align },
  ];
  const enTeteTableau = () => {
    fillC(doc, ROUGE);
    doc.rect(X, ctx.y, W, 8, 'F');
    font(doc, 8.5, 'bold', C.white);
    let cx2 = X;
    cols.forEach(c => {
      doc.text(c.label, c.align === 'right' ? cx2 + c.w - 3 : cx2 + c.w / 2, ctx.y + 5.3, { align: c.align === 'right' ? 'right' : 'center' });
      cx2 += c.w;
    });
    ctx.y += 8;
  };
  const retourDe = (l: DevisLigne) => p.lignes.find(r => estRetour(r) && r.ligneAllerId === l.id);
  const vol = (l: DevisLigne, prefixe = '') =>
    `${prefixe}${t(l.numeroVol, '')}  ${trajet(l)}  le ${shortDate(l.dateHeureDepart)} à ${hour(l.dateHeureDepart)}`;
  const rows = p.groupes.flatMap(g => g.lignes
    .filter(l => !estRetour(l) || !p.lignes.some(a => a.id === l.ligneAllerId))
    .map(l => {
      const r = retourDe(l);
      const n = num(l.nombre) || 1;
      const total = venteAr(l) + (r ? venteAr(r) : 0);
      const services = [...new Set([
        ...servicesAffiches(l, ctx.inclus).map(x => (x.valeur ? `${x.nom} ${x.valeur}` : x.nom)),
        ...(r ? servicesAffiches(r, []).filter(x => !x.inclus).map(x => `retour : ${x.valeur ? `${x.nom} ${x.valeur}` : x.nom}`) : []),
      ])];
      const desig: { txt: string; gras?: boolean; gris?: boolean }[] = [
        { txt: `${g.nom} - ${classeCourte(l.classe)} ${estRetour(l) ? 'retour' : r ? 'aller-retour' : 'aller simple'} - ${label(l.typePassager)}`, gras: true },
        { txt: vol(l, r ? 'Aller : ' : '') },
        ...(r ? [{ txt: vol(r, 'Retour : ') }] : []),
        { txt: conditionsOption(l), gris: true },
        ...(services.length ? [{ txt: `Services : ${services.join(', ')}`, gris: true }] : []),
        ...lignesPassagers(l).map(x => ({ txt: x, gris: true })),
      ];
      return { n, unit: total / n, total, desig, l };
    }));

  enTeteTableau();
  rows.forEach(row => {
    font(doc, 8.5, 'normal', C.ink);
    const lignesTxt = row.desig.flatMap(d => (doc.splitTextToSize(sanitize(d.txt), cols[1].w - 5) as string[]).map(x => ({ ...d, txt: x })));
    const h = Math.max(9, lignesTxt.length * 4.3 + 4.5);
    if (place(h)) enTeteTableau();
    drawC(doc, GRILLE);
    doc.setLineWidth(0.2);
    let cx2 = X;
    cols.forEach(c => { doc.rect(cx2, ctx.y, c.w, h, 'S'); cx2 += c.w; });
    const yt = ctx.y + 5.5;
    font(doc, 8.5, 'normal', C.ink);
    doc.text(String(row.n), X + cols[0].w / 2, yt, { align: 'center' });
    lignesTxt.forEach((d, i) => {
      font(doc, d.gras ? 8.5 : 8, d.gras ? 'bold' : 'normal', d.gris ? C.muted : C.ink);
      doc.text(d.txt, X + cols[0].w + 2.5, yt + i * 4.3);
    });
    font(doc, 8.5, 'normal', C.ink);
    const xPu = X + cols[0].w + cols[1].w;
    doc.text(ar(row.unit), xPu + cols[2].w - 3, yt, { align: 'right' });
    font(doc, 8.5, 'bold', C.ink);
    doc.text(ar(row.total), xPu + cols[2].w + cols[3].w - 3, yt, { align: 'right' });
    if (ctx.direction) {
      font(doc, 7, 'normal', C.green);
      doc.text(`Achat ${ar(achatAr(row.l))}`, xPu + cols[2].w - 3, yt + 4.5, { align: 'right' });
      doc.text(`Com. ${ar(row.l.commissionEnAriary)}`, xPu + cols[2].w + cols[3].w - 3, yt + 4.5, { align: 'right' });
    }
    ctx.y += h;
  });

  // Totaux à droite
  place(30);
  ctx.y += 8;
  const xLib = PW - M - 70;
  const lignesTot: [string, string][] = p.groupes.length > 1 ? p.groupes.map(g => [`Total ${g.nom}`, ar(g.vente)]) : [];
  if (ctx.direction) lignesTot.push(['Achat compagnies', ar(p.totaux.achat)], ['Commission', ar(p.totaux.com)]);
  lignesTot.forEach(([k, v]) => {
    font(doc, 9, 'normal', C.ink);
    doc.text(k, xLib, ctx.y);
    doc.text(v, PW - M, ctx.y, { align: 'right' });
    ctx.y += 6.5;
  });
  font(doc, 12.5, 'bold', C.ink);
  doc.text('Total TTC', xLib, ctx.y + 1);
  doc.text(ar(p.totalClient), PW - M, ctx.y + 1, { align: 'right' });
  ctx.y += 8;

  // Cachet / signature
  if (p.stamp) {
    place(32);
    try { doc.addImage(p.stamp, 'PNG', PW - M - 48, ctx.y, 46, 30); } catch { /* cachet illisible */ }
    ctx.y += 32;
  } else ctx.y += 6;

  // Conditions et exigences en bas
  const exigences = collectExigences(p.devis, p.lignes);
  const conditions: string[] = [];
  p.lignes.forEach(l => {
    const ref = `${t(l.numeroVol)} ${trajet(l)}`;
    if (l.conditionModif) conditions.push(`${ref} - Modification : ${t(l.conditionModif)}`);
    if (l.conditionAnnul) conditions.push(`${ref} - Annulation : ${t(l.conditionAnnul)}`);
  });
  const blocsBas: { titre: string; lignes: string[] }[] = [
    ...(conditions.length ? [{ titre: 'Conditions', lignes: conditions }] : []),
    ...(exigences.length ? [{ titre: 'Exigences de voyage', lignes: exigences.map(e => `${label(e.type)} : ${t(e.description, '')}`) }] : []),
  ];
  blocsBas.forEach(b => {
    font(doc, 8.5, 'normal', C.ink);
    const txt = b.lignes.flatMap(l => doc.splitTextToSize(l, W) as string[]);
    place(14 + txt.length * 4.4);
    drawC(doc, ROUGE);
    doc.setLineWidth(0.3);
    doc.line(X, ctx.y, PW - M, ctx.y);
    font(doc, 9, 'bold', ROUGE);
    doc.text(b.titre, X, ctx.y + 7);
    font(doc, 8.5, 'normal', C.ink);
    txt.forEach((l, i) => doc.text(l, X, ctx.y + 13 + i * 4.4));
    ctx.y += 16 + txt.length * 4.4;
  });
}

// ---------------------------------------------------------------------
// EXPORT PRINCIPAL
// ---------------------------------------------------------------------
export type VarianteDevisPdf = 'simple' | 'detaillee' | 'moderne';

export function generateDevisPdf(
  devis: DevisListItem,
  design: PdfDesign,
  audience: PdfAudience = 'client',
  logo?: string,
  stamp?: string,
  filename?: string,
  options?: { returnDoc?: boolean; variante?: VarianteDevisPdf },
) {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const direction = audience === 'direction';
  const simple = options?.variante === 'simple';
  const moderne = options?.variante === 'moderne';
  const ent = devis.prospectionEntete ?? devis.data?.entete;
  const lignes: DevisLigne[] = devis.prospectionLigne?.length
    ? devis.prospectionLigne
    : devis.data?.lignes ?? [];
  const ctx: Ctx = { doc, y: 0, design, logo, ref: t(devis.reference), direction, inclus: servicesInclusDuDevis(lignes) };

  // --- Calculs ---------------------------------------------------------
  const comDefaut = num(ent?.commissionAppliquer);
  const groupes = grouperParCompagnie(lignes, ent?.fournisseur);
  const totalVente = groupes.reduce((s, g) => s + g.vente, 0);
  const totalClient = num(devis.totalGeneral) || totalVente;
  const totalAchat = groupes.reduce((s, g) => s + g.achat, 0);
  const totalCom = groupes.reduce((s, g) => s + g.com, 0);

  // Plus de mention de validité du devis (10/12), ni de note sur le taux de change ni de mention « sous réserve » (18/12)
  const titre = direction ? 'DEVIS INTERNE' : (devis.titrePdf ?? 'DEVIS');

  // --- Page 1 : en-tete + cartes ---------------------------------------
  drawWatermark(doc, design);
  // Plus de cartes Références / Voyage / Validité (10/12) : n° de dossier et références dans l'en-tête
  const refsEnTete = [
    ent?.prestation?.numeroDos ? `Dossier ${t(ent.prestation.numeroDos)}` : '',
    ...(devis.referencesSupplementaires ?? []).map(r => `${t(r.k)} ${t(r.v)}`),
  ].filter(Boolean).join('  |  ');
  if (moderne) {
    // Style facture : son propre en-tête (titre vertical, agence en rouge)
    devisModerne(ctx, {
      devis, lignes, groupes, titre, refsEnTete, totalClient, comDefaut, stamp,
      totaux: { achat: totalAchat, vente: totalVente, com: totalCom },
    });
  } else {
    drawMainHeader(ctx, titre, shortDate(devis.createdAt), refsEnTete);
    ctx.y += 6;
  }

  if (moderne) {
    // déjà dessiné
  } else if (simple) {
    // --- Version simple : trajet, services, prix, par compagnie --------
    if (direction) syntheseDirection(ctx, { achat: totalAchat, vente: totalVente, com: totalCom, taux: plageTaux(lignes, comDefaut) });
    // Format de l'agence (18/12) : titre, vols façon GDS, options « conditions = prix MGA TTC »
    devisAgence(ctx, groupes, comDefaut);
    // Devis client : plus de « MONTANT TOTAL À PAYER » (12/12), le total par compagnie suffit ; la version interne le garde
    if (direction) totalBand(
      ctx,
      'TOTAL FACTURÉ AU CLIENT',
      groupes.length > 1 ? `${groupes.length} compagnies, billets et services inclus` : 'Billets et services inclus, en Ariary',
      ar(totalClient),
    );
  } else {
    // --- Version détaillée : par compagnie, itinéraire + détail du prix --
    groupes.forEach(g => {
      ensure(ctx, 55); // titre de la compagnie jamais seul en bas de page, sans sa première carte de vol
      section(ctx, g.nom, `${g.lignes.length} vol${g.lignes.length > 1 ? 's' : ''}`);
      g.lignes.forEach((l, i) => {
        flightCard(ctx, l, i, g.lignes.length);
        const passagers = lignesPassagers(l);
        if (passagers.length) bandePassagers(ctx, passagers);
        const conditions = conditionsDuVol(l, g.lignes);
        if (conditions) bandeConditions(ctx, conditions);
      });
      ctx.y += 2;
      table(
        ctx,
        [
          { label: '#', w: 8, align: 'center' },
          { label: 'Vol / trajet', w: 52 },
          { label: 'Passagers', w: 28 },
          { label: 'Billet', w: 30, align: 'right' },
          { label: 'Services', w: 30, align: 'right' },
          { label: 'Total', w: 34, align: 'right' },
        ],
        g.lignes.map((l, i) => [
          String(i + 1),
          [t(l.numeroVol), `${trajet(l)}  |  ${shortDate(l.dateHeureDepart)}`],
          pax(l),
          estRetour(l) ? INCLUS : ar(l.montantBilletClientAriary),
          estRetour(l) ? INCLUS : ar(num(l.montantServiceClientAriary) + num(l.montantPenaliteClientAriary)),
          estRetour(l) ? INCLUS : ar(venteAr(l)),
        ]),
        {
          boldCols: [1, 5],
          foot: [
            '', `Sous-total ${g.nom}`, '',
            ar(g.lignes.reduce((s, l) => s + num(l.montantBilletClientAriary), 0)),
            ar(g.lignes.reduce((s, l) => s + num(l.montantServiceClientAriary) + num(l.montantPenaliteClientAriary), 0)),
            ar(g.vente),
          ],
        },
      );

      // Services de la compagnie
      // Services de chaque vol : inclus (toujours) puis choisis ; les services non choisis ne sont plus listés (« Non »)
      const services: Cell[][] = g.lignes.flatMap((l, i) =>
        servicesAffiches(l, ctx.inclus).map(s => [
          `Vol ${i + 1} - ${t(l.numeroVol)}`,
          s.inclus ? `${s.nom} (inclus)` : s.nom,
          s.type,
          s.valeur || 'Oui',
        ]),
      );
      if (services.length) {
        table(
          ctx,
          [
            { label: 'Vol', w: 36 },
            { label: 'Service', w: 70 },
            { label: 'Type', w: 38 },
            { label: 'Valeur', w: 38 },
          ],
          services,
          { headBg: C.text },
        );
      }
      if (direction) detailDirection(ctx, g, comDefaut);
    });

    recapCompagnies(ctx, groupes);
    if (direction) totalBand(
      ctx,
      'TOTAL FACTURÉ AU CLIENT',
      groupes.length > 1 ? `${groupes.length} compagnies, billets et frais de service inclus` : 'Billets et frais de service inclus, en Ariary',
      ar(totalClient),
    );
    ctx.y += 2;
    if (direction) syntheseDirection(ctx, { achat: totalAchat, vente: totalVente, com: totalCom, taux: plageTaux(lignes, comDefaut) });

    // --- Exigences de voyage -------------------------------------------
    const exigences = collectExigences(devis, lignes);
    if (exigences.length) {
      section(ctx, 'Exigences de voyage', 'À préparer avant le départ');
      drawExigences(ctx, exigences);
    }

    // --- Conditions ----------------------------------------------------
    const conditions: string[] = [];
    lignes.forEach(l => {
      const ref = `${t(l.numeroVol)} ${trajet(l)}`;
      if (l.conditionModif) conditions.push(`${ref} - Modification : ${t(l.conditionModif)}`);
      if (l.conditionAnnul) conditions.push(`${ref} - Annulation : ${t(l.conditionAnnul)}`);
    });
    if (conditions.length) {
      section(ctx, 'Conditions');
      conditions.forEach(c => note(ctx, `-  ${c}`));
      ctx.y += 3;
    }

    signatures(ctx, stamp);
  }

  footers(
    ctx,
    direction
      ? `Document confidentiel - usage interne direction - généré le ${fmt.date(new Date().toISOString())}`
      : `${devis.libelleReference ? 'Réf.' : 'Devis N°'} ${ctx.ref}`,
  );

  if (options?.returnDoc) return doc;
  doc.save(filename ?? `${devis.reference}${direction ? '_direction' : ''}${simple ? '_simple' : moderne ? '_moderne' : ''}.pdf`);
}
