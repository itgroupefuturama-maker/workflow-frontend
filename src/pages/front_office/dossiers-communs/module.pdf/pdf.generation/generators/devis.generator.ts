import jsPDF from 'jspdf';
import type { DevisListItem, DevisLigne, DevisExigence } from '../types/devis.types';
import type { PdfDesign, PdfAudience } from '../types/pdf-design.types';
import { drawWatermark, fmt } from '../lib/pdf-base';
import { adresseUneLigne, agence, contactUneLigne } from '../../../../../../app/parametresAgence';

// ---------------------------------------------------------------------
// DEVIS PDF - mise en page unique, deux audiences :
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
function drawMainHeader(ctx: Ctx, title: string, dateEmission: string) {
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

// --- Cartes d'informations -------------------------------------------
interface KV { k: string; v: string; strong?: boolean; color?: RGB }
interface CardGroup { title: string; rows: KV[]; tone?: 'default' | 'green' }

function cards(ctx: Ctx, groups: CardGroup[]) {
  const { doc } = ctx;
  const gap = 4;
  const w = (CW - gap * (groups.length - 1)) / groups.length;
  const rowH = 5.4;
  const h = 10 + Math.max(...groups.map(g => g.rows.length)) * rowH;
  ensure(ctx, h + 4);
  const y = ctx.y;
  groups.forEach((g, i) => {
    const x = M + i * (w + gap);
    const green = g.tone === 'green';
    fillC(doc, green ? C.greenBg : C.soft);
    drawC(doc, green ? [167, 243, 208] : C.line);
    doc.setLineWidth(0.25);
    doc.roundedRect(x, y, w, h, 2, 2, 'FD');
    font(doc, 7, 'bold', green ? C.green : C.muted);
    doc.text(g.title.toUpperCase(), x + 4, y + 6);
    g.rows.forEach((r, j) => {
      const ry = y + 11.8 + j * rowH;
      font(doc, 7.5, 'normal', C.muted);
      doc.text(r.k, x + 4, ry);
      const lw = doc.getTextWidth(r.k);
      font(doc, 8, r.strong ? 'bold' : 'normal', r.color ?? C.ink);
      doc.text(fit(doc, r.v, w - 10 - lw), x + w - 4, ry, { align: 'right' });
    });
  });
  ctx.y += h + 7;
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
  const det = [`Classe ${label(l.classe)}`, l.avion ? `Appareil ${t(l.avion)}` : '']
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
  doc.text(l.dureeEscale ? `Escale ${t(l.dureeEscale)}` : 'Vol direct', mx, by + 4.5, { align: 'center' });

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

// --- Sections direction ----------------------------------------------
function sectionsDirection(
  ctx: Ctx,
  lignes: DevisLigne[],
  tot: { achat: number; vente: number; com: number; comAppl: number; comProp: number },
) {
  const { doc } = ctx;
  const marge = tot.vente - tot.achat;

  section(ctx, 'Synthèse financière', 'Usage interne');
  kpis(ctx, [
    { label: 'Achat compagnie', value: ar(tot.achat), sub: 'Prix compagnie (billet + services)' },
    { label: 'Vente client', value: ar(tot.vente), sub: 'Montant facturé au client' },
    { label: 'Commission totale', value: ar(tot.com), sub: `Taux appliqué ${pct(tot.comAppl)}`, tone: 'green' },
    {
      label: 'Marge brute',
      value: ar(marge),
      sub: tot.vente > 0 ? `${fmt.number((marge / tot.vente) * 100, 2)} % du montant client` : 'Vente - achat',
    },
  ]);
  if (tot.comProp && tot.comAppl && tot.comProp !== tot.comAppl) {
    note(
      ctx,
      `Attention : la commission appliquée (${pct(tot.comAppl)}) est différente de la commission proposée (${pct(tot.comProp)}).`,
      'amber',
    );
  }

  section(ctx, 'Commission par vol', `Taux appliqué ${pct(tot.comAppl)}`);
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
        pct(tot.comAppl),
        dev(l.commissionEnDevise, l.devise),
        ar(l.commissionEnAriary),
        tot.com > 0 ? pct((num(l.commissionEnAriary) / tot.com) * 100) : '-',
      ];
    }),
    {
      boldCols: [5],
      foot: [
        '', 'Total commission',
        ar(lignes.reduce((s, l) => s + num(l.montantBilletCompagnieAriary), 0)),
        pct(tot.comAppl), '', ar(tot.com), tot.com > 0 ? '100 %' : '-',
      ],
    },
  );

  section(ctx, 'Achat compagnie / vente client par vol');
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
        text: `Commission ${pct(tot.comAppl)} : ${dev(l.commissionEnDevise, l.devise)} = ${ar(l.commissionEnAriary)}`,
        tone: 'green',
      },
    ];
    if (num(l.tauxTaxe) || num(l.montantTaxeAriary)) {
      liste.push({
        text: `Taxe ${pct(l.tauxTaxe)} : ${dev(l.montantTaxeDevise, l.devise)} = ${ar(l.montantTaxeAriary)}`,
        tone: 'neutral',
      });
    }
    if (l.modePaiement) liste.push({ text: `Paiement : ${label(l.modePaiement)}`, tone: 'neutral' });
    chips(ctx, liste);
  });
}

