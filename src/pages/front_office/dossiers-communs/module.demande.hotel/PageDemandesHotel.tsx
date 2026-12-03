// Page « Demandes d'hôtel » : ouverte depuis une notification, un badge de ligne de billet ou la ToDoList.
// ?id=… : demande affichée ; ?vue=envoyees : demandes envoyées (sinon reçues).
import { useNavigate, useSearchParams } from 'react-router-dom';
import { FiArrowLeft } from 'react-icons/fi';
import ListeDemandesHotel from './ListeDemandesHotel';

export default function PageDemandesHotel() {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const id = params.get('id');
  const vue = params.get('vue') === 'envoyees' ? 'envoyees' : 'recues';

  return (
    <div className="flex h-full flex-col overflow-hidden bg-slate-50 font-sans text-sm text-slate-900">
      <header className="flex h-12 shrink-0 items-center gap-3 border-b border-slate-200 bg-white px-4">
        <button type="button" onClick={() => navigate(-1)} title="Retour"
          className="rounded-lg p-1.5 text-slate-400 transition-all hover:bg-slate-100 hover:text-slate-900"><FiArrowLeft size={16} /></button>
        <h1 className="whitespace-nowrap text-base font-semibold tracking-tight text-slate-900">Demandes d'hôtel</h1>
        <p className="hidden truncate text-xs text-slate-400 lg:block">Demandées depuis une ligne de billet, traitées par l'agent hôtel du dossier</p>
      </header>
      <main className="min-h-0 flex-1 overflow-y-auto p-4">
        <ListeDemandesHotel
          key={vue}
          vueInitiale={vue}
          idSelectionne={id}
          onSelection={(n) => {
            const next = new URLSearchParams(params);
            if (n) next.set('id', n); else next.delete('id');
            setParams(next, { replace: true });
          }}
        />
      </main>
    </div>
  );
}
