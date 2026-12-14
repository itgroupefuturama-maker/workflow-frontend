// Préparation d'une photo de passeport pour la lecture de la bande MRZ (canvas, dans le navigateur) :
// niveaux de gris, redressement de l'angle (photo prise de travers), recadrage du bas, seuillage adaptatif
// (ombre portée, reflet, éclairage inégal) et mise à l'échelle.

/** Image en niveaux de gris (0 = noir, 255 = blanc) */
export interface Gris {
  l: number;
  h: number;
  px: Uint8ClampedArray;
}

/** Image intégrale (somme des pixels), pour des moyennes locales en temps constant */
function integrale(g: Gris): Float64Array {
  const { l, h, px } = g;
  const s = new Float64Array((l + 1) * (h + 1));
  for (let y = 0; y < h; y++) {
    let ligne = 0;
    for (let x = 0; x < l; x++) {
      ligne += px[y * l + x];
      s[(y + 1) * (l + 1) + x + 1] = s[y * (l + 1) + x + 1] + ligne;
    }
  }
  return s;
}

/**
 * Seuillage adaptatif (Bradley) : un pixel est « encre » s'il est nettement plus sombre que son voisinage.
 * Insensible à l'ombre et aux reflets, contrairement à un seuil unique. Renvoie 0 (encre) / 255 (fond).
 */
export function seuillageAdaptatif(g: Gris, fenetreRelative = 1 / 28, ecart = 0.18): Gris {
  const { l, h, px } = g;
  const s = integrale(g);
  const r = Math.max(8, Math.round(l * fenetreRelative / 2));
  const out = new Uint8ClampedArray(l * h);
  for (let y = 0; y < h; y++) {
    const y0 = Math.max(0, y - r), y1 = Math.min(h - 1, y + r);
    for (let x = 0; x < l; x++) {
      const x0 = Math.max(0, x - r), x1 = Math.min(l - 1, x + r);
      const n = (x1 - x0 + 1) * (y1 - y0 + 1);
      const somme = s[(y1 + 1) * (l + 1) + x1 + 1] - s[y0 * (l + 1) + x1 + 1] - s[(y1 + 1) * (l + 1) + x0] + s[y0 * (l + 1) + x0];
      out[y * l + x] = px[y * l + x] * n < somme * (1 - ecart) ? 0 : 255;
    }
  }
  return { l, h, px: out };
}

/**
 * Angle des lignes de texte (degrés) : on cherche la rotation qui rend le profil horizontal de l'encre le plus
 * « net » (lignes bien séparées). Calculé sur une version réduite, entre -20° et +20°.
 */
export function angleDuTexte(g: Gris): number {
  const reduc = Math.min(1, 700 / g.l);
  const l = Math.round(g.l * reduc), h = Math.round(g.h * reduc);
  const petit: Gris = { l, h, px: new Uint8ClampedArray(l * h) };
  for (let y = 0; y < h; y++) for (let x = 0; x < l; x++) {
    petit.px[y * l + x] = g.px[Math.min(g.h - 1, Math.round(y / reduc)) * g.l + Math.min(g.l - 1, Math.round(x / reduc))];
  }
  const bin = seuillageAdaptatif(petit, 1 / 20, 0.2);
  const xs: number[] = [], ys: number[] = [];
  for (let y = 0; y < h; y++) for (let x = 0; x < l; x++) if (bin.px[y * l + x] === 0) { xs.push(x - l / 2); ys.push(y - h / 2); }
  if (xs.length < 50) return 0;
  const diag = Math.ceil(Math.hypot(l, h));
  const score = (deg: number) => {
    const a = (deg * Math.PI) / 180, sin = Math.sin(a), cos = Math.cos(a);
    const prof = new Float64Array(diag + 2);
    for (let i = 0; i < xs.length; i++) prof[Math.round(-xs[i] * sin + ys[i] * cos + diag / 2)]++;
    let sc = 0;
    for (let i = 1; i < prof.length; i++) { const d = prof[i] - prof[i - 1]; sc += d * d; }
    return sc;
  };
  let meilleur = 0, meilleurScore = -1;
  for (let d = -20; d <= 20; d += 1) { const sc = score(d); if (sc > meilleurScore) { meilleurScore = sc; meilleur = d; } }
  for (let d = meilleur - 1; d <= meilleur + 1; d += 0.2) { const sc = score(d); if (sc > meilleurScore) { meilleurScore = sc; meilleur = d; } }
  return Math.round(meilleur * 10) / 10;
}

/** Rotation d'une image en gris (fond blanc), autour de son centre */
export function tourner(g: Gris, deg: number): Gris {
  if (Math.abs(deg) < 0.2) return g;
  const a = (-deg * Math.PI) / 180, sin = Math.sin(a), cos = Math.cos(a);
  const { l, h, px } = g;
  const out = new Uint8ClampedArray(l * h).fill(255);
  const cx = l / 2, cy = h / 2;
  for (let y = 0; y < h; y++) for (let x = 0; x < l; x++) {
    const sx = Math.round(cos * (x - cx) - sin * (y - cy) + cx);
    const sy = Math.round(sin * (x - cx) + cos * (y - cy) + cy);
    if (sx >= 0 && sy >= 0 && sx < l && sy < h) out[y * l + x] = px[sy * l + sx];
  }
  return { l, h, px: out };
}

