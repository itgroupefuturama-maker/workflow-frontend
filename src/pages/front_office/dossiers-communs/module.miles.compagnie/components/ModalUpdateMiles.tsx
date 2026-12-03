import React from 'react';
import { FiEdit2 } from 'react-icons/fi';
import type { CompagnieClient } from '../../../../../app/front_office/parametre_miles_compagnie/compagnieClientsSlice';
import { ModalAdmin, ChampAdmin, MessageAdmin, inputAdmin } from '../../../../../components/admin';
import ResumeCompte from './ResumeCompte';

interface Props {
  selectedCC: CompagnieClient;
  miles: number;
  error: string | null;
  loading: boolean;
  onChange: (value: number) => void;
  onSubmit: (e: React.FormEvent) => void;
  onClose: () => void;
}

const ModalUpdateMiles = ({ selectedCC, miles, error, loading, onChange, onSubmit, onClose }: Props) => {
  const existing = selectedCC.milesCompagnie[0];
  return (
    <ModalAdmin
      ouvert
      titre="Modifier le solde"
      sousTitre={`${selectedCC.identifiant} — ${selectedCC.fournisseur.libelle}`}
      icone={<FiEdit2 size={14} />}
      onFermer={onClose}
      onSubmit={onSubmit}
      enCours={loading}
      libelleValider="Mettre à jour"
      largeur="max-w-md"
    >
      <MessageAdmin texte={error} erreur />
      <ResumeCompte cc={selectedCC} />
      <ChampAdmin
        libelle="Nouveau solde (miles)"
        requis
        aide={existing && (
          <>Expiration actuelle : {existing.dateExpiration
            ? new Date(existing.dateExpiration).toLocaleDateString('fr-FR')
            : <span className="italic">aucune</span>}</>
        )}
      >
        <input type="number" min={1} required value={miles}
          onChange={(e) => onChange(Number(e.target.value))} className={inputAdmin} />
      </ChampAdmin>
    </ModalAdmin>
  );
};

export default ModalUpdateMiles;
