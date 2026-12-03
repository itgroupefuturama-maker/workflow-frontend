// Carte « Profil » de la fiche client (panneau) : traits et habitudes paramétrés au back office
// (flexible sur les dates, le moins cher, claustrophobe…). Lecture, modification groupée et historique.
import { useCallback, useEffect, useMemo, useState } from 'react';
import { FiAlertTriangle, FiClock, FiEdit2, FiLoader, FiRefreshCw, FiX } from 'react-icons/fi';
import {
  enregistrerProfil, estEnAlerte, lireHistoriqueProfil, lireProfil, messageErreurProfil, nomAuteur,
  type CibleProfil, type HistoriqueProfil, type ValeurProfil,
} from '../../app/front_office/profilClient/profilClient';
import EditeurValeurProfil from './EditeurValeurProfil';
import { toast } from '../Toast/toast';

const fmtDate = (iso: string) =>
  new Date(iso).toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric' });

export default function ProfilClientCarte({ cible, clientId }: { cible: CibleProfil; clientId: string }) {
  const [valeurs, setValeurs] = useState<ValeurProfil[] | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const [essai, setEssai] = useState(0);
  const [edition, setEdition] = useState(false);
  const [brouillon, setBrouillon] = useState<Record<string, string>>({});
  const [envoi, setEnvoi] = useState(false);
  const [historique, setHistorique] = useState<{ loading: boolean; items: HistoriqueProfil[]; erreur: string | null } | null>(null);

  useEffect(() => {
    let annule = false;
    setValeurs(null); setErreur(null); setEdition(false); setHistorique(null);
    lireProfil(cible, clientId)
      .then((v) => { if (!annule) setValeurs(v); })
      .catch((e) => { if (!annule) setErreur(messageErreurProfil(e, 'Profil indisponible')); });
    return () => { annule = true; };
  }, [cible, clientId, essai]);

  const ouvrirEdition = () => {
    setBrouillon(Object.fromEntries((valeurs ?? []).map((v) => [v.champ.id, v.valeur ?? ''])));
    setEdition(true);
  };

  const modifies = useMemo(
    () => (valeurs ?? []).filter((v) => (brouillon[v.champ.id] ?? '') !== (v.valeur ?? '')),
    [valeurs, brouillon],
  );

  const enregistrer = async () => {
    if (modifies.length === 0) { setEdition(false); return; }
    setEnvoi(true);
    try {
      const maj = await enregistrerProfil(cible, clientId, modifies.map((v) => ({
        champProfilId: v.champ.id,
        valeur: (brouillon[v.champ.id] ?? '').trim() || null,
      })));
      setValeurs(maj);
      setEdition(false);
      setHistorique(null);
      toast.success(modifies.length === 1 ? 'Profil mis à jour' : `${modifies.length} valeurs mises à jour`);
    } catch (e) {
      toast.error(messageErreurProfil(e, 'Enregistrement impossible'));
    } finally {
      setEnvoi(false);
    }
  };

  const basculerHistorique = useCallback(() => {
    if (historique) { setHistorique(null); return; }
    setHistorique({ loading: true, items: [], erreur: null });
    lireHistoriqueProfil(cible, clientId)
      .then((items) => setHistorique({ loading: false, items, erreur: null }))
      .catch((e) => setHistorique({ loading: false, items: [], erreur: messageErreurProfil(e, 'Historique indisponible') }));
  }, [historique, cible, clientId]);

  const enAlerte = (valeurs ?? []).filter((v) => estEnAlerte(v.champ, v.valeur));

  return (
    <section className="rounded-xl border border-slate-200 bg-white">
      <header className="flex items-center gap-2 border-b border-slate-100 bg-linear-to-r from-ciel-clair/70 to-white px-3 py-2">
        <span className="h-3.5 w-0.5 rounded-full bg-ciel" aria-hidden="true" />
        <h3 className="flex-1 text-sm font-semibold text-marine">Profil</h3>
        {valeurs && valeurs.length > 0 && !edition && (
          <>
            <button type="button" onClick={basculerHistorique} title="Historique des modifications"
              aria-pressed={!!historique}
              className={`rounded p-1 transition-colors ${historique ? 'bg-slate-100 text-slate-800' : 'text-slate-400 hover:bg-slate-100 hover:text-slate-700'}`}>
              <FiClock size={13} />
            </button>
            <button type="button" onClick={ouvrirEdition} title="Modifier le profil"
              className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700">
              <FiEdit2 size={13} />
            </button>
          </>
        )}
      </header>

      <div className="flex flex-col gap-2 px-3 py-2.5">
        {erreur ? (
          <p className="flex items-center gap-2 text-xs text-red-500">
            {erreur}
            <button type="button" onClick={() => setEssai((n) => n + 1)} className="inline-flex items-center gap-1 text-slate-500 hover:text-slate-800">
              <FiRefreshCw size={11} /> Réessayer
            </button>
          </p>
        ) : !valeurs ? (
          <p className="flex items-center gap-1.5 text-xs text-slate-400"><FiLoader className="animate-spin" size={12} /> Chargement…</p>
        ) : valeurs.length === 0 ? (
          <p className="text-xs italic text-slate-400">Aucun champ de profil paramétré (back office › Profil client).</p>
        ) : edition ? (
          <>
            {valeurs.map((v) => (
              <label key={v.champ.id} className="flex flex-col gap-1">
                <span className="text-2xs font-medium text-slate-500">{v.champ.libelle}</span>
                <EditeurValeurProfil
                  champ={v.champ}
                  valeur={brouillon[v.champ.id] ?? ''}
                  disabled={envoi}
                  onChange={(nv) => setBrouillon((b) => ({ ...b, [v.champ.id]: nv }))}
                />
              </label>
            ))}
            <div className="mt-1 flex justify-end gap-2">
              <button type="button" onClick={() => setEdition(false)} disabled={envoi}
                className="h-8 rounded-md px-3 text-xs font-medium text-slate-500 hover:bg-slate-100">
                Annuler
              </button>
              <button type="button" onClick={enregistrer} disabled={envoi || modifies.length === 0}
                className="inline-flex h-8 items-center gap-1.5 rounded-md bg-marine px-3 text-xs font-semibold text-white hover:bg-marine-fonce disabled:opacity-50">
                {envoi && <FiLoader className="animate-spin" size={12} />}
                Enregistrer{modifies.length > 1 ? ` (${modifies.length})` : ''}
              </button>
            </div>
          </>
        ) : (
          <>
            {enAlerte.length > 0 && (
              <p className="flex items-start gap-1.5 rounded-md bg-amber-50 px-2 py-1.5 text-2xs font-medium text-amber-800">
                <FiAlertTriangle size={12} className="mt-0.5 shrink-0" />
                {enAlerte.map((v) => `${v.champ.libelle}${v.champ.type === 'OUI_NON' ? '' : ` : ${v.valeurLibelle}`}`).join(' · ')}
              </p>
            )}
            <dl className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-3 gap-y-1.5">
              {valeurs.map((v) => {
                const alerte = estEnAlerte(v.champ, v.valeur);
                return (
                  <div key={v.champ.id} className="contents">
                    <dt className="truncate text-xs text-slate-500" title={v.champ.libelle}>{v.champ.libelle}</dt>
                    <dd className={`text-right text-xs ${alerte ? 'font-semibold text-amber-700' : v.valeurLibelle ? 'font-medium text-slate-800' : 'italic text-slate-300'}`}
                      title={v.modifiePar && v.updatedAt ? `Modifié par ${nomAuteur(v.modifiePar)} le ${fmtDate(v.updatedAt)}` : undefined}>
                      {v.valeurLibelle ?? '—'}
                    </dd>
                  </div>
                );
              })}
            </dl>
          </>
        )}

        {historique && !edition && (
          <div className="mt-1 border-t border-slate-100 pt-2">
            <p className="mb-1.5 flex items-center justify-between text-2xs font-medium uppercase tracking-wide text-slate-500">
              Historique
              <button type="button" onClick={() => setHistorique(null)} aria-label="Fermer l'historique" className="text-slate-400 hover:text-slate-700"><FiX size={12} /></button>
            </p>
            {historique.loading ? (
              <p className="flex items-center gap-1.5 text-xs text-slate-400"><FiLoader className="animate-spin" size={12} /> Chargement…</p>
            ) : historique.erreur ? (
              <p className="text-xs text-red-500">{historique.erreur}</p>
            ) : historique.items.length === 0 ? (
              <p className="text-xs italic text-slate-400">Aucune modification enregistrée.</p>
            ) : (
              <ul className="flex max-h-56 flex-col gap-1.5 overflow-y-auto">
                {historique.items.map((h) => (
                  <li key={h.id} className="text-2xs leading-snug">
                    <p className="text-slate-700">
                      <span className="font-semibold">{h.champProfil.libelle}</span> :{' '}
                      <span className="text-slate-400 line-through">{h.ancienneValeur ?? 'vide'}</span>{' → '}
                      <span className="font-medium">{h.nouvelleValeur ?? 'vide'}</span>
                    </p>
                    <p className="text-slate-400">{nomAuteur(h.modifiePar) ?? 'Inconnu'} · {fmtDate(h.createdAt)}</p>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