/** Partie basse de l'image (la bande MRZ est en bas de la page) */
export function bas(g: Gris, part: number): Gris {
  if (part >= 1) return g;
  const h = Math.round(g.h * part);
  return { l: g.l, h, px: g.px.slice((g.h - h) * g.l) };
}

/** Étirement du contraste (2e – 98e centiles) */
export function contraste(g: Gris): Gris {
  const histo = new Uint32Array(256);
  for (const v of g.px) histo[v]++;
  const total = g.px.length;
  let bas0 = 0, haut = 255, cumul = 0;
  for (let v = 0; v < 256; v++) { cumul += histo[v]; if (cumul >= total * 0.02) { bas0 = v; break; } }
  cumul = 0;
  for (let v = 255; v >= 0; v--) { cumul += histo[v]; if (cumul >= total * 0.02) { haut = v; break; } }
  const plage = Math.max(1, haut - bas0);
  const px = new Uint8ClampedArray(g.px.length);
  for (let i = 0; i < px.length; i++) px[i] = ((g.px[i] - bas0) * 255) / plage;
  return { l: g.l, h: g.h, px };
}

/** Image en gris → canvas pour Tesseract */
export function versCanvas(g: Gris): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = g.l;
  c.height = g.h;
  const ctx = c.getContext('2d')!;
  const d = ctx.createImageData(g.l, g.h);
  for (let i = 0, j = 0; i < g.px.length; i++, j += 4) {
    d.data[j] = d.data[j + 1] = d.data[j + 2] = g.px[i];
    d.data[j + 3] = 255;
  }
  ctx.putImageData(d, 0, 0);
  return c;
}

/**
 * Le texte court-il plutôt à la verticale (passeport tourné d'un quart de tour dans la photo) ?
 * On compare la netteté du meilleur profil d'encre en lignes et en colonnes, chacun sur ±20° (photo inclinée).
 */
export function texteVertical(g: Gris): boolean {
  const reduc = Math.min(1, 500 / Math.max(g.l, g.h));
  const l = Math.round(g.l * reduc), h = Math.round(g.h * reduc);
  const petit: Gris = { l, h, px: new Uint8ClampedArray(l * h) };
  for (let y = 0; y < h; y++) for (let x = 0; x < l; x++) {
    petit.px[y * l + x] = g.px[Math.min(g.h - 1, Math.round(y / reduc)) * g.l + Math.min(g.l - 1, Math.round(x / reduc))];
  }
  const bin = seuillageAdaptatif(petit, 1 / 20, 0.2);
  const xs: number[] = [], ys: number[] = [];
  for (let y = 0; y < h; y++) for (let x = 0; x < l; x++) if (bin.px[y * l + x] === 0) { xs.push(x - l / 2); ys.push(y - h / 2); }
  if (xs.length < 50) return false;
  const diag = Math.ceil(Math.hypot(l, h));
  const meilleurProfil = (u: number[], v: number[]) => {
    let max = 0;
    for (let d = -20; d <= 20; d += 2) {
      const a = (d * Math.PI) / 180, sin = Math.sin(a), cos = Math.cos(a);
      const prof = new Float64Array(diag + 2);
      for (let i = 0; i < u.length; i++) prof[Math.round(-u[i] * sin + v[i] * cos + diag / 2)]++;
      let sc = 0;
      for (let i = 1; i < prof.length; i++) sc += (prof[i] - prof[i - 1]) ** 2;
      max = Math.max(max, sc);
    }
    return max;
  };
  return meilleurProfil(ys, xs) > meilleurProfil(xs, ys) * 2.5;
}

/** Rectangle dans l'espace de travail (image orientée, mise à l'échelle) */
export interface Rect { x: number; y: number; l: number; h: number }

/** Dimensions de l'image une fois orientée */
export const dimensionsOrientees = (img: ImageBitmap, o: 0 | 90 | 180 | 270) =>
  (o === 90 || o === 270 ? { l: img.height, h: img.width } : { l: img.width, h: img.height });

/**
 * Dessine l'image orientée, réduite d'un facteur `echelle`, redressée de `angle` degrés, puis la partie `zone`
 * agrandie `zoom` fois. Le dessin repart toujours de l'image d'origine : une bande agrandie garde toute sa netteté.
 */