// ---------------------------------------------------------------------
// EXPORT PRINCIPAL
// ---------------------------------------------------------------------
export function generateDevisPdf(
  devis: DevisListItem,
  design: PdfDesign,
  audience: PdfAudience = 'client',
  logo?: string,
  stamp?: string,
  filename?: string,
  options?: { returnDoc?: boolean },
) {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const direction = audience === 'direction';
  const ent = devis.prospectionEntete ?? devis.data?.entete;
  const lignes: DevisLigne[] = devis.prospectionLigne?.length
    ? devis.prospectionLigne
    : devis.data?.lignes ?? [];
  const ctx: Ctx = { doc, y: 0, design, logo, ref: t(devis.reference), direction };
  const texts = design.staticTexts ?? {};

  // --- Calculs ---------------------------------------------------------
  const totalVente = lignes.reduce((s, l) => s + venteAr(l), 0);
  const totalClient = num(devis.totalGeneral) || totalVente;
  const totalAchat = lignes.reduce((s, l) => s + achatAr(l), 0);
  const totalCom = lignes.reduce((s, l) => s + num(l.commissionEnAriary), 0);
  const comAppl = num(ent?.commissionAppliquer);
  const comProp = num(ent?.commissionPropose);
  const nbPax = Math.max(0, ...lignes.map(l => num(l.nombre)));
  const devises = Array.from(
    new Map(lignes.filter(l => l.devise).map(l => [`${l.devise}|${l.tauxEchange}`, l])).values(),
  );

  // Durée de validité : Paramètres de l'application (validiteDevisJours)
  const jours = agence().validiteDevisJours;
  const validiteTxt = `${jours} jours à compter de la date d'émission`;
  const emis = validDate(devis.createdAt);
  const valableJusqu =
    emis && jours > 0 ? fmt.date(new Date(emis.getTime() + jours * 86400000).toISOString()) : '-';

  // --- Page 1 : en-tete + cartes ---------------------------------------
  drawWatermark(doc, design);
  drawMainHeader(ctx, direction ? 'DEVIS INTERNE' : 'DEVIS', shortDate(devis.createdAt));

  const refs: CardGroup = {
    title: 'Références',
    rows: [
      { k: 'N° devis', v: t(devis.reference), strong: true },
      { k: "Date d'émission", v: shortDate(devis.createdAt) },
      { k: 'N° dossier', v: t(ent?.prestation?.numeroDos ?? ent?.numeroEntete) },
      ...(direction ? [{ k: 'Statut', v: label(devis.statut) }] : []),
    ],
  };
  const voyage: CardGroup = {
    title: 'Voyage',
    rows: [
      { k: 'Compagnie', v: t(ent?.fournisseur?.libelle), strong: true },
      { k: 'Type de vol', v: label(ent?.typeVol) },
      { k: 'Vols', v: String(lignes.length) },
      { k: 'Passagers', v: nbPax ? String(nbPax) : '-' },
    ],
  };
  const troisieme: CardGroup = direction
    ? {
        title: 'Commission',
        tone: 'green',
        rows: [
          { k: 'Proposée', v: pct(comProp) },
          { k: 'Appliquée', v: pct(comAppl), strong: true, color: C.green },
          { k: 'Total', v: ar(totalCom), strong: true, color: C.green },
          { k: 'Paiement', v: label(lignes[0]?.modePaiement) },
        ],
      }
    : {
        title: t(texts.validityLabel, 'Validité du devis'),
        rows: [
          { k: 'Durée', v: jours > 0 ? `${jours} jours` : validiteTxt },
          { k: "Valable jusqu'au", v: valableJusqu, strong: true },
          { k: 'Montant total', v: ar(totalClient), strong: true },
        ],
      };
  cards(ctx, [refs, voyage, troisieme]);

  // --- Itineraire ------------------------------------------------------
  if (lignes.length) {
    section(ctx, 'Votre itinéraire', `${lignes.length} vol${lignes.length > 1 ? 's' : ''}`);
    lignes.forEach((l, i) => flightCard(ctx, l, i, lignes.length));
    ctx.y += 2;

    // --- Detail du prix (client et direction) --------------------------
    section(ctx, 'Détail du prix', 'Montants en Ariary (Ar)');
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
      lignes.map((l, i) => [
        String(i + 1),
        [t(l.numeroVol), `${trajet(l)}  |  ${shortDate(l.dateHeureDepart)}`],
        pax(l),
        ar(l.montantBilletClientAriary),
        ar(num(l.montantServiceClientAriary) + num(l.montantPenaliteClientAriary)),
        ar(venteAr(l)),
      ]),
      {
        boldCols: [1, 5],
        foot: [
          '', 'Total', '',
          ar(lignes.reduce((s, l) => s + num(l.montantBilletClientAriary), 0)),
          ar(lignes.reduce((s, l) => s + num(l.montantServiceClientAriary) + num(l.montantPenaliteClientAriary), 0)),
          ar(totalVente),
        ],
      },
    );
    totalBand(
      ctx,
      direction ? 'TOTAL FACTURÉ AU CLIENT' : 'MONTANT TOTAL À PAYER',
      'Billets et frais de service inclus, en Ariary',
      ar(totalClient),
    );
    if (devises.length) {
      note(
        ctx,
        `Taux de change appliqué : ${devises
          .map(l => `1 ${t(l.devise)} = ${fmt.number(num(l.tauxEchange), 2)} Ar`)
          .join('  |  ')}. Les montants en Ariary peuvent évoluer avec le taux de change jusqu'à l'émission du billet.`,
      );
    }
    ctx.y += 2;

    if (direction) {
      sectionsDirection(ctx, lignes, {
        achat: totalAchat, vente: totalVente, com: totalCom, comAppl, comProp,
      });
    }
  }

  // --- Services inclus -------------------------------------------------
  const services: Cell[][] = lignes.flatMap((l, i) =>
    (l.serviceProspectionLigne ?? []).map(s => {
      const v = t(s.valeur, '-');
      return [
        `Vol ${i + 1} - ${t(l.numeroVol)}`,
        t(s.serviceSpecifique?.libelle ?? s.serviceSpecifique?.code),
        label(s.serviceSpecifique?.type ?? s.serviceSpecifique?.typeService),
        v === 'true' ? 'Oui' : v === 'false' ? 'Non' : v,
      ];
    }),
  );
  if (services.length) {
    section(ctx, 'Services inclus');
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

  // --- Exigences de voyage ---------------------------------------------
  const exigences = collectExigences(devis, lignes);
  if (exigences.length) {
    section(ctx, 'Exigences de voyage', 'À préparer avant le départ');
    drawExigences(ctx, exigences);
  }

  // --- Conditions ------------------------------------------------------
  const conditions: string[] = [];
  lignes.forEach((l, i) => {
    if (l.conditionModif) conditions.push(`Vol ${i + 1} - Modification : ${t(l.conditionModif)}`);
    if (l.conditionAnnul) conditions.push(`Vol ${i + 1} - Annulation : ${t(l.conditionAnnul)}`);
  });
  conditions.push(
    `${t(texts.validityLabel, 'Validité du devis')} : ${validiteTxt}${valableJusqu !== '-' ? ` (jusqu'au ${valableJusqu})` : ''}.`,
  );
  conditions.push(
    t(texts.footerLegal, "Devis établi sous réserve de disponibilité. Tarifs susceptibles de modification jusqu'à émission du billet."),
  );
  section(ctx, 'Conditions');
  conditions.forEach(c => note(ctx, `-  ${c}`));
  ctx.y += 3;

  signatures(ctx, stamp);

  footers(
    ctx,
    direction
      ? `Document confidentiel - usage interne direction - généré le ${fmt.date(new Date().toISOString())}`
      : `Devis N° ${ctx.ref} - ${t(texts.footerLegal, 'Sous réserve de disponibilité')}`,
  );

  if (options?.returnDoc) return doc;
  doc.save(filename ?? `${devis.reference}${direction ? '_direction' : ''}.pdf`);
}
