// « + Service » / « + Spécifique » à la fin des services d'une ligne : création dans Paramètres › Services
// sans quitter la saisie. Le nouveau service apparaît aussitôt dans la liste (store mis à jour à la création).
import { useState } from 'react';
import { createPortal } from 'react-dom';
import { Plus } from 'lucide-react';
import ServiceSpecifiqueModal from './modals/ServiceSpecifiqueModal';

const btnCls = 'inline-flex items-center gap-1 rounded-lg border border-dashed border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-500 hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-700 disabled:opacity-50';

export default function NouveauServiceBoutons({ disabled }: { disabled?: boolean }) {
  const [type, setType] = useState<'SERVICE' | 'SPECIFIQUE' | null>(null);
  return (
    <>
      <button type="button" disabled={disabled} onClick={() => setType('SERVICE')} className={btnCls} title="Nouveau service (enregistré dans les paramètres)">
        <Plus size={12} aria-hidden="true" /> Service
      </button>
      <button type="button" disabled={disabled} onClick={() => setType('SPECIFIQUE')} className={btnCls} title="Nouveau spécifique (enregistré dans les paramètres)">
        <Plus size={12} aria-hidden="true" /> Spécifique
      </button>
      {/* Portail : la modal de saisie (flou d'arrière-plan, overflow) enfermerait sinon celle-ci */}
      {type && createPortal(
        <ServiceSpecifiqueModal isOpen onClose={() => setType(null)} typeService="TICKET" defaultType={type} auDessus />,
        document.body,
      )}
    </>
  );
}
