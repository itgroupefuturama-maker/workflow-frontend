// Préférences de service d'un bénéficiaire (calculées par le backend), en lecture seule.
// Utilisé dans la fiche facturé (bénéficiaire déplié) et la fiche bénéficiaire du panneau.
import { useEffect, useState } from 'react';
import { FiLoader } from 'react-icons/fi';
import axiosInstance from '../../service/Axios';
import type { PreferenceItem } from '../../app/back_office/clientFacturesSlice';

// Préférences de service d'un bénéficiaire, chargées à la demande (état local : ne touche pas
// au `preferences` de clientFactures, qui alimente PreferencesBeneficiairePanneau dans la fiche client).
export default function PreferencesBeneficiaire({ beneficiaireId }: { beneficiaireId: string }) {
  const [state, setState] = useState<{ loading: boolean; error: string | null; items: PreferenceItem[] | null }>(
    { loading: true, error: null, items: null },
  );

  useEffect(() => {
    let cancelled = false;
    axiosInstance
      .get(`/service-specifique/preferences/${beneficiaireId}`)
      .then((res) => {
        if (!res.data.success) throw new Error();
        if (!cancelled) setState({ loading: false, error: null, items: res.data.data as PreferenceItem[] });
      })
      .catch(() => { if (!cancelled) setState({ loading: false, error: 'Préférences indisponibles', items: [] }); });
    return () => { cancelled = true; };
  }, [beneficiaireId]);

  if (state.loading) {
    return <p className="flex items-center gap-1.5 py-1 text-xs text-slate-400"><FiLoader className="animate-spin" size={12} /> Chargement…</p>;
  }
  if (state.error) return <p className="py-1 text-xs text-red-400">{state.error}</p>;
  if (!state.items?.length) return <p className="py-1 text-xs italic text-slate-400">Aucune préférence enregistrée.</p>;

  const grouped = state.items.reduce<Record<string, PreferenceItem[]>>((acc, p) => {
    (acc[p.service.libelle] ??= []).push(p);
    return acc;
  }, {});

  return (
    <div className="flex flex-col gap-1.5 py-1">
      {Object.entries(grouped).map(([service, items]) => (
        <div key={service}>
          <p className="text-2xs font-semibold text-slate-600">{service}</p>
          <ul className="mt-0.5 flex flex-wrap gap-1">
            {items.map((it) => (
              <li key={it.id} className="rounded bg-slate-100 px-1.5 py-0.5 text-2xs text-slate-600">
                {it.preference} <span className="font-mono text-slate-400">{it.count}×</span>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}
