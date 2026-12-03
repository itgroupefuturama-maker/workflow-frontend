// Back office › Profil client : paramétrage des champs (colonnes de l'ancien Excel).
// Une liste par cible (bénéficiaires / clients facturés, champs différents). On désactive au lieu de supprimer :
// les valeurs déjà saisies sont gardées. Contrat : BACKEND_PROFIL_CLIENT_REPONSE.md, lot 1 §1.
import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  FiAlertTriangle, FiArrowDown, FiArrowLeft, FiArrowUp, FiEdit2, FiInbox, FiLoader, FiPlus, FiTrash2, FiX,
} from 'react-icons/fi';
import {
  activerChamp, codeErreurProfil, creerChamp, LIBELLE_CIBLE, LIBELLE_TYPE_CHAMP, listerChamps, messageErreurProfil,
  modifierChamp, ordonnerChamps, type ChampProfil, type CibleProfil, type TypeChampProfil,
} from '../../app/front_office/profilClient/profilClient';
import { toast } from '../../components/Toast/toast';
import { useEscapeKey } from '../../hooks/useEscapeKey';

const CIBLES: CibleProfil[] = ['BENEFICIAIRE', 'FACTURE'];
const TYPES: TypeChampProfil[] = ['OUI_NON', 'CHOIX', 'TEXTE'];
const thCls = 'border-b border-slate-200 bg-slate-50 px-4 py-2.5 text-left text-2xs font-semibold text-slate-500 whitespace-nowrap';

/* ── Formulaire de champ (création / modification) ─────────────────────── */

interface OptionForm { cle: string; id?: string; libelle: string }
let compteurCle = 0;
const nouvelleCle = () => `o${++compteurCle}`;

