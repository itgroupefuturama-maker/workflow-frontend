import { useEffect, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import type { AppDispatch, RootState } from '../../../../../app/store';
import {
  fetchServicesByType,
  createServicePreference,
  type TypeService,
  type ServiceSpecifique,
} from '../../../../../app/front_office/parametre_ticketing/serviceSpecifiqueSlice';
import ServiceSpecifiqueModal from '../../../../../components/modals/ServiceSpecifiqueModal';
import { FiInbox, FiSearch, FiX } from 'react-icons/fi';

interface Props {
  typeService: TypeService;
}

const useAppDispatch = () => useDispatch<AppDispatch>();

export default function ServiceSpecifiqueListe({ typeService }: Props) {
  const dispatch = useAppDispatch();
  const { itemsByType, loading } = useSelector((state: RootState) => state.serviceSpecifique);
  const filteredItems = (itemsByType ?? {})[typeService] ?? [];
  const [recherche, setRecherche] = useState('');

  // ── Modal création : ouverte avec un type pré-rempli selon le tableau d'origine ──
  const [modalOpen, setModalOpen] = useState(false);
  const [modalDefaultType, setModalDefaultType] = useState<'SERVICE' | 'SPECIFIQUE'>('SERVICE');

  // Modification d'un service (libellé, type, inclus par défaut) — 2026-12-16_SERVICES_INCLUS_PAR_DEFAUT_REPONSE
  const [serviceModifie, setServiceModifie] = useState<ServiceSpecifique | null>(null);

  const openCreateModal = (type: 'SERVICE' | 'SPECIFIQUE') => {
    setServiceModifie(null);
    setModalDefaultType(type);
    setModalOpen(true);
  };

  // ── État modal préférence ──────────────────────────────────
  const [prefModal, setPrefModal] = useState<{
    open: boolean;
    service: ServiceSpecifique | null;
  }>({ open: false, service: null });
  const [prefInput, setPrefInput] = useState('');
  const [prefSaving, setPrefSaving] = useState(false);
  const [prefError, setPrefError] = useState<string | null>(null);

  useEffect(() => {
    dispatch(fetchServicesByType(typeService));
  }, [typeService, dispatch]);

  const openPrefModal = (service: ServiceSpecifique) => {
    setPrefModal({ open: true, service });
    setPrefInput('');
    setPrefError(null);
  };

  const closePrefModal = () => {
    setPrefModal({ open: false, service: null });
    setPrefInput('');
    setPrefError(null);
  };

  const handleAddPreference = async () => {
    if (!prefInput.trim()) {
      setPrefError('La préférence est requise');
      return;
    }
    if (!prefModal.service) return;

    setPrefSaving(true);
    setPrefError(null);

    const result = await dispatch(createServicePreference({
      preference: prefInput.trim(),
      serviceSpecifiqueId: prefModal.service.id,
    }));

    if (createServicePreference.fulfilled.match(result)) {
      closePrefModal();
    } else {
      setPrefError(result.payload as string);
    }

    setPrefSaving(false);
  };

  // Recherche commune aux deux tableaux (libellé, code, préférences)
  const q = recherche.trim().toLowerCase();
  const correspond = (i: ServiceSpecifique) =>
    !q || i.libelle.toLowerCase().includes(q) || i.code.toLowerCase().includes(q)
    || (i.servicePreference ?? []).some((p) => p.preference.toLowerCase().includes(q));

  // ── Carte + tableau réutilisables (fonction de rendu, pas un composant) ──
  const renderCarte = (opts: {
    titre: string; couleur: string; items: ServiceSpecifique[]; total: number;
    labelBouton: string; onNouveau: () => void; emptyLabel: string;
  }) => (
    <section className="flex min-h-0 flex-col overflow-hidden rounded-lg border border-slate-200 bg-white shadow-sm">
      <div className="flex items-center justify-between gap-3 border-b border-slate-100 px-4 py-3">
        <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
          <span className="h-2 w-2 rounded-full" style={{ background: opts.couleur }} />
          {opts.titre}
          <span className="font-normal text-slate-400">{q ? `${opts.items.length} / ${opts.total}` : opts.total}</span>
        </h3>
        <button type="button" onClick={opts.onNouveau}
          className="h-8 rounded-md bg-slate-900 px-3 text-xs font-medium text-white hover:bg-slate-800">
          + {opts.labelBouton}
        </button>
      </div>

      <div className="min-h-0 overflow-auto">
        <table className="w-full border-separate border-spacing-0 text-sm">
          <thead className="sticky top-0 z-10">
            <tr>
              {['Libellé', 'Préférences', 'Créé le', ''].map((h) => (
                <th key={h} className="border-b border-slate-200 bg-slate-50 px-4 py-2.5 text-left text-2xs font-semibold text-slate-500 whitespace-nowrap">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {loading && opts.total === 0 ? (
              <tr><td colSpan={4} className="py-12 text-center text-tableau text-slate-400">Chargement…</td></tr>
            ) : opts.items.length === 0 ? (
              <tr>
                <td colSpan={4} className="py-12 text-center text-slate-400">
                  <FiInbox size={22} className="mx-auto mb-2 opacity-40" />
                  <p className="text-tableau">{q ? 'Aucun résultat pour cette recherche.' : opts.emptyLabel}</p>
                </td>
              </tr>
            ) : opts.items.map((item) => {
              const prefs = item.servicePreference ?? [];
              return (
                <tr key={item.id} className="group transition-colors hover:bg-slate-50 [&>td]:border-b [&>td]:border-slate-100">
                  <td className="px-4 py-3 whitespace-nowrap">
                    <p className="flex items-center gap-1.5 text-tableau font-semibold text-slate-900">
                      {item.libelle}
                      {item.inclusParDefaut && (
                        <span className="rounded-full bg-emerald-50 px-1.5 py-px text-2xs font-semibold text-emerald-700 ring-1 ring-inset ring-emerald-200"
                          title="Inclus dans tous les billets : toujours affiché au client, coché d'office sur les nouvelles lignes">
                          Inclus{item.valeurParDefaut ? ` · ${item.valeurParDefaut}` : ''}
                        </span>
                      )}
                    </p>
                    <p className="font-mono text-2xs text-slate-400">{item.code}</p>
                  </td>
                  <td className="px-4 py-3">
                    {prefs.length === 0 ? (
                      <span className="text-slate-300">—</span>
                    ) : (
                      <div className="flex flex-wrap gap-1">
                        {prefs.map((pref) => (
                          <span key={pref.id} className="rounded-full bg-slate-100 px-2 py-0.5 text-2xs font-medium text-slate-600">{pref.preference}</span>
                        ))}
                      </div>
                    )}
                  </td>
                  <td className="px-4 py-3 text-tableau text-slate-500 whitespace-nowrap">
                    {item.createdAt ? new Date(item.createdAt).toLocaleDateString('fr-FR') : '—'}
                  </td>
                  <td className="px-4 py-3 text-right whitespace-nowrap">
                    <button type="button" onClick={() => setServiceModifie(item)}
                      className="mr-1.5 h-8 rounded-md border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-600 hover:border-slate-300 hover:bg-slate-50 hover:text-slate-900">
                      Modifier
                    </button>
                    <button type="button" onClick={() => openPrefModal(item)}
                      className="h-8 rounded-md border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-600 hover:border-slate-300 hover:bg-slate-50 hover:text-slate-900">
                      + Préférence
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );

  const servicesItems = filteredItems.filter((i) => i.type === 'SERVICE');
  const specifiquesItems = filteredItems.filter((i) => i.type === 'SPECIFIQUE');

  return (
    <div className="space-y-4">
      {/* En-tête : titre + recherche */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-slate-900">{typeService === 'TICKET' ? 'Services et spécifiques' : 'Services'}</h2>
          <p className="text-xs text-slate-500">
            {typeService === 'TICKET'
              ? 'Les services sont proposés sur chaque ligne ; les spécifiques sont les demandes particulières du passager.'
              : `${filteredItems.length} service${filteredItems.length > 1 ? 's' : ''} enregistré${filteredItems.length > 1 ? 's' : ''}.`}
          </p>
        </div>
        <div className="relative w-full max-w-xs">
          <FiSearch size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input type="text" value={recherche} onChange={(e) => setRecherche(e.target.value)}
            placeholder="Rechercher (libellé, code, préférence)…"
            className="h-9 w-full rounded-lg border border-slate-200 bg-slate-50 pl-8 pr-8 text-tableau outline-none transition-all focus:bg-white focus:ring-2 focus:ring-slate-200" />
          {recherche && (
            <button type="button" onClick={() => setRecherche('')} title="Effacer"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"><FiX size={13} /></button>
          )}
        </div>
      </div>

      {typeService === 'TICKET' ? (
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
          {renderCarte({
            titre: 'Services', couleur: '#4f46e5', items: servicesItems.filter(correspond), total: servicesItems.length,
            labelBouton: 'Nouveau service', onNouveau: () => openCreateModal('SERVICE'), emptyLabel: 'Aucun service enregistré.',
          })}
          {renderCarte({
            titre: 'Spécifiques', couleur: '#d97706', items: specifiquesItems.filter(correspond), total: specifiquesItems.length,
            labelBouton: 'Nouveau spécifique', onNouveau: () => openCreateModal('SPECIFIQUE'), emptyLabel: 'Aucun spécifique enregistré.',
          })}
        </div>
      ) : (
        /* ── HOTEL : pas de distinction de type, tableau unique ── */
        renderCarte({
          titre: 'Services', couleur: '#64748b', items: filteredItems.filter(correspond), total: filteredItems.length,
          labelBouton: 'Nouveau service', onNouveau: () => openCreateModal('SERVICE'), emptyLabel: 'Aucun service enregistré.',
        })
      )}

      {/* ── Modal création : le type est imposé par le tableau d'origine ── */}
      <ServiceSpecifiqueModal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        typeService={typeService}
        defaultType={modalDefaultType}
      />
      {/* ── Modal modification ── */}
      <ServiceSpecifiqueModal
        isOpen={!!serviceModifie}
        onClose={() => setServiceModifie(null)}
        typeService={typeService}
        service={serviceModifie}
      />

      {/* ── Modal ajout préférence ── */}
      {prefModal.open && prefModal.service && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4" onClick={() => !prefSaving && closePrefModal()}>
          <div className="w-full max-w-md overflow-hidden rounded-xl bg-white shadow-xl" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
              <div className="min-w-0">
                <h3 className="text-base font-semibold text-slate-900">Ajouter une préférence</h3>
                <p className="truncate text-xs text-slate-500">
                  {prefModal.service.libelle} <span className="font-mono text-slate-400">· {prefModal.service.code}</span>
                </p>
              </div>
              <button type="button" onClick={closePrefModal} disabled={prefSaving} aria-label="Fermer"
                className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-800">
                <FiX size={18} />
              </button>
            </div>

            <div className="space-y-4 px-5 py-4">
              {prefError && (
                <div className="rounded-lg border border-red-100 bg-red-50 px-3 py-2.5 text-tableau text-red-700">{prefError}</div>
              )}

              {(prefModal.service.servicePreference ?? []).length > 0 && (
                <div>
                  <p className="mb-1.5 text-xs text-slate-500">Déjà ajoutées</p>
                  <div className="flex flex-wrap gap-1">
                    {(prefModal.service.servicePreference ?? []).map((p) => (
                      <span key={p.id} className="rounded-full bg-slate-100 px-2 py-0.5 text-2xs font-medium text-slate-600">{p.preference}</span>
                    ))}
                  </div>
                </div>
              )}

              <div>
                <label className="mb-1 block text-xs text-slate-500">Nouvelle préférence <span className="text-red-500">*</span></label>
                <input
                  type="text"
                  value={prefInput}
                  onChange={(e) => setPrefInput(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && handleAddPreference()}
                  placeholder="Ex. : Siège fenêtre, Repas végétarien…"
                  className="h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-800 outline-none placeholder:text-slate-300 focus:ring-2 focus:ring-slate-200"
                  autoFocus
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 border-t border-slate-100 bg-slate-50 px-5 py-3">
              <button type="button" onClick={closePrefModal} disabled={prefSaving}
                className="h-9 rounded-lg border border-slate-200 bg-white px-4 text-xs font-medium text-slate-600 hover:bg-slate-50 disabled:opacity-50">
                Annuler
              </button>
              <button type="button" onClick={handleAddPreference} disabled={prefSaving}
                className="flex h-9 items-center gap-2 rounded-lg bg-slate-900 px-4 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-50">
                {prefSaving && <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-white border-t-transparent" />}
                Ajouter
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
