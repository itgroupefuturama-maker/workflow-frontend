import React from 'react';
import { FiAward } from 'react-icons/fi';
import { ModalAdmin, ChampAdmin, MessageAdmin, inputAdmin } from '../../../../../components/admin';
import type { Fournisseur } from '../../../../../app/back_office/fournisseursSlice';
import type { ClientBeneficiaire } from '../../../../../app/back_office/clientBeneficiairesSlice';

export interface FormState {
  identifiant: string;
  motDePasse: string;
  numeroCarte: string;
  clientBeneficiaireId: string;
  fournisseurId: string;
  miles: number;
  dateExpiration: string;
}

interface Props {
  form: FormState;
  formError: string | null;
  loading: boolean;
  fournisseurs: Fournisseur[];
  beneficiaires: ClientBeneficiaire[];
  onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => void;
  onSubmit: (e: React.FormEvent) => void;
  onClose: () => void;
}

const ModalCreateCompagnie = ({
  form, formError, loading, fournisseurs, beneficiaires,
  onChange, onSubmit, onClose,
}: Props) => (
  <ModalAdmin
    ouvert
    titre="Nouveau compte miles"
    sousTitre="Compte fidélité d'un bénéficiaire auprès d'une compagnie"
    icone={<FiAward size={15} />}
    onFermer={onClose}
    onSubmit={onSubmit}
    enCours={loading}
    libelleValider="Créer le compte"
  >
    <MessageAdmin texte={formError} erreur />

    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
      <ChampAdmin libelle="Bénéficiaire" requis>
        <select name="clientBeneficiaireId" value={form.clientBeneficiaireId} onChange={onChange} required className={inputAdmin}>
          <option value="">Sélectionner…</option>
          {beneficiaires.map((b) => (
            <option key={b.id} value={b.id}>{b.code} — {b.libelle}</option>
          ))}
        </select>
      </ChampAdmin>
      <ChampAdmin libelle="Compagnie" requis>
        <select name="fournisseurId" value={form.fournisseurId} onChange={onChange} required className={inputAdmin}>
          <option value="">Sélectionner…</option>
          {fournisseurs.map((f) => (
            <option key={f.id} value={f.id}>{f.code} — {f.libelle}</option>
          ))}
        </select>
      </ChampAdmin>
    </div>

    <p className="border-t border-slate-100 pt-3 text-2xs font-semibold uppercase tracking-wider text-marine">Accès au compte</p>
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
      <ChampAdmin libelle="Identifiant" requis>
        <input name="identifiant" value={form.identifiant} onChange={onChange} required placeholder="Ex. COMP-001" className={inputAdmin} />
      </ChampAdmin>
      <ChampAdmin libelle="Mot de passe" requis>
        <input name="motDePasse" type="password" value={form.motDePasse} onChange={onChange} required autoComplete="new-password" className={inputAdmin} />
      </ChampAdmin>
      <ChampAdmin libelle="Numéro de carte" requis>
        <input name="numeroCarte" value={form.numeroCarte} onChange={onChange} required placeholder="Ex. 1234-5678-9012" className={`${inputAdmin} font-mono`} />
      </ChampAdmin>
    </div>

    <p className="border-t border-slate-100 pt-3 text-2xs font-semibold uppercase tracking-wider text-marine">Solde initial <span className="font-normal normal-case tracking-normal text-slate-400">(facultatif)</span></p>
    <div className="grid grid-cols-2 gap-3">
      <ChampAdmin libelle="Miles">
        <input name="miles" type="number" min={0} value={form.miles} onChange={onChange} className={inputAdmin} />
      </ChampAdmin>
      <ChampAdmin libelle="Date d'expiration" requis={Number(form.miles) > 0}>
        <input name="dateExpiration" type="date" value={form.dateExpiration} onChange={onChange} required={Number(form.miles) > 0} className={inputAdmin} />
      </ChampAdmin>
    </div>
  </ModalAdmin>
);

export default ModalCreateCompagnie;
