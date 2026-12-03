// « Profils et notes clients » : réunit les pages Profil des clients et Notes clients en onglets.
// L'onglet est dans l'URL (?onglet=profil|notes) : lien direct, et retour navigateur cohérent.
// Un onglet n'est monté qu'à sa première visite puis reste monté (caché) : filtres, page et saisie conservés.
import { lazy, Suspense, useState, type ReactNode } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { FiArrowLeft, FiEdit3, FiSliders } from 'react-icons/fi';

const PageProfilClients = lazy(() => import('../module.profil.client/PageProfilClients'));
const PageNotesClients = lazy(() => import('../module.notes.clients/PageNotesClients'));

type Onglet = 'profil' | 'notes';
const ONGLETS: { id: Onglet; libelle: string; icone: ReactNode }[] = [
  { id: 'profil', libelle: 'Profil des clients', icone: <FiSliders size={14} /> },
  { id: 'notes', libelle: 'Notes clients', icone: <FiEdit3 size={14} /> },
];
const estOnglet = (v: string | null): v is Onglet => v === 'profil' || v === 'notes';

const Chargement = () => (
  <div className="flex flex-1 flex-col gap-3 p-6" aria-busy="true">
    <div className="h-10 w-1/2 animate-pulse rounded-lg bg-slate-100" />
    <div className="h-64 animate-pulse rounded-xl bg-slate-100" />
  </div>
);

export default function PageClientsProfilsNotes() {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const actif: Onglet = estOnglet(params.get('onglet')) ? (params.get('onglet') as Onglet) : 'profil';
  const [visites, setVisites] = useState<Set<Onglet>>(() => new Set([actif]));
  const monte = (o: Onglet) => o === actif || visites.has(o);

  const choisir = (o: Onglet) => {
    if (o === actif) return;
    setVisites((v) => new Set(v).add(o));
    setParams((p) => { const n = new URLSearchParams(p); n.set('onglet', o); return n; }, { replace: true });
  };

  return (
    <div className="flex h-full flex-col overflow-hidden bg-slate-50 text-sm text-slate-900">
      {/* ── En-tête commun + onglets ── */}
      <header className="shrink-0 border-b border-slate-200 bg-white px-6 pt-4">
        <div className="flex items-center gap-4">
          <button type="button" onClick={() => navigate(-1)} title="Retour" aria-label="Retour"
            className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-900">
            <FiArrowLeft size={18} />
          </button>
          <div>
            <h1 className="text-lg font-semibold tracking-tight">Profils et notes clients</h1>
            <p className="text-xs text-slate-500">Identité, fidélité, traits et habitudes, et toutes les notes sur les clients facturés et bénéficiaires.</p>
          </div>
        </div>
        <nav role="tablist" aria-label="Profils et notes clients" className="-mb-px mt-3 flex gap-1 pl-12">
          {ONGLETS.map((o) => {
            const estActif = o.id === actif;
            return (
              <button key={o.id} type="button" role="tab" id={`onglet-${o.id}`} aria-selected={estActif} aria-controls={`panneau-${o.id}`}
                onClick={() => choisir(o.id)}
                className={`flex items-center gap-2 border-b-2 px-3 pb-2.5 pt-1 text-sm font-medium transition-colors ${
                  estActif ? 'border-marine text-marine' : 'border-transparent text-slate-500 hover:border-slate-300 hover:text-slate-800'
                }`}>
                <span className={estActif ? 'text-marine' : 'text-slate-400'}>{o.icone}</span>
                {o.libelle}
              </button>
            );
          })}
        </nav>
      </header>

      {/* ── Contenu des onglets ── */}
      {ONGLETS.map((o) => monte(o.id) && (
        <div key={o.id} role="tabpanel" id={`panneau-${o.id}`} aria-labelledby={`onglet-${o.id}`} hidden={o.id !== actif}
          className="min-h-0 flex-1 flex-col overflow-hidden [&:not([hidden])]:flex">
          <Suspense fallback={<Chargement />}>
            {o.id === 'profil' ? <PageProfilClients integre /> : <PageNotesClients integre />}
          </Suspense>
        </div>
      ))}
    </div>
  );
}
