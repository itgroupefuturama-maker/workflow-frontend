import React from 'react';
import { FiAward } from 'react-icons/fi';
import type { CompagnieClient } from '../../../../../app/front_office/parametre_miles_compagnie/compagnieClientsSlice';
import { ModalAdmin, ChampAdmin, MessageAdmin, inputAdmin } from '../../../../../components/admin';
import ResumeCompte from './ResumeCompte';

interface Props {
  selectedCC: CompagnieClient;
  milesForm: { miles: number; dateExpiration: string };
  milesError: string | null;
  loading: boolean;
  onChange: (field: 'miles' | 'dateExpiration', value: string | number) => void;
  onSubmit: (e: React.FormEvent) => void;
  onClose: () => void;
}

const ModalAddMiles = ({ selectedCC, milesForm, milesError, loading, onChange, onSubmit, onClose }: Props) => (
  <ModalAdmin
    ouvert
    titre="Ajouter des miles"
    sousTitre={`${selectedCC.identifiant} — ${selectedCC.fournisseur.libelle}`}
    icone={<FiAward size={15} />}
    onFermer={onClose}
    onSubmit={onSubmit}
    enCours={loading}
    libelleValider="Ajouter"
    largeur="max-w-md"
  >
    <MessageAdmin texte={milesError} erreur />
    <ResumeCompte cc={selectedCC} />
    <div className="grid grid-cols-2 gap-3">
      <ChampAdmin libelle="Miles" requis>
        <input type="number" min={1} required value={milesForm.miles}
          onChange={(e) => onChange('miles', Number(e.target.value))} className={inputAdmin} />
      </ChampAdmin>
      <ChampAdmin libelle="Date d'expiration" requis>
        <input type="date" required value={milesForm.dateExpiration}
          onChange={(e) => onChange('dateExpiration', e.target.value)} className={inputAdmin} />
      </ChampAdmin>
    </div>
  </ModalAdmin>
);

export default ModalAddMiles;
