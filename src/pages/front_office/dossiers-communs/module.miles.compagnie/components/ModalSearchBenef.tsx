import React, { useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import type { AppDispatch, RootState } from '../../../../../app/store';
import { searchCompagnieClientsByBenef } from '../../../../../app/front_office/parametre_miles_compagnie/compagnieClientsSlice';
import type { ClientBeneficiaire } from '../../../../../app/back_office/clientBeneficiairesSlice';
import { FiSearch, FiLoader, FiAward, FiCreditCard } from 'react-icons/fi';
import { ModalAdmin, BoutonAdmin, inputAdmin } from '../../../../../components/admin';

interface Props {
  beneficiaires: ClientBeneficiaire[];
  onClose: () => void;
}

const useAppDispatch = () => useDispatch<AppDispatch>();

const ModalSearchBenef = ({ beneficiaires, onClose }: Props) => {
  const dispatch = useAppDispatch();
  const { searchResults = [], loadingSearch } = useSelector((s: RootState) => s.compagnieClients);

  const [selectedId, setSelectedId] = useState('');
  const [searched, setSearched] = useState(false);

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedId) return;
    await dispatch(searchCompagnieClientsByBenef(selectedId));
    setSearched(true);
  };

  // Miles valides (non expirés) : total calculé par le backend ; repli sur le calcul local
  // (miles sans date ou pas encore expirés) tant que le backend ne le renvoie pas.
  const milesValides = (cc: (typeof searchResults)[number]) =>
    cc.totalMilesValides ?? (cc.milesCompagnie ?? [])
      .filter((m) => !m.dateExpiration || new Date(m.dateExpiration).getTime() > Date.now())
      .reduce((s, m) => s + m.miles, 0);
  const totalMiles = (searchResults ?? []).reduce((sum, cc) => sum + milesValides(cc), 0);

  const client = searchResults[0]?.clientBeneficiaire;

  return (
    <ModalAdmin
      ouvert
      titre="Consulter les miles d'un client"
      sousTitre="Tous les comptes fidélité d'un bénéficiaire et ses miles encore valides"
      icone={<FiSearch size={15} />}
      onFermer={onClose}
      largeur="max-w-2xl"
      pied={<BoutonAdmin variante="secondaire" onClick={onClose}>Fermer</BoutonAdmin>}
    >
      <form onSubmit={handleSearch} className="flex gap-2">
        <select
          value={selectedId}
          onChange={(e) => { setSelectedId(e.target.value); setSearched(false); }}
          required
          aria-label="Client bénéficiaire"
          className={`${inputAdmin} flex-1`}
        >
          <option value="">Sélectionner un client bénéficiaire…</option>
          {beneficiaires.map((b) => (
            <option key={b.id} value={b.id}>{b.code} — {b.libelle}</option>
          ))}
        </select>
        <BoutonAdmin type="submit" disabled={!selectedId || loadingSearch}
          icone={loadingSearch ? <FiLoader className="animate-spin" size={14} /> : <FiSearch size={14} />}>
          Rechercher
        </BoutonAdmin>
      </form>

      {loadingSearch && (
        <div className="flex flex-col gap-2" aria-busy="true">
          <div className="h-16 animate-pulse rounded-lg bg-slate-100" />
          <div className="h-28 animate-pulse rounded-lg bg-slate-100" />
        </div>
      )}

      {searched && !loadingSearch && searchResults.length === 0 && (
        <p className="py-10 text-center text-sm text-slate-500">Aucun compte miles trouvé pour ce client.</p>
      )}

      {searched && !loadingSearch && client && (
        <>
          {/* Résumé client + total des miles valides */}
          <div className="relative flex items-center gap-3 overflow-hidden rounded-xl bg-linear-to-r from-marine-fonce via-marine to-marine-clair px-4 py-3 text-white">
            <span className="pointer-events-none absolute -right-8 -top-12 h-32 w-32 rounded-full bg-ciel/25 blur-2xl" aria-hidden="true" />
            <span className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white/15 text-xs font-semibold ring-1 ring-white/25">
              {client.libelle.trim().split(/\s+/).slice(0, 2).map((m) => m[0]).join('').toUpperCase()}
            </span>
            <div className="relative min-w-0 flex-1">
              <p className="truncate text-sm font-semibold">{client.libelle}</p>
              <p className="text-2xs text-ciel-clair/80">
                <span className="font-mono">{client.code}</span>
                {client.typeClient && <> · <span className="font-semibold uppercase">{client.typeClient}</span></>}
                {' '}· {searchResults.length} compte{searchResults.length > 1 ? 's' : ''}
              </p>
            </div>
            <div className="relative text-right">
              <p className="text-2xs font-medium uppercase tracking-wide text-ciel-clair/80">Miles valides</p>
              <p className="text-xl font-semibold tabular-nums">{totalMiles.toLocaleString('fr-FR')}</p>
            </div>
          </div>

          {/* Un bloc par compagnie */}
          <div className="flex flex-col gap-3">
            {searchResults.map((cc) => (
              <section key={cc.id} className="overflow-hidden rounded-xl border border-slate-200">
                <header className="flex flex-wrap items-center gap-x-3 gap-y-1.5 border-b border-slate-100 bg-linear-to-r from-ciel-clair/70 to-white px-3 py-2">
                  <span className="h-3.5 w-0.5 rounded-full bg-ciel" aria-hidden="true" />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold uppercase text-marine">{cc.fournisseur.libelle}</p>
                    <p className="text-2xs text-slate-500">
                      <span className="font-mono">{cc.fournisseur.code}</span>
                      {cc.fournisseur.programmeFidelite && <> · {cc.fournisseur.programmeFidelite}</>}
                    </p>
                  </div>
                  <span className="inline-flex items-center gap-1.5 font-mono text-2xs text-slate-600">
                    <FiCreditCard size={11} className="text-ciel" /> {cc.numeroCarte}
                  </span>
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold tabular-nums text-emerald-700 ring-1 ring-emerald-100">
                    <FiAward size={11} /> {milesValides(cc).toLocaleString('fr-FR')} valides
                  </span>
                </header>

                {cc.milesCompagnie.length === 0 ? (
                  <p className="px-3 py-3 text-xs italic text-slate-400">Aucun miles enregistré.</p>
                ) : (
                  <table className="w-full text-sm">
                    <thead className="border-b border-slate-100 bg-slate-50/80">
                      <tr className="text-2xs font-semibold uppercase tracking-wider text-slate-500">
                        <th className="px-3 py-2 text-left">Miles</th>
                        <th className="px-3 py-2 text-left">Expiration</th>
                        <th className="px-3 py-2 text-left">Ajoutés le</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {cc.milesCompagnie.map((m) => {
                        const expire = !!m.dateExpiration && new Date(m.dateExpiration).getTime() <= Date.now();
                        return (
                          <tr key={m.id} className={expire ? 'text-slate-400' : ''}>
                            <td className={`px-3 py-2 text-xs font-semibold tabular-nums ${expire ? 'line-through' : 'text-slate-800'}`}>
                              {m.miles.toLocaleString('fr-FR')}
                            </td>
                            <td className="px-3 py-2 text-xs">
                              {m.dateExpiration ? (
                                <span className="inline-flex items-center gap-1.5">
                                  <span className={`h-1.5 w-1.5 rounded-full ${expire ? 'bg-red-400' : 'bg-emerald-500'}`} aria-hidden="true" />
                                  {new Date(m.dateExpiration).toLocaleDateString('fr-FR')}{expire && ' · expiré'}
                                </span>
                              ) : <span className="italic text-slate-400">Sans expiration</span>}
                            </td>
                            <td className="px-3 py-2 text-xs text-slate-500">{new Date(m.createdAt).toLocaleDateString('fr-FR')}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                )}
              </section>
            ))}
          </div>
        </>
      )}
    </ModalAdmin>
  );
};

export default ModalSearchBenef;
