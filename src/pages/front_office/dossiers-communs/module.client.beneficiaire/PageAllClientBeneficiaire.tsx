// Clients bénéficiaires : liste et miles.
// Même présentation que les pages récentes (État de vente) : en-tête compact sur une ligne avec onglets soulignés,
// barre de filtres blanche, contenu sur fond slate.
import { useEffect, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { fetchClientBeneficiaires } from '../../../../app/back_office/clientBeneficiairesSlice';
import type { RootState, AppDispatch } from '../../../../app/store';
import { FiAlertCircle, FiArrowLeft } from 'react-icons/fi';
import { useNavigate } from 'react-router-dom';
import TabListeBeneficiaires from './section/TabListeBeneficiaires';
import TabMilesClient from './section/TabMilesClient';

type Tab = 'liste' | 'miles';

const TABS: { id: Tab; label: string }[] = [
  { id: 'liste', label: 'Liste des bénéficiaires' },
  { id: 'miles', label: 'Miles clients' },
];

const AllClientBeneficiairePage = () => {
  const dispatch = useDispatch<AppDispatch>();
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState<Tab>('liste');

  const { data: beneficiaires, error: globalError } = useSelector((state: RootState) => state.clientBeneficiaires);
  const nbActifs = beneficiaires.filter((b) => b.statut === 'ACTIF').length;

  useEffect(() => {
    dispatch(fetchClientBeneficiaires());
  }, [dispatch]);

  return (
    <div className="flex h-full flex-col overflow-hidden bg-slate-50 font-sans text-sm text-slate-900">

      {/* ── En-tête : retour, titre, description et onglets sur une seule ligne ── */}
      <header className="shrink-0 border-b border-slate-200 bg-white px-4">
        <div className="flex h-12 items-center gap-3">
          <button type="button" onClick={() => navigate(-1)} title="Retour"
            className="rounded-lg p-1.5 text-slate-400 transition-all hover:bg-slate-100 hover:text-slate-900">
            <FiArrowLeft size={16} />
          </button>
          <h1 className="whitespace-nowrap text-base font-semibold tracking-tight text-slate-900">Clients bénéficiaires</h1>
          <p className="hidden truncate text-xs text-slate-400 xl:block">Bénéficiaires et leurs clients facturés</p>
          <div className="h-5 w-px shrink-0 bg-slate-200" />
          <nav className="flex h-full items-stretch gap-5">
            {TABS.map((tab) => (
              <button key={tab.id} type="button" onClick={() => setActiveTab(tab.id)}
                className={`relative whitespace-nowrap text-tableau font-medium transition-colors ${activeTab === tab.id ? 'text-slate-900' : 'text-slate-400 hover:text-slate-700'}`}>
                {tab.label}
                <span className={`absolute inset-x-0 -bottom-px h-0.5 rounded-full ${activeTab === tab.id ? 'bg-slate-900' : 'bg-transparent'}`} />
              </button>
            ))}
          </nav>

          {/* Résumé, à droite */}
          {beneficiaires.length > 0 && (
            <p className="ml-auto hidden whitespace-nowrap text-xs text-slate-500 lg:block">
              <span className="font-semibold text-slate-900">{beneficiaires.length}</span> bénéficiaire{beneficiaires.length > 1 ? 's' : ''}
              <span className="mx-1.5 text-slate-300">·</span>
              <span className="font-semibold text-slate-900">{nbActifs}</span> actif{nbActifs > 1 ? 's' : ''}
            </p>
          )}
        </div>
      </header>

      {globalError && (
        <div className="mx-4 mt-3 flex items-center gap-3 rounded-lg border border-red-100 bg-red-50 px-4 py-3 text-tableau text-red-700">
          <FiAlertCircle size={18} /> <span>{globalError}</span>
        </div>
      )}

      {activeTab === 'liste' && <TabListeBeneficiaires />}
      {activeTab === 'miles' && (
        <main className="min-h-0 flex-1 overflow-y-auto px-4 py-3"><TabMilesClient /></main>
      )}
    </div>
  );
};

export default AllClientBeneficiairePage;
