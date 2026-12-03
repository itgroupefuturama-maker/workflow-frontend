// Page Historique d'un client facturé ou bénéficiaire (PLAN_FICHE_CLIENT.md étape 7,
// FRONTEND_PROMPT_FICHE_CLIENT_LOT3.md). Route : dossiers-communs/client/:clientType/:clientId/historique
// Le contenu (totaux, filtres, tableau, export) est dans HistoriqueClientVue, partagé avec la fiche complète.
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { FiArrowLeft } from 'react-icons/fi';
import type { ClientType } from '../../../../components/clientPanel/notes/clientNotes';
import type { HistoriqueReponse } from '../../../../components/clientPanel/historique/historique';
import HistoriqueClientVue from '../../../../components/clientPanel/historique/HistoriqueClientVue';

export default function PageHistoriqueClient() {
  const navigate = useNavigate();
  const params = useParams<{ clientType: string; clientId: string }>();
  const clientType = (params.clientType?.toUpperCase() === 'BENEFICIAIRE' ? 'BENEFICIAIRE' : 'FACTURE') as ClientType;
  const clientId = params.clientId ?? '';
  const [client, setClient] = useState<HistoriqueReponse['client'] | null>(null);

  return (
    <div className="flex h-full flex-col overflow-hidden bg-slate-50 text-sm text-slate-900">
      <header className="shrink-0 border-b border-slate-200 bg-white px-6 py-4">
        <div className="flex min-w-0 items-center gap-4">
          <button type="button" onClick={() => navigate(-1)} title="Retour" aria-label="Retour"
            className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-900">
            <FiArrowLeft size={18} />
          </button>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="truncate text-lg font-semibold tracking-tight">
                {client ? client.libelle : 'Historique client'}
              </h1>
              {client && <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-2xs text-slate-600">{client.code}</span>}
              <span className="rounded-full bg-slate-100 px-2 py-0.5 text-2xs font-medium text-slate-600">
                {clientType === 'FACTURE' ? 'Client facturé' : 'Bénéficiaire'}
              </span>
            </div>
            <p className="text-xs text-slate-500">Toutes les transactions du client, de la plus récente à la plus ancienne.</p>
          </div>
        </div>
      </header>

      <main className="min-h-0 flex-1 overflow-y-auto p-6">
        {clientId && (
          // key : repart de filtres vierges si on passe d'un client à l'autre
          <HistoriqueClientVue key={`${clientType}:${clientId}`} clientType={clientType} clientId={clientId} onClientCharge={setClient} />
        )}
      </main>
    </div>
  );
}