function FormChamp({ cible, champ, onFermer, onEnregistre }: {
  cible: CibleProfil;
  champ: ChampProfil | null;
  onFermer: () => void;
  onEnregistre: () => void;
}) {
  useEscapeKey(true, onFermer);
  const [libelle, setLibelle] = useState(champ?.libelle ?? '');
  const [type, setType] = useState<TypeChampProfil>(champ?.type ?? 'OUI_NON');
  const [alerte, setAlerte] = useState(champ?.alerte ?? false);
  // Seules les options actives sont éditées : une option absente de la liste envoyée est retirée par le backend
  const [options, setOptions] = useState<OptionForm[]>(() => {
    const actives = (champ?.options ?? []).filter((o) => o.actif).sort((a, b) => a.ordre - b.ordre);
    return actives.length ? actives.map((o) => ({ cle: nouvelleCle(), id: o.id, libelle: o.libelle }))
      : [{ cle: nouvelleCle(), libelle: '' }, { cle: nouvelleCle(), libelle: '' }];
  });
  const retirees = (champ?.options ?? []).filter((o) => !o.actif);
  const [envoi, setEnvoi] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);

  const majOption = (cle: string, libelle: string) => setOptions((l) => l.map((o) => (o.cle === cle ? { ...o, libelle } : o)));
  const deplacer = (i: number, d: -1 | 1) => setOptions((l) => {
    const j = i + d; if (j < 0 || j >= l.length) return l;
    const c = [...l]; [c[i], c[j]] = [c[j], c[i]]; return c;
  });

  const soumettre = async (e: React.FormEvent) => {
    e.preventDefault();
    setErreur(null);
    const lib = libelle.trim();
    if (!lib) { setErreur('Le libellé est obligatoire.'); return; }
    const opts = options.map((o) => ({ ...o, libelle: o.libelle.trim() })).filter((o) => o.libelle);
    if (type === 'CHOIX') {
      if (opts.length === 0) { setErreur('Une liste de choix doit avoir au moins une option.'); return; }
      const vus = new Set<string>();
      for (const o of opts) {
        const k = o.libelle.toLowerCase();
        if (vus.has(k)) { setErreur(`L'option « ${o.libelle} » est en double.`); return; }
        vus.add(k);
      }
    }
    setEnvoi(true);
    try {
      if (champ) {
        await modifierChamp(champ.id, {
          libelle: lib !== champ.libelle ? lib : undefined,
          type: type !== champ.type ? type : undefined,
          alerte: alerte !== champ.alerte ? alerte : undefined,
          options: type === 'CHOIX' ? opts.map((o) => (o.id ? { id: o.id, libelle: o.libelle } : { libelle: o.libelle })) : undefined,
        });
        toast.success(`Champ « ${lib} » modifié`);
      } else {
        await creerChamp({ cible, libelle: lib, type, alerte, options: type === 'CHOIX' ? opts.map((o) => o.libelle) : undefined });
        toast.success(`Champ « ${lib} » créé`);
      }
      onEnregistre();
    } catch (err) {
      const code = codeErreurProfil(err);
      setErreur(
        code === 'CHAMP_EXISTANT' ? `Un champ « ${lib} » existe déjà pour les ${LIBELLE_CIBLE[cible].toLowerCase()}.`
          : code === 'CHAMP_UTILISE' ? 'Le type ne peut plus changer : des clients ont déjà une valeur pour ce champ.'
            : messageErreurProfil(err, 'Enregistrement impossible'),
      );
    } finally {
      setEnvoi(false);
    }
  };

  const inputCls = 'h-9 w-full rounded-lg border border-slate-200 px-3 text-sm outline-none focus:border-marine focus:ring-2 focus:ring-ciel/25';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-sm">
      <form onSubmit={soumettre} className="flex max-h-[90vh] w-full max-w-lg flex-col overflow-hidden rounded-xl bg-white shadow-2xl">
        <header className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">{champ ? 'Modifier le champ' : 'Nouveau champ'}</h2>
            <p className="text-xs text-slate-500">Profil des {LIBELLE_CIBLE[cible].toLowerCase()}</p>
          </div>
          <button type="button" onClick={onFermer} aria-label="Fermer" className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"><FiX size={16} /></button>
        </header>

        <div className="flex flex-col gap-4 overflow-y-auto px-5 py-4">
          <label className="flex flex-col gap-1.5">
            <span className="text-xs font-medium text-slate-700">Libellé</span>
            <input autoFocus value={libelle} onChange={(e) => setLibelle(e.target.value)} placeholder="ex. Flexible sur les dates" className={inputCls} />
          </label>

          <div className="flex flex-col gap-1.5">
            <span className="text-xs font-medium text-slate-700">Type de réponse</span>
            <div className="grid grid-cols-3 gap-2">
              {TYPES.map((t) => (
                <button key={t} type="button" onClick={() => setType(t)} aria-pressed={type === t}
                  className={`h-9 rounded-lg border text-xs font-semibold transition-colors ${
                    type === t ? 'border-marine bg-marine/5 text-marine' : 'border-slate-200 text-slate-600 hover:border-slate-300'}`}>
                  {LIBELLE_TYPE_CHAMP[t]}
                </button>
              ))}
            </div>
            {champ && type !== champ.type && (
              <p className="text-2xs text-amber-700">Possible seulement si aucun client n'a encore de valeur pour ce champ.</p>
            )}
          </div>

          {type === 'CHOIX' && (
            <div className="flex flex-col gap-1.5">
              <span className="text-xs font-medium text-slate-700">Options, dans l'ordre d'affichage</span>
              {options.map((o, i) => (
                <div key={o.cle} className="flex items-center gap-1.5">
                  <input value={o.libelle} onChange={(e) => majOption(o.cle, e.target.value)} placeholder={`Option ${i + 1}`} className={inputCls} />
                  <button type="button" onClick={() => deplacer(i, -1)} disabled={i === 0} aria-label="Monter" className="rounded p-1.5 text-slate-400 hover:bg-slate-100 disabled:opacity-30"><FiArrowUp size={13} /></button>
                  <button type="button" onClick={() => deplacer(i, 1)} disabled={i === options.length - 1} aria-label="Descendre" className="rounded p-1.5 text-slate-400 hover:bg-slate-100 disabled:opacity-30"><FiArrowDown size={13} /></button>
                  <button type="button" onClick={() => setOptions((l) => l.filter((x) => x.cle !== o.cle))} disabled={options.length === 1}
                    aria-label="Retirer l'option" title={o.id ? 'Retirer : reste affichée sur les valeurs déjà saisies' : 'Supprimer'}
                    className="rounded p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600 disabled:opacity-30"><FiTrash2 size={13} /></button>
                </div>
              ))}
              <button type="button" onClick={() => setOptions((l) => [...l, { cle: nouvelleCle(), libelle: '' }])}
                className="inline-flex w-fit items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-marine hover:bg-marine/5">
                <FiPlus size={12} /> Ajouter une option
              </button>
              {retirees.length > 0 && (
                <p className="text-2xs text-slate-400">
                  Options retirées : {retirees.map((o) => o.libelle).join(', ')}. Pour en réactiver une, ajoutez-la avec le même libellé.
                </p>
              )}
            </div>
          )}

          <label className="flex items-start gap-2.5 rounded-lg border border-slate-200 px-3 py-2.5">
            <input type="checkbox" checked={alerte} onChange={(e) => setAlerte(e.target.checked)} className="mt-0.5 h-4 w-4 accent-[var(--color-marine)]" />
            <span>
              <span className="block text-sm font-medium text-slate-800">Mettre en évidence</span>
              <span className="block text-xs text-slate-500">Une valeur renseignée s'affiche en alerte sur la fiche (ex. Claustrophobe = Oui).</span>
            </span>
          </label>

          {erreur && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700">{erreur}</p>}
        </div>

        <footer className="flex justify-end gap-2 border-t border-slate-100 px-5 py-3">
          <button type="button" onClick={onFermer} className="h-9 rounded-lg px-4 text-sm font-medium text-slate-600 hover:bg-slate-100">Annuler</button>
          <button type="submit" disabled={envoi}
            className="inline-flex h-9 items-center gap-2 rounded-lg bg-marine px-4 text-sm font-semibold text-white hover:bg-marine-fonce disabled:opacity-60">
            {envoi && <FiLoader className="animate-spin" size={14} />}
            {champ ? 'Enregistrer' : 'Créer le champ'}
          </button>
        </footer>
      </form>
    </div>
  );
}

