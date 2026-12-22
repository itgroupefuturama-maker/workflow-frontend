// Simulateur de prix billet — panneau latéral ouvert depuis la barre du ticketing (2026-12-22_SIMULATEUR_BILLET).
// Calcule un prix sans dossier : même calcul que le devis (grille de commission, taxe, service, pénalité).
// Recalcul automatique ~300 ms après chaque saisie ; rien n'est enregistré.
import { useEffect, useMemo, useRef, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { FiAlertCircle, FiCopy, FiPlus, FiRotateCcw, FiTrash2, FiX } from 'react-icons/fi';
import { Calculator } from 'lucide-react';
import type { AppDispatch, RootState } from '../../app/store';
import { fetchDevises } from '../../app/front_office/parametre-global/deviseSlice';
import { fetchClientFactures } from '../../app/back_office/clientFacturesSlice';
import ClientFactureSelect from '../ClientFactureSelect';
import { useEscapeKey } from '../../hooks/useEscapeKey';
import { OPTIONS_CLASSE_VOL } from '../../app/front_office/classeVol';
import { CREDIT_OPTIONS, TYPES_VOL } from '../../pages/front_office/dossiers-communs/module.ticketing/prospection/conditionsLigne';
import { fmtAriary, fmtCredit, fmtDevise, fmtNombre } from '../../utils/format';
import {
  ErreurSimulation, MAX_LIGNES_SIMULATION, indexLigneChamp, lignesIncompletes, simulerBillet,
  type ResultatSimulation, type SaisieLigneSimulation, type SaisieSimulation,
} from '../../app/front_office/simulateurBillet';

const PASSAGERS = [
  { value: 'ADULTE', label: 'Adulte' },
  { value: 'ENFANT', label: 'Enfant' },
  { value: 'BEBE', label: 'Bébé' },
  { value: 'JEUNE', label: 'Jeune' },
];

const champ = 'h-8 w-full rounded-md border border-slate-300 bg-white px-2 text-xs text-slate-800 focus:border-marine/50 focus:outline-none focus:ring-2 focus:ring-marine/15';
const etiquette = 'flex flex-col gap-1 text-2xs font-medium uppercase tracking-wide text-slate-400';

let compteur = 0;
const nouvelleLigne = (base?: Partial<SaisieLigneSimulation>): SaisieLigneSimulation => ({
  cle: `l${++compteur}`, typePassager: 'ADULTE', nombre: '1', typeVol: 'LONG_COURRIER', classe: 'ECONOMIE',
  puBillet: '', puService: '', puPenalite: '', tauxTaxe: '', commission: '', ...base,
});

/** Ligne ajoutée : mêmes vol, classe, crédit et taxe que la précédente, passager suivant (adulte → enfant → bébé) */
const ligneSuivante = (prec?: SaisieLigneSimulation): SaisieLigneSimulation => {
  if (!prec) return nouvelleLigne();
  const ordre = ['ADULTE', 'ENFANT', 'BEBE'];
  const i = ordre.indexOf(prec.typePassager);
  return nouvelleLigne({ typeVol: prec.typeVol, classe: prec.classe, tauxTaxe: prec.tauxTaxe, typePassager: ordre[Math.min(i + 1, 2)] ?? 'ADULTE' });
};

export default function SimulateurBilletPanel({ onFermer }: { onFermer: () => void }) {
  const dispatch = useDispatch<AppDispatch>();
  const devises = useSelector((s: RootState) => s.devise.items);
  const clients = useSelector((s: RootState) => s.clientFactures.data);
  useEscapeKey(true, onFermer);

  useEffect(() => {
    if (!devises.length) dispatch(fetchDevises());
    if (!clients.length) dispatch(fetchClientFactures());
    // une seule fois à l'ouverture
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const devisesActives = useMemo(() => devises.filter((d) => d.status !== 'INACTIF'), [devises]);
  const [saisie, setSaisie] = useState<SaisieSimulation>(() => ({ clientFactureId: null, deviseId: '', tauxEchange: '', credit: '', lignes: [nouvelleLigne()] }));

  // Devise par défaut (EUR si elle existe) et son taux, une fois les devises chargées
  useEffect(() => {
    if (saisie.deviseId || !devisesActives.length) return;
    const d = devisesActives.find((x) => x.devise === 'EUR') ?? devisesActives[0];
    setSaisie((s) => ({ ...s, deviseId: d.id, tauxEchange: d.tauxParDefaut ? String(d.tauxParDefaut) : '' }));
  }, [devisesActives, saisie.deviseId]);

  const [resultat, setResultat] = useState<ResultatSimulation | null>(null);
  const [calcul, setCalcul] = useState(false);
  const [erreur, setErreur] = useState<ErreurSimulation | null>(null);
  const incompletes = lignesIncompletes(saisie);
  const pret = !!saisie.deviseId && incompletes.length === 0;

  // Recalcul différé : la dernière saisie seule part, les requêtes précédentes sont annulées
  const controleur = useRef<AbortController | null>(null);
  useEffect(() => {
    if (!pret) { setErreur(null); return; }
    const t = window.setTimeout(() => {
      controleur.current?.abort();
      const c = new AbortController();
      controleur.current = c;
      setCalcul(true);
      simulerBillet(saisie, c.signal)
        .then((r) => { if (!c.signal.aborted) { setResultat(r); setErreur(null); } })
        .catch((e: ErreurSimulation) => { if (!c.signal.aborted) setErreur(e); })
        .finally(() => { if (!c.signal.aborted) setCalcul(false); });
    }, 300);
    return () => window.clearTimeout(t);
  }, [saisie, pret]);
  useEffect(() => () => controleur.current?.abort(), []);

  const majLigne = (cle: string, modif: Partial<SaisieLigneSimulation>) =>
    setSaisie((s) => ({ ...s, lignes: s.lignes.map((l) => (l.cle === cle ? { ...l, ...modif } : l)) }));
  const ajouterLigne = () => setSaisie((s) => (s.lignes.length >= MAX_LIGNES_SIMULATION ? s : { ...s, lignes: [...s.lignes, ligneSuivante(s.lignes[s.lignes.length - 1])] }));
  const dupliquerLigne = (l: SaisieLigneSimulation) => setSaisie((s) => (s.lignes.length >= MAX_LIGNES_SIMULATION ? s : { ...s, lignes: [...s.lignes, { ...l, cle: nouvelleLigne().cle }] }));
  const supprimerLigne = (cle: string) => setSaisie((s) => ({ ...s, lignes: s.lignes.length > 1 ? s.lignes.filter((l) => l.cle !== cle) : s.lignes }));
  const recommencer = () => {
    setResultat(null);
    setErreur(null);
    setSaisie((s) => ({ ...s, credit: '', clientFactureId: null, lignes: [nouvelleLigne()] }));
  };
  const changerDevise = (id: string) => {
    const d = devisesActives.find((x) => x.id === id);
    setSaisie((s) => ({ ...s, deviseId: id, tauxEchange: d?.tauxParDefaut ? String(d.tauxParDefaut) : '' }));
  };

  const codeDevise = devisesActives.find((d) => d.id === saisie.deviseId)?.devise ?? '';
  const creditClient = clients.find((c) => c.id === saisie.clientFactureId) as { creditdefault?: string | null } | undefined;
  const ligneEnErreur = indexLigneChamp(erreur?.champ);
  // Résultat affiché seulement s'il correspond au même nombre de lignes (sinon : ancien calcul)
  const resultatAJour = resultat && resultat.lignes.length === saisie.lignes.length ? resultat : null;
  const t = resultatAJour?.totaux;

  return (
    <div className="fixed inset-0 z-[70] flex justify-end" role="dialog" aria-modal="true" aria-labelledby="titre-simulateur">
      <button type="button" className="absolute inset-0 bg-slate-900/30" aria-label="Fermer le simulateur" onClick={onFermer} />
      <aside className="relative flex h-full w-full max-w-2xl flex-col bg-slate-50 shadow-2xl">
        {/* En-tête */}
        <header className="flex items-center gap-3 border-b border-slate-200 bg-white px-5 py-3">
          <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-blue-50 text-marine ring-1 ring-blue-100"><Calculator size={18} /></span>
          <div className="min-w-0 flex-1">
            <h2 id="titre-simulateur" className="text-sm font-semibold text-slate-900">Simulateur de prix billet</h2>
            <p className="text-xs text-slate-500">Même calcul que le devis · rien n’est enregistré</p>
          </div>
          <button type="button" onClick={recommencer} className="inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium text-slate-600 hover:bg-slate-100">
            <FiRotateCcw size={13} /> Recommencer
          </button>
          <button type="button" onClick={onFermer} aria-label="Fermer" className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"><FiX size={18} /></button>
        </header>

        <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
          {/* Paramètres communs */}
          <section className="grid grid-cols-2 gap-3 rounded-xl border border-slate-200 bg-white p-3 sm:grid-cols-4">
            <div className={`${etiquette} col-span-2`}>
              Client (facultatif)
              <div className="normal-case tracking-normal">
                <ClientFactureSelect clients={clients} value={saisie.clientFactureId} onChange={(id) => setSaisie((s) => ({ ...s, clientFactureId: id }))} />
              </div>
            </div>
            <label className={etiquette}>
              Devise
              <select value={saisie.deviseId} onChange={(e) => changerDevise(e.target.value)} className={champ}>
                {!saisie.deviseId && <option value="">…</option>}
                {devisesActives.map((d) => <option key={d.id} value={d.id}>{d.devise}</option>)}
              </select>
            </label>
            <label className={etiquette}>
              Taux (Ar / 1 {codeDevise || 'devise'})
              <input inputMode="decimal" value={saisie.tauxEchange} onChange={(e) => setSaisie((s) => ({ ...s, tauxEchange: e.target.value }))}
                placeholder="Taux par défaut" className={`${champ} text-right tabular-nums`} />
            </label>
            <label className={`${etiquette} col-span-2`}>
              Crédit
              <select value={saisie.credit} onChange={(e) => setSaisie((s) => ({ ...s, credit: e.target.value }))} className={champ}>
                <option value="">{creditClient?.creditdefault ? `Crédit du client (${fmtCredit(creditClient.creditdefault)})` : 'Au comptant (par défaut)'}</option>
                {CREDIT_OPTIONS.map((c) => <option key={c} value={c}>{fmtCredit(c)}</option>)}
              </select>
            </label>
          </section>

          {/* Lignes */}
          {saisie.lignes.map((l, i) => {
            const r = resultatAJour?.lignes[i];
            const enErreur = ligneEnErreur === i;
            return (
              <section key={l.cle} className={`rounded-xl border bg-white p-3 ${enErreur ? 'border-red-300' : 'border-slate-200'}`} aria-label={`Ligne ${i + 1}`}>
                <div className="mb-2 flex items-center gap-2">
                  <span className="text-xs font-semibold text-slate-700">Ligne {i + 1}</span>
                  {r && (
                    <span className="ml-auto text-xs text-slate-500">
                      Total client <strong className="font-semibold tabular-nums text-slate-900">{fmtAriary(r.total.clientAriary, true)}</strong>
                    </span>
                  )}
                  <div className={`flex items-center ${r ? '' : 'ml-auto'}`}>
                    <button type="button" onClick={() => dupliquerLigne(l)} disabled={saisie.lignes.length >= MAX_LIGNES_SIMULATION} title="Dupliquer la ligne"
                      className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 disabled:opacity-40"><FiCopy size={13} /></button>
                    <button type="button" onClick={() => supprimerLigne(l.cle)} disabled={saisie.lignes.length <= 1} title="Supprimer la ligne"
                      className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600 disabled:opacity-40"><FiTrash2 size={13} /></button>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  <label className={etiquette}>
                    Passager
                    <select value={l.typePassager} onChange={(e) => majLigne(l.cle, { typePassager: e.target.value })} className={champ}>
                      {PASSAGERS.map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}
                    </select>
                  </label>
                  <label className={etiquette}>
                    Nombre
                    <input type="number" min={1} max={99} value={l.nombre} onChange={(e) => majLigne(l.cle, { nombre: e.target.value })} className={`${champ} text-right`} />
                  </label>
                  <label className={etiquette}>
                    Type de vol
                    <select value={l.typeVol} onChange={(e) => majLigne(l.cle, { typeVol: e.target.value })} className={champ}>
                      {TYPES_VOL.map((v) => <option key={v.value} value={v.value}>{v.label}</option>)}
                    </select>
                  </label>
                  <label className={etiquette}>
                    Classe
                    <select value={l.classe} onChange={(e) => majLigne(l.cle, { classe: e.target.value })} className={champ}>
                      {OPTIONS_CLASSE_VOL.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
                    </select>
                  </label>
                  <label className={etiquette}>
                    Prix billet ({codeDevise})
                    <input inputMode="decimal" value={l.puBillet} onChange={(e) => majLigne(l.cle, { puBillet: e.target.value })} placeholder="Tarif compagnie"
                      className={`${champ} text-right tabular-nums ${incompletes.includes(i) && l.puBillet ? 'border-red-300' : ''}`} />
                  </label>
                  <label className={etiquette}>
                    Service ({codeDevise})
                    <input inputMode="decimal" value={l.puService} onChange={(e) => majLigne(l.cle, { puService: e.target.value })} placeholder="0" className={`${champ} text-right tabular-nums`} />
                  </label>
                  <label className={etiquette}>
                    Pénalité ({codeDevise})
                    <input inputMode="decimal" value={l.puPenalite} onChange={(e) => majLigne(l.cle, { puPenalite: e.target.value })} placeholder="0" className={`${champ} text-right tabular-nums`} />
                  </label>
                  <label className={etiquette}>
                    Taxe (%)
                    <input inputMode="decimal" value={l.tauxTaxe} onChange={(e) => majLigne(l.cle, { tauxTaxe: e.target.value })} placeholder="0" className={`${champ} text-right tabular-nums`} />
                  </label>
                </div>

                {/* Commission : proposée par la grille, modifiable */}
                <div className="mt-2 flex flex-wrap items-end gap-3 rounded-lg bg-slate-50 px-2.5 py-2">
                  <label className={`${etiquette} w-28`}>
                    Commission (%)
                    <input inputMode="decimal" value={l.commission} onChange={(e) => majLigne(l.cle, { commission: e.target.value })}
                      placeholder={r?.commissionPropose !== null && r?.commissionPropose !== undefined ? fmtNombre(r.commissionPropose) : 'Grille'}
                      className={`${champ} text-right tabular-nums`} />
                  </label>
                  <div className="min-w-0 flex-1 text-xs">
                    {!r ? (
                      <span className="italic text-slate-400">{incompletes.includes(i) ? 'Saisissez le prix billet pour voir la commission proposée.' : 'Calcul…'}</span>
                    ) : r.commissionPropose === null ? (
                      <span className="text-amber-700">{r.commissionProposeMotif ?? 'Aucune règle de la grille ne s’applique'} : commission à saisir.</span>
                    ) : (
                      <span className="text-slate-600">
                        Proposée <strong className="font-semibold text-slate-900">{fmtNombre(r.commissionPropose)} %</strong>
                        {r.regle && <> · {r.regle.produit} · {r.regle.delaiPaiement}</>}
                        {r.commissionModifiee && <span className="ml-1.5 whitespace-nowrap rounded bg-amber-50 px-1 py-0.5 text-2xs font-semibold text-amber-700 ring-1 ring-amber-200">Modifiée : {fmtNombre(r.commissionAppliquer)} %</span>}
                        {l.commission !== '' && (
                          <button type="button" onClick={() => majLigne(l.cle, { commission: '' })} className="ml-1.5 text-2xs font-medium text-marine hover:underline">Reprendre la grille</button>
                        )}
                      </span>
                    )}
                  </div>
                  {r && (
                    <div className="text-right text-2xs text-slate-500 tabular-nums">
                      <div>Compagnie {fmtAriary(r.total.compagnieAriary)} · commission {fmtAriary(r.commission.ariary)}</div>
                      <div>Taxe {fmtAriary(r.taxe.ariary)} · {fmtCredit(r.credit)}</div>
                    </div>
                  )}
                </div>
                {enErreur && erreur && <p className="mt-2 flex items-center gap-1.5 text-xs text-red-700"><FiAlertCircle size={12} /> {erreur.message}</p>}
              </section>
            );
          })}

          <button type="button" onClick={ajouterLigne} disabled={saisie.lignes.length >= MAX_LIGNES_SIMULATION}
            className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-dashed border-slate-300 py-2.5 text-xs font-medium text-slate-600 hover:border-marine/40 hover:bg-white hover:text-marine disabled:opacity-40">
            <FiPlus size={14} /> Ajouter une ligne (enfant, bébé, autre tarif)
          </button>

          {erreur && ligneEnErreur === null && (
            <p role="alert" className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
              <FiAlertCircle size={14} className="shrink-0" /> {erreur.message}
            </p>
          )}
        </div>

        {/* Total */}
        <footer className={`border-t border-slate-200 bg-white px-5 py-3 transition-opacity ${calcul || !pret || erreur ? 'opacity-60' : ''}`} aria-live="polite">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="text-2xs font-semibold uppercase tracking-wider text-slate-400">
                Total client{t ? ` · ${t.nombrePassagers} passager${t.nombrePassagers > 1 ? 's' : ''}` : ''}
              </p>
              <p className="text-xl font-semibold tabular-nums text-slate-900">{t ? fmtAriary(t.clientAriary, true) : '—'}</p>
              {t && <p className="text-xs tabular-nums text-slate-500">{fmtDevise(t.clientDevise, codeDevise)}</p>}
            </div>
            <dl className="grid grid-cols-3 gap-4 text-right text-xs">
              <div><dt className="text-slate-400">Compagnie</dt><dd className="font-medium tabular-nums text-slate-700">{t ? fmtAriary(t.compagnieAriary) : '—'}</dd></div>
              <div><dt className="text-slate-400">Commission</dt><dd className="font-medium tabular-nums text-emerald-700">{t ? fmtAriary(t.commissionAriary) : '—'}</dd></div>
              <div><dt className="text-slate-400">Taxe</dt><dd className="font-medium tabular-nums text-slate-700">{t ? fmtAriary(t.taxeAriary) : '—'}</dd></div>
            </dl>
          </div>
          {!pret && <p className="mt-1 text-xs text-slate-400">Saisissez le prix billet de chaque ligne pour calculer.</p>}
          {pret && erreur && <p className="mt-1 text-xs text-red-600">Dernier calcul valide affiché : corrigez la saisie.</p>}
        </footer>
      </aside>
    </div>
  );
}
