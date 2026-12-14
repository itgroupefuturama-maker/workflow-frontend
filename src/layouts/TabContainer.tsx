interface Tab {
  id: string;
  label: string;
}

interface TabContainerProps {
  tabs: Tab[];
  activeTab: string;
  setActiveTab: (id: string) => void;
  children: React.ReactNode;
  /** Couleur d'accent optionnelle (ex: 'bg-green-500' pour Assurance, 'bg-orange-500' pour Hôtel).
   *  Reprend la couleur du module actif dans la barre du haut pour garder une cohérence visuelle. */
  accentClassName?: string;
  /** Sans cadre (bordure, coins, ombre) : contenu déjà dans un tableau, pour éviter les cadres imbriqués */
  sansCadre?: boolean;
}

export default function TabContainer({
  tabs,
  activeTab,
  setActiveTab,
  children,
  accentClassName = 'bg-slate-700',
  sansCadre = false,
}: TabContainerProps) {
  return (
    <div className={`flex flex-col h-full w-full overflow-hidden bg-white ${sansCadre ? '' : 'rounded-xl border border-slate-200 shadow-sm'}`}>
      {/* Barre d'onglets — style plat, cohérent avec la barre de navigation du haut (absente s'il n'y a pas d'onglet, sans cadre) */}
      {!(sansCadre && tabs.length === 0) && <div className="flex items-center gap-1 px-2 bg-white border-b border-slate-200 shrink-0">
        {tabs.map((tab) => {
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`
                relative px-3 py-2 text-xs font-semibold whitespace-nowrap transition-colors
                ${isActive
                  ? 'text-slate-800'
                  : 'text-slate-400 hover:text-slate-600'
                }
              `}
            >
              {tab.label}
              {isActive && (
                <span
                  className={`absolute left-2 right-2 -bottom-px h-0.5 rounded-full ${accentClassName}`}
                />
              )}
            </button>
          );
        })}
      </div>}

      {/* Contenu */}
      <div className={`relative flex-1 bg-white overflow-auto ${sansCadre ? 'p-0' : 'p-3'}`}>
        <div className="animate-fadeIn h-full">
          {children}
        </div>
      </div>
    </div>
  );
}