export function rendre(img: ImageBitmap, o: 0 | 90 | 180 | 270, echelle: number, angle = 0, zone?: Rect, zoom = 1): Gris {
  const { l: l0, h: h0 } = dimensionsOrientees(img, o);
  const l = l0 * echelle, h = h0 * echelle;
  const z = zone ?? { x: 0, y: 0, l, h };
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(z.l * zoom));
  c.height = Math.max(1, Math.round(z.h * zoom));
  const ctx = c.getContext('2d', { willReadFrequently: true })!;
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.imageSmoothingQuality = 'high';
  ctx.scale(zoom, zoom);
  ctx.translate(-z.x, -z.y);
  ctx.translate(l / 2, h / 2);
  ctx.rotate((-angle * Math.PI) / 180);
  ctx.rotate((o * Math.PI) / 180);
  const tourne = o === 90 || o === 270;
  const dw = tourne ? h : l, dh = tourne ? l : h;
  ctx.drawImage(img, -dw / 2, -dh / 2, dw, dh);
  const d = ctx.getImageData(0, 0, c.width, c.height).data;
  const px = new Uint8ClampedArray(c.width * c.height);
  for (let i = 0, j = 0; j < px.length; i += 4, j++) px[j] = (d[i] * 299 + d[i + 1] * 587 + d[i + 2] * 114) / 1000;
  return { l: c.width, h: c.height, px };
}

/**
 * Repère les 2 lignes de la bande MRZ sur une image redressée et réduite : ce sont les lignes de texte les plus
 * longues (les chevrons « < » les rendent continues), l'une sous l'autre, en bas de la page.
 * Renvoie la zone à lire (avec une marge) et la hauteur d'une ligne, ou null.
 */
export function localiserBande(g: Gris, depuis = 0): { zone: Rect; hauteurLigne: number; deuxLignes: boolean } | null {
  const bin = seuillageAdaptatif(g, 1 / 24, 0.15);
  const { l, h, px } = bin;
  const trou = Math.max(3, Math.round(l * 0.025)); // espace toléré entre deux caractères
  const longueur = new Float64Array(h), debut = new Float64Array(h), fin = new Float64Array(h);
  const yMin = Math.round(h * depuis);
  for (let y = yMin; y < h; y++) {
    let meilleur = 0, d0 = -1, dernier = -1e9, dCourant = -1, fMeilleur = 0, dMeilleur = 0;
    for (let x = 0; x < l; x++) {
      if (px[y * l + x] !== 0) continue;
      if (x - dernier > trou) dCourant = x;
      dernier = x;
      if (d0 < 0) d0 = x;
      if (x - dCourant > meilleur) { meilleur = x - dCourant; dMeilleur = dCourant; fMeilleur = x; }
    }
    longueur[y] = meilleur; debut[y] = dMeilleur; fin[y] = fMeilleur;
  }
  const max = Math.max(...longueur);
  if (max < l * 0.25) return null;
  // Bandes de lignes « longues » consécutives
  const seuil = max * 0.7;
  const bandes: { y0: number; y1: number; x0: number; x1: number }[] = [];
  for (let y = yMin; y < h; y++) {
    if (longueur[y] < seuil) continue;
    const b = bandes[bandes.length - 1];
    if (b && y - b.y1 <= 2) { b.y1 = y; b.x0 = Math.min(b.x0, debut[y]); b.x1 = Math.max(b.x1, fin[y]); }
    else bandes.push({ y0: y, y1: y, x0: debut[y], x1: fin[y] });
  }
  // Vraies lignes de texte : ni collées au bord de l'image (cadre, ombre), ni trop hautes, et bien plus longues
  // que hautes (44 caractères)
  const lignes = bandes.filter((b) => {
    const hb = b.y1 - b.y0 + 1;
    return hb >= 3 && hb <= h * 0.08 && b.y0 > yMin + 2 && b.y1 < h - 3 && (b.x1 - b.x0) / hb > 12;
  });
  if (!lignes.length) return null;
  // Les 2 dernières lignes de hauteur voisine et rapprochées ; sinon la dernière seule (l'autre est trop abîmée)
  let a = lignes[lignes.length - 1], b = a;
  for (let i = lignes.length - 1; i > 0; i--) {
    const bas0 = lignes[i], haut = lignes[i - 1];
    const hb = bas0.y1 - bas0.y0, hh = haut.y1 - haut.y0;
    if (bas0.y0 - haut.y1 < Math.max(hb, hh) * 2.5 && Math.min(hb, hh) / Math.max(hb, hh) > 0.4) { a = haut; b = bas0; break; }
  }
  // Les rangées « longues » ne couvrent que le cœur des caractères : la hauteur réelle d'une ligne est ~1,8 fois plus
  const hauteurLigne = Math.max(4, ((a.y1 - a.y0) + (b.y1 - b.y0)) / 2) * 1.8;
  const marge = hauteurLigne * 0.9;
  const x0 = Math.max(0, Math.min(a.x0, b.x0) - marge * 1.5);
  const x1 = Math.min(l, Math.max(a.x1, b.x1) + marge * 1.5);
  // Une seule ligne trouvée : on prend aussi la hauteur d'une ligne au-dessus et au-dessous
  const y0 = Math.max(0, a.y0 - marge * (a === b ? 5 : 1));
  const y1 = Math.min(h, b.y1 + marge * (a === b ? 5 : 1));
  return { zone: { x: x0, y: y0, l: x1 - x0, h: y1 - y0 }, hauteurLigne, deuxLignes: a !== b };
}
