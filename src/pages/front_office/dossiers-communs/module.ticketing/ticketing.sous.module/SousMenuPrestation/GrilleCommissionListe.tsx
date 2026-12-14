// Grille de commission (2026-12-10_GRILLE_COMMISSION_PROPOSEE_REPONSE §5) : la commission proposée d'une ligne
// = taux du produit (type de vol + classe + tranche de prix) pour son délai de paiement (crédit).
// Une ligne du tableau = un produit, ses 5 délais en colonnes. Taux modifiable sur place (enregistré en quittant la
// case, audité côté serveur). Pas de création ni de suppression : la grille vient de la migration.
import { Fragment, useCallback, useEffect, useMemo, useState } from 'react';
import { FiRefreshCw } from 'react-icons/fi';
import axios from '../../../../../../service/Axios';
import { toast } from '../../../../../../components/Toast/toast';
import { libelleTypeVol } from '../../prospection/conditionsLigne';

interface RegleCommission {
  id: string;
  parcours: string;
  produit: string;
  ordre: number;
  typeProduit: 'BILLET' | 'INFANT' | 'MODIFICATION' | 'EMD';
  classe: string | null;
  montantMin: number | null;
  montantMax: number | null;
  delaiPaiement: 'CASH' | 'J30' | 'J45' | 'J60' | 'PLUS_60';
  taux: number;
  actif: boolean;
  dateDebut: string | null;
  dateFin: string | null;
}

const DELAIS: { id: RegleCommission['delaiPaiement']; libelle: string; aide: string }[] = [
  { id: 'CASH', libelle: 'Cash', aide: 'Crédit 0 jour' },
  { id: 'J30', libelle: '30 j', aide: 'Crédit 15 ou 30 jours' },
  { id: 'J45', libelle: '45 j', aide: 'Aucun crédit à 45 jours aujourd’hui : colonne non utilisée' },
  { id: 'J60', libelle: '60 j', aide: 'Crédit 60 jours' },
  { id: 'PLUS_60', libelle: '+60 j', aide: 'Crédit 90 jours et plus' },
];

const LIBELLE_PARCOURS: Record<string, string> = {
  MODIFICATION: 'Modifications et EMD',
  MODIFICATION_TRAVELEX_FLORA_INDIA: 'Modifications Travelex & Flora India',
};
const libelleParcours = (p: string) => LIBELLE_PARCOURS[p] ?? libelleTypeVol(p);

const LIBELLE_PRODUIT: Record<string, string> = { BILLET: 'Billet', INFANT: 'Bébé', MODIFICATION: 'Modification', EMD: 'EMD' };
// Classes de la grille : ECO couvre Éco et Premium éco, AFFAIRE = Business (même règle que le backend)
const LIBELLE_CLASSE: Record<string, string> = { ECO: 'Éco / Premium éco', AFFAIRE: 'Business (affaire)', FIRST: 'First', ECO_AFFAIRE: 'Éco, Premium éco et Business' };

const ar = (v: number) => `${v.toLocaleString('fr-FR')} Ar`;
const tranche = (r: RegleCommission) =>
  r.montantMin == null && r.montantMax == null ? 'Tout prix'
    : r.montantMax == null ? `≥ ${ar(r.montantMin ?? 0)}`
      : !r.montantMin ? `< ${ar(r.montantMax)}`
        : `${ar(r.montantMin)} à ${ar(r.montantMax)}`;

const messageErreur = (err: unknown, defaut: string) =>
  (err as { response?: { data?: { message?: string } } })?.response?.data?.message || defaut;

