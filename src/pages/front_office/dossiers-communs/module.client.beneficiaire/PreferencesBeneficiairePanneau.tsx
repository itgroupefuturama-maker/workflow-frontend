// Préférences de service d'un bénéficiaire, affichées dans la page (sous le tableau ou à droite des
// cartes, voir DispositionAvecPanneau) au lieu de l'ancienne fenêtre superposée PreferencesModal.
import { FiHash, FiLoader, FiSliders, FiX } from 'react-icons/fi';
import { useDispatch, useSelector } from 'react-redux';
import type { AppDispatch, RootState } from '../../../../app/store';
import { clearPreferences, type PreferenceItem } from '../../../../app/back_office/clientFacturesSlice';
import TypeClientBadge from '../../../../components/ui/TypeClientBadge';
import { formatStatut } from '../../../../utils/statut';

const typeServiceBadge = (type: string) => ({
  TICKET: 'bg-blue-50 text-blue-700 border-blue-200',
  SERVICE: 'bg-violet-50 text-violet-700 border-violet-200',
}[type] ?? 'bg-slate-100 text-slate-500 border-slate-200');

const initiales = (nom: string) => nom.split(' ').map((n) => n[0]).filter(Boolean).slice(0, 2).join('').toUpperCase();

interface Props {
  nom: string;
  code?: string;
  typeClient?: string;
  statut?: string;
  /** « bas » : services sur plusieurs colonnes ; « droite » : une seule colonne */
  disposition: 'bas' | 'droite';
}

export default function PreferencesBeneficiairePanneau({ nom, code, typeClient, statut, disposition }: Props) {
  const dispatch = useDispatch<AppDispatch>();
  const { preferences, loadingPreferences, errorPreferences } = useSelector((state: RootState) => state.clientFactures);

  const parService = (preferences ?? []).reduce<Record<string, PreferenceItem[]>>((acc, p) => {
    (acc[p.service.libelle] ??= []).push(p);
    return acc;
  }, {});
  const services = Object.entries(parService);

  return (
    <section aria-label={`Préférences de ${nom}`} className="overflow-hidden rounded-lg border border-slate-200 bg-white shadow-sm">
      {/* En-tête : identité du bénéficiaire */}
      <header className="flex items-center gap-3 border-b border-slate-200 bg-slate-50 px-4 py-2.5">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-slate-900 text-xs font-bold text-white">
          {initiales(nom)}
        </div>
        <div className="min-w-0 flex-1">
          <p className="flex items-center gap-1.5 text-2xs font-medium uppercase tracking-wide text-slate-400">
            <FiSliders size={11} aria-hidden="true" /> Préférences de voyage
          </p>
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
            <span className="truncate text-sm font-semibold text-slate-900" title={nom}>{nom}</span>
            {code && <span className="inline-flex items-center gap-0.5 font-mono text-2xs text-slate-500"><FiHash size={10} />{code}</span>}
            {typeClient && <TypeClientBadge type={typeClient} />}
            {statut && (
              <span className="inline-flex items-center gap-1 text-2xs text-slate-500">
                <span className={`h-1.5 w-1.5 rounded-full ${statut === 'ACTIF' ? 'bg-emerald-500' : 'bg-slate-400'}`} />
                {formatStatut(statut)}
              </span>
            )}
          </div>
        </div>
        <button type="button" onClick={() => dispatch(clearPreferences())} title="Fermer" aria-label="Fermer les préférences"
          className="rounded-md p-1.5 text-slate-400 transition-colors hover:bg-slate-200 hover:text-slate-800">
          <FiX size={15} />
        </button>
      </header>

      {/* Contenu */}
      <div className="p-4">
        {loadingPreferences && (
          <p className="flex items-center justify-center gap-2 py-6 text-xs text-slate-400">
            <FiLoader className="animate-spin" size={14} /> Chargement des préférences…
          </p>
        )}

        {!loadingPreferences && errorPreferences && (
          <p className="rounded-md bg-red-50 px-3 py-2 text-xs text-red-700">{errorPreferences}</p>
        )}

        {!loadingPreferences && !errorPreferences && services.length === 0 && (
          <p className="py-6 text-center text-xs text-slate-400">Aucune préférence enregistrée pour ce bénéficiaire.</p>
        )}

        {!loadingPreferences && !errorPreferences && services.length > 0 && (
          <div className={disposition === 'bas' ? 'grid items-start gap-3' : 'space-y-3'}
            style={disposition === 'bas' ? { gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))' } : undefined}>
            {services.map(([service, items]) => (
              <div key={service} className="rounded-md border border-slate-200">
                <div className="flex items-center justify-between gap-2 border-b border-slate-100 bg-slate-50 px-3 py-1.5">
                  <span className="truncate text-xs font-semibold text-slate-700">{service}</span>
                  <span className={`rounded-full border px-1.5 py-0.5 text-2xs font-medium ${typeServiceBadge(items[0].service.typeService)}`}>
                    {items[0].service.typeService === 'TICKET' ? 'Billet' : items[0].service.typeService === 'SERVICE' ? 'Service' : items[0].service.typeService}
                  </span>
                </div>
                <ul className="divide-y divide-slate-100">
                  {items
                    .slice()
                    .sort((a, b) => b.count - a.count)
                    .map((item) => (
                      <li key={item.id} className="flex items-center justify-between gap-2 px-3 py-1.5">
                        <span className="text-xs text-slate-700">{item.preference}</span>
                        <span className="shrink-0 text-2xs tabular-nums text-slate-400" title={`Choisi ${item.count} fois`}>
                          {item.count} fois
                        </span>
                      </li>
                    ))}
                </ul>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
