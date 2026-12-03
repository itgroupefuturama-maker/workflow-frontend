// Cartes de fidélité d'un bénéficiaire dans la fiche client (KestrelFlyer, Skywards, Flying Blue…).
// GET /compagnie-clients/search/:clientBeneficiaireId : chaque carte porte sa compagnie (avec `programmeFidelite`)
// et `totalMilesValides` (profil client lot 4). Lecture seule ici : la saisie se fait dans le module Miles compagnies.
// Le mot de passe n'est jamais renvoyé par cette route.
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { FiAward, FiCreditCard, FiLoader } from 'react-icons/fi';
import axiosInstance from '../../service/Axios';
import type { CompagnieClient } from '../../app/front_office/parametre_miles_compagnie/compagnieClientsSlice';

/** Miles valides : total du backend, sinon calcul local (sans date ou pas encore expirés) */
const milesValides = (c: CompagnieClient) =>
  c.totalMilesValides ?? (c.milesCompagnie ?? [])
    .filter((m) => !m.dateExpiration || new Date(m.dateExpiration).getTime() > Date.now())
    .reduce((s, m) => s + m.miles, 0);

export default function CartesFideliteBeneficiaire({ beneficiaireId }: { beneficiaireId: string }) {
  const navigate = useNavigate();
  const [etat, setEtat] = useState<{ id: string; cartes: CompagnieClient[]; erreur: string | null } | null>(null);

  useEffect(() => {
    let annule = false;
    axiosInstance.get(`/compagnie-clients/search/${beneficiaireId}`)
      .then((res) => {
        if (annule) return;
        setEtat({ id: beneficiaireId, cartes: res.data?.success ? (res.data.data as CompagnieClient[]) ?? [] : [], erreur: null });
      })
      .catch((err) => {
        if (annule) return;
        // 404 = aucune carte pour ce bénéficiaire
        const statut = (err as { response?: { status?: number } }).response?.status;
        setEtat({ id: beneficiaireId, cartes: [], erreur: statut === 404 ? null : 'Cartes indisponibles' });
      });
    return () => { annule = true; };
  }, [beneficiaireId]);

  const courant = etat?.id === beneficiaireId ? etat : null;

  return (
    <section className="rounded-xl border border-slate-200 bg-white">
      <header className="flex items-center gap-2 border-b border-slate-100 bg-linear-to-r from-ciel-clair/70 to-white px-3 py-2">
        <span className="h-3.5 w-0.5 rounded-full bg-ciel" aria-hidden="true" />
        <h3 className="flex-1 text-sm font-semibold text-marine">Cartes de fidélité</h3>
        <button type="button" onClick={() => navigate('/dossiers-communs/pageMilesCompagnie')}
          className="text-2xs font-medium text-slate-400 hover:text-marine" title="Ouvrir le module Miles compagnies">
          Gérer
        </button>
      </header>
      <div className="px-3 py-2.5">
        {!courant ? (
          <p className="flex items-center gap-1.5 text-xs text-slate-400"><FiLoader className="animate-spin" size={12} /> Chargement…</p>
        ) : courant.erreur ? (
          <p className="text-xs text-red-500">{courant.erreur}</p>
        ) : courant.cartes.length === 0 ? (
          <p className="text-xs italic text-slate-400">Aucune carte enregistrée.</p>
        ) : (
          <ul className="flex flex-col divide-y divide-slate-100">
            {courant.cartes.map((c) => (
              <li key={c.id} className="flex items-start gap-2.5 py-2 first:pt-0 last:pb-0">
                <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-ciel-clair text-marine"><FiCreditCard size={13} /></span>
                <div className="min-w-0 flex-1">
                  {/* Compte fidélité en premier : identifiant puis n° de carte */}
                  <p className="truncate text-sm font-semibold text-slate-900" title="Identifiant du compte fidélité">{c.identifiant || '—'}</p>
                  <p className="truncate font-mono text-xs text-slate-600" title="Numéro de carte">{c.numeroCarte || '—'}</p>
                  {/* Compagnie en plus petit */}
                  <p className="mt-0.5 truncate text-2xs text-slate-400">
                    <span className="font-medium uppercase text-marine/80">{c.fournisseur.libelle}</span>
                    {c.fournisseur.programmeFidelite && <> · {c.fournisseur.programmeFidelite}</>}
                  </p>
                </div>
                <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-2xs font-semibold tabular-nums text-emerald-700 ring-1 ring-emerald-100"
                  title="Miles valides (non expirés)">
                  <FiAward size={11} /> {milesValides(c).toLocaleString('fr-FR')}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