export default function GrilleCommissionListe() {
  const [regles, setRegles] = useState<RegleCommission[]>([]);
  const [chargement, setChargement] = useState(true);
  const [erreur, setErreur] = useState<string | null>(null);
  const [parcours, setParcours] = useState('');
  /** Saisie en cours, par règle (texte) */
  const [saisies, setSaisies] = useState<Record<string, string>>({});
  const [enCours, setEnCours] = useState<Set<string>>(new Set());

  const charger = useCallback(async () => {
    setChargement(true);
    try {
      const res = await axios.get('/commission-regles');
      const d = res.data?.data ?? res.data;
      setRegles(Array.isArray(d) ? d : []);
      setErreur(null);
    } catch (err) {
      setErreur(messageErreur(err, 'La grille de commission n’a pas pu être chargée'));
    } finally {
      setChargement(false);
    }
  }, []);
  useEffect(() => { void charger(); }, [charger]);

  // Produits (5 règles consécutives) groupés par parcours, dans l'ordre renvoyé par le serveur
  const parParcours = useMemo(() => {
    const out = new Map<string, Map<string, RegleCommission[]>>();
    regles.forEach((r) => {
      const produits = out.get(r.parcours) ?? new Map<string, RegleCommission[]>();
      const cle = `${r.ordre}|${r.produit}`;
      produits.set(cle, [...(produits.get(cle) ?? []), r]);
      out.set(r.parcours, produits);
    });
    return [...out.entries()];
  }, [regles]);

  const occuper = (ids: string[], oui: boolean) => setEnCours((prev) => {
    const n = new Set(prev);
    ids.forEach((id) => (oui ? n.add(id) : n.delete(id)));
    return n;
  });

  const majRegle = (maj: RegleCommission) => setRegles((prev) => prev.map((r) => (r.id === maj.id ? { ...r, ...maj } : r)));

  const enregistrerTaux = async (r: RegleCommission) => {
    const brut = saisies[r.id];
    if (brut === undefined) return;
    const taux = Number(brut.replace(',', '.'));
    const annuler = () => setSaisies((s) => { const n = { ...s }; delete n[r.id]; return n; });
    if (brut.trim() === '' || !Number.isFinite(taux) || taux < 0 || taux > 100) {
      toast.warning('Taux entre 0 et 100 %.');
      annuler();
      return;
    }
    if (Math.round(taux * 100) / 100 === r.taux) { annuler(); return; }
    occuper([r.id], true);
    try {
      const res = await axios.patch(`/commission-regles/${r.id}`, { taux });
      majRegle((res.data?.data ?? res.data) as RegleCommission);
      toast.success(`${r.produit} · ${DELAIS.find((d) => d.id === r.delaiPaiement)?.libelle} : ${taux} %`);
    } catch (err) {
      toast.error(messageErreur(err, 'Le taux n’a pas été enregistré'));
    } finally {
      annuler();
      occuper([r.id], false);
    }
  };

  const basculerProduit = async (rs: RegleCommission[]) => {
    const actif = !rs.every((r) => r.actif);
    const ids = rs.map((r) => r.id);
    occuper(ids, true);
    try {
      const maj = await Promise.all(rs.map((r) => axios.patch(`/commission-regles/${r.id}`, { actif })));
      maj.forEach((res) => majRegle((res.data?.data ?? res.data) as RegleCommission));
      toast.success(`${rs[0].produit} : ${actif ? 'réactivé' : 'désactivé (plus utilisé pour la commission proposée)'}`);
    } catch (err) {
      toast.error(messageErreur(err, 'Le statut n’a pas été changé'));
      void charger();
    } finally {
      occuper(ids, false);
    }
  };

  const th = 'whitespace-nowrap border-b border-slate-200 bg-slate-50 px-3 py-2.5 text-left text-2xs font-semibold uppercase tracking-wide text-slate-500';
  const puce = (actif: boolean) =>
    `h-8 rounded-full border px-3 text-xs font-medium ${actif ? 'border-slate-900 bg-slate-900 text-white' : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300'}`;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-slate-900">Grille de commission</h2>
          <p className="text-xs text-slate-500">
            Commission proposée d’une ligne : type de vol, passager, classe et tranche du tarif billet compagnie (par passager, en Ariary), selon le crédit.
            Cliquez sur un taux pour le modifier.
          </p>
        </div>
        <button type="button" onClick={() => void charger()} disabled={chargement}
          className="inline-flex h-8 items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60">
          <FiRefreshCw size={12} className={chargement ? 'animate-spin' : ''} aria-hidden="true" /> Actualiser
        </button>
      </div>

      <div className="flex flex-wrap gap-1.5">
        <button type="button" onClick={() => setParcours('')} className={puce(parcours === '')}>Tous</button>
        {parParcours.map(([p]) => (
          <button key={p} type="button" onClick={() => setParcours(p)} className={puce(parcours === p)}>{libelleParcours(p)}</button>
        ))}
      </div>

      {erreur && <p className="rounded-lg border border-red-100 bg-red-50 px-4 py-3 text-sm text-red-700">{erreur}</p>}

      <section className="overflow-x-auto rounded-lg border border-slate-200 bg-white shadow-sm">
        <table className="w-full border-separate border-spacing-0 text-sm">
          <thead>
            <tr>
              <th className={th}>Produit</th>
              <th className={th}>Passager · classe</th>
              <th className={th}>Tranche de prix</th>
              {DELAIS.map((d) => <th key={d.id} className={`${th} text-center`} title={d.aide}>{d.libelle}{d.id === 'J45' && <span className="ml-1 text-slate-300">*</span>}</th>)}
              <th className={`${th} text-right`}>Statut</th>
            </tr>
          </thead>
          <tbody>
            {chargement && regles.length === 0 ? (
              <tr><td colSpan={9} className="py-12 text-center text-sm text-slate-400">Chargement de la grille…</td></tr>
            ) : regles.length === 0 ? (
              <tr><td colSpan={9} className="py-12 text-center text-sm text-slate-400">Grille vide : la migration de la grille n’a pas été appliquée sur ce serveur.</td></tr>
            ) : parParcours.filter(([p]) => !parcours || p === parcours).map(([p, produits]) => (
              <Fragment key={p}>
                <tr>
                  <td colSpan={9} className="border-b border-slate-200 bg-slate-100/80 px-3 py-1.5 text-xs font-semibold text-slate-800">{libelleParcours(p)}</td>
                </tr>
                {[...produits.values()].map((rs) => {
                  const r0 = rs[0];
                  const actif = rs.every((r) => r.actif);
                  return (
                    <tr key={`${r0.ordre}|${r0.produit}`} className={`[&>td]:border-b [&>td]:border-slate-100 ${actif ? '' : 'opacity-50'}`}>
                      <td className="px-3 py-2 text-slate-900">{r0.produit}</td>
                      <td className="whitespace-nowrap px-3 py-2 text-xs text-slate-600">
                        {LIBELLE_PRODUIT[r0.typeProduit] ?? r0.typeProduit}{r0.classe ? ` · ${LIBELLE_CLASSE[r0.classe] ?? r0.classe}` : ''}
                      </td>
                      <td className="whitespace-nowrap px-3 py-2 text-xs tabular-nums text-slate-600">{tranche(r0)}</td>
                      {DELAIS.map((d) => {
                        const r = rs.find((x) => x.delaiPaiement === d.id);
                        if (!r) return <td key={d.id} className="px-2 py-2 text-center text-slate-300">—</td>;
                        const valeur = saisies[r.id] ?? String(r.taux);
                        return (
                          <td key={d.id} className="px-2 py-1.5 text-center">
                            <div className="relative inline-flex">
                              <input inputMode="decimal" value={valeur} disabled={enCours.has(r.id)} aria-label={`${r.produit}, ${d.libelle}`}
                                onChange={(e) => setSaisies((s) => ({ ...s, [r.id]: e.target.value }))}
                                onBlur={() => void enregistrerTaux(r)}
                                onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); if (e.key === 'Escape') setSaisies((s) => { const n = { ...s }; delete n[r.id]; return n; }); }}
                                className={`h-8 w-16 rounded-md border px-2 pr-5 text-right text-sm tabular-nums outline-none focus:ring-2 focus:ring-indigo-200 ${
                                  saisies[r.id] !== undefined ? 'border-indigo-300 bg-indigo-50' : 'border-transparent bg-transparent hover:border-slate-200'} ${d.id === 'J45' ? 'text-slate-400' : 'text-slate-900'}`} />
                              <span className="pointer-events-none absolute right-1.5 top-1/2 -translate-y-1/2 text-2xs text-slate-400">%</span>
                            </div>
                          </td>
                        );
                      })}
                      <td className="whitespace-nowrap px-3 py-2 text-right">
                        <button type="button" onClick={() => void basculerProduit(rs)} disabled={rs.some((r) => enCours.has(r.id))}
                          className={`rounded-full px-2 py-0.5 text-2xs font-medium ring-1 ring-inset ${actif ? 'bg-emerald-50 text-emerald-700 ring-emerald-200 hover:bg-emerald-100' : 'bg-slate-100 text-slate-500 ring-slate-200 hover:bg-slate-200'}`}
                          title={actif ? 'Désactiver ce produit (plus utilisé pour la commission proposée)' : 'Réactiver ce produit'}>
                          {actif ? 'Actif' : 'Inactif'}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </Fragment>
            ))}
          </tbody>
        </table>
      </section>
      <p className="text-2xs text-slate-400">* Aucun crédit à 45 jours n’existe aujourd’hui : la colonne 45 j n’est pas utilisée. Les règles Modifications et EMD sont stockées, pas encore appliquées.</p>
    </div>
  );
}
