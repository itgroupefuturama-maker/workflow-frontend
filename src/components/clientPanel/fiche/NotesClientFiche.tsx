// Sous-onglet « Notes » de la fiche client complète (étape 10) : notes du client facturé ou
// d'un de ses bénéficiaires, en pleine largeur. Réutilise ClientNotesSection du panneau.
import { useState } from 'react';
import type { ClientFactureDetail } from '../../../app/back_office/clientFacturesSlice';
import ClientNotesSection from '../notes/ClientNotesSection';
import type { ClientRef } from '../notes/clientNotes';

export default function NotesClientFiche({ client }: { client: ClientFactureDetail }) {
  const factureRef: ClientRef = { clientType: 'FACTURE', clientId: client.id, code: client.code, libelle: client.libelle };
  const beneficiairesRefs: ClientRef[] = (client.beneficiaires ?? []).map(({ clientBeneficiaire: b }) => ({
    clientType: 'BENEFICIAIRE', clientId: b.id, code: b.code, libelle: b.libelle,
  }));
  const [cible, setCible] = useState<string>(`FACTURE:${client.id}`);
  const selection = [factureRef, ...beneficiairesRefs].find((r) => `${r.clientType}:${r.clientId}` === cible) ?? factureRef;

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-3">
      <label className="flex items-center gap-2 text-xs text-slate-600">
        Notes de
        <select
          value={cible}
          onChange={(e) => setCible(e.target.value)}
          className="h-9 flex-1 rounded-lg border border-slate-200 bg-white px-2.5 text-sm text-slate-800 outline-none focus:ring-2 focus:ring-slate-200"
        >
          <option value={`FACTURE:${client.id}`}>{client.libelle} (client facturé)</option>
          {beneficiairesRefs.length > 0 && (
            <optgroup label="Bénéficiaires">
              {beneficiairesRefs.map((b) => (
                <option key={b.clientId} value={`BENEFICIAIRE:${b.clientId}`}>{b.libelle} ({b.code})</option>
              ))}
            </optgroup>
          )}
        </select>
      </label>
      <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
        <ClientNotesSection
          key={cible}
          clientType={selection.clientType}
          clientId={selection.clientId}
          candidats={selection.clientType === 'FACTURE' ? beneficiairesRefs : [factureRef]}
        />
      </div>
    </div>
  );
}