/* ── Page ────────────────────────────────────────────────────────────────── */

export default function ChampsProfilPage() {
  const navigate = useNavigate();
  const [cible, setCible] = useState<CibleProfil>('BENEFICIAIRE');
  const [champs, setChamps] = useState<ChampProfil[] | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const [form, setForm] = useState<{ champ: ChampProfil | null } | null>(null);
  const [occupe, setOccupe] = useState<string | null>(null);

  const charger = useCallback(() => {
    setErreur(null);
    listerChamps(cible)
      .then((l) => setChamps(l.filter((c) => c.cible === cible)))
      .catch((e) => { setChamps([]); setErreur(messageErreurProfil(e, 'Champs indisponibles')); });
  }, [cible]);

  useEffect(() => { setChamps(null); charger(); }, [charger]);

  // Liste complète triée par ordre (actifs et inactifs) : c'est elle qu'on renvoie pour réordonner
  const tries = [...(champs ?? [])].sort((a, b) => a.ordre - b.ordre);

  const deplacer = async (i: number, d: -1 | 1) => {
    const j = i + d; if (j < 0 || j >= tries.length) return;
    const ids = tries.map((c) => c.id); [ids[i], ids[j]] = [ids[j], ids[i]];
    setOccupe(tries[i].id);
    try {
      const l = await ordonnerChamps(cible, ids);
      setChamps(l.filter((c) => c.cible === cible));
    } catch (e) {
      toast.error(messageErreurProfil(e, 'Réordonnancement impossible'));
    } finally { setOccupe(null); }
  };

  const basculerActif = async (c: ChampProfil) => {
    const actif = c.actif === false;
    setOccupe(c.id);
    try {
      await activerChamp(c.id, actif);
      toast.success(actif ? `« ${c.libelle} » réactivé` : `« ${c.libelle} » désactivé (valeurs conservées)`);
      charger();
    } catch (e) {
      toast.error(messageErreurProfil(e, 'Changement impossible'));
    } finally { setOccupe(null); }
  };

  return (
    <div className="flex h-full flex-col overflow-hidden bg-slate-50 text-sm text-slate-900">
      <header className="shrink-0 border-b border-slate-200 bg-white px-6 py-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <button type="button" onClick={() => navigate(-1)} title="Retour" className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-900">
              <FiArrowLeft size={18} />
            </button>
            <div>
              <h1 className="text-lg font-semibold tracking-tight">Profil client</h1>
              <p className="text-xs text-slate-500">Colonnes du profil (traits et habitudes), visibles sur la fiche client et dans le tableau « Profil des clients ».</p>
            </div>
          </div>
          <button type="button" onClick={() => setForm({ champ: null })}
            className="inline-flex h-9 items-center gap-2 rounded-lg bg-marine px-4 text-sm font-semibold text-white hover:bg-marine-fonce">
            <FiPlus size={15} /> Nouveau champ
          </button>
        </div>
        <div className="mt-3 inline-flex rounded-lg bg-slate-100 p-0.5">
          {CIBLES.map((c) => (
            <button key={c} type="button" onClick={() => setCible(c)}
              className={`h-7 rounded-md px-3 text-xs font-medium transition-colors ${cible === c ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-800'}`}>
              {LIBELLE_CIBLE[c]}
            </button>
          ))}
        </div>
      </header>

      <main className="min-h-0 flex-1 overflow-auto p-6">
        <div className="overflow-hidden rounded-lg border border-slate-200 bg-white shadow-sm">
          <table className="w-full border-separate border-spacing-0">
            <thead>
              <tr>
                <th className={`${thCls} w-20`}>Ordre</th>
                <th className={thCls}>Champ</th>
                <th className={thCls}>Type</th>
                <th className={thCls}>Options</th>
                <th className={thCls}>Statut</th>
                <th className={`${thCls} w-24`} />
              </tr>
            </thead>
            <tbody>
              {!champs || tries.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-16 text-center text-slate-400">
                    {!champs ? <FiLoader className="mx-auto mb-2 animate-spin" size={20} /> : <FiInbox size={26} className="mx-auto mb-3 opacity-40" />}
                    <p className="text-tableau">{!champs ? 'Chargement…' : erreur ?? `Aucun champ pour les ${LIBELLE_CIBLE[cible].toLowerCase()}. Créez le premier.`}</p>
                  </td>
                </tr>
              ) : tries.map((c, i) => {
                const inactif = c.actif === false;
                return (
                  <tr key={c.id} className={`[&>td]:border-b [&>td]:border-slate-100 ${inactif ? 'bg-slate-50/60 text-slate-400' : 'hover:bg-slate-50'}`}>
                    <td className="px-4 py-2.5">
                      <div className="flex items-center gap-0.5">
                        <button type="button" onClick={() => deplacer(i, -1)} disabled={i === 0 || !!occupe} aria-label={`Monter ${c.libelle}`}
                          className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 disabled:opacity-30"><FiArrowUp size={13} /></button>
                        <button type="button" onClick={() => deplacer(i, 1)} disabled={i === tries.length - 1 || !!occupe} aria-label={`Descendre ${c.libelle}`}
                          className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 disabled:opacity-30"><FiArrowDown size={13} /></button>
                        {occupe === c.id && <FiLoader className="ml-1 animate-spin text-slate-400" size={12} />}
                      </div>
                    </td>
                    <td className="px-4 py-2.5">
                      <p className={`flex items-center gap-1.5 text-tableau font-semibold ${inactif ? '' : 'text-slate-900'}`}>
                        {c.libelle}
                        {c.alerte && <span title="Mis en évidence sur la fiche" className="text-amber-600"><FiAlertTriangle size={12} /></span>}
                      </p>
                    </td>
                    <td className="px-4 py-2.5 text-tableau whitespace-nowrap">{LIBELLE_TYPE_CHAMP[c.type]}</td>
                    <td className="px-4 py-2.5">
                      {c.type === 'CHOIX' ? (
                        <div className="flex flex-wrap gap-1">
                          {(c.options ?? []).map((o) => (
                            <span key={o.id} title={o.actif ? undefined : 'Option retirée'}
                              className={`rounded-full px-2 py-0.5 text-2xs font-medium ${o.actif ? 'bg-slate-100 text-slate-600' : 'bg-white text-slate-300 line-through ring-1 ring-slate-200'}`}>
                              {o.libelle}
                            </span>
                          ))}
                        </div>
                      ) : <span className="text-slate-300">—</span>}
                    </td>
                    <td className="px-4 py-2.5 whitespace-nowrap">
                      <button type="button" onClick={() => basculerActif(c)} disabled={!!occupe} role="switch" aria-checked={!inactif}
                        title={inactif ? 'Réactiver' : 'Désactiver (les valeurs saisies sont conservées)'}
                        className="inline-flex items-center gap-2 text-xs font-medium disabled:opacity-50">
                        <span className={`relative h-4 w-7 rounded-full transition-colors ${inactif ? 'bg-slate-300' : 'bg-emerald-500'}`}>
                          <span className={`absolute top-0.5 h-3 w-3 rounded-full bg-white shadow transition-all ${inactif ? 'left-0.5' : 'left-3.5'}`} />
                        </span>
                        {inactif ? 'Inactif' : 'Actif'}
                      </button>
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      <button type="button" onClick={() => setForm({ champ: c })} title="Modifier"
                        className="rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"><FiEdit2 size={14} /></button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </main>

      {form && (
        <FormChamp cible={cible} champ={form.champ} onFermer={() => setForm(null)}
          onEnregistre={() => { setForm(null); charger(); }} />
      )}
    </div>
  );
}
