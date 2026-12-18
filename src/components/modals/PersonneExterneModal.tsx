// Nouvelle personne externe (médecin, accompagnateur…) depuis la réservation d'une ligne de package
// FRONTEND_PROMPT_PACKAGE_BILLET_LOT2.md §3 : crée bénéficiaire + identité/passeport + lien au client facturé.
import React, { useEffect, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { FiAlertTriangle, FiCheck, FiX } from 'react-icons/fi';
import type { AppDispatch, RootState } from '../../app/store';
import { fetchQualites } from '../../app/front_office/parametre_ticketing/qualiteSlice';
import {
  createBeneficiaireExterne,
  ErreurBeneficiaireExterne,
  fetchBeneficiairesParClientFacture,
  lierBeneficiaireAuClientFacture,
  type BeneficiaireExternePayload,
} from '../../app/front_office/parametre_ticketing/beneficiairesPackageApi';
import { toast } from '../Toast/toast';
import { champsManquantsIdentite, datesDocumentObligatoires } from '../../utils/documentIdentite';
import { useEscapeKey } from '../../hooks/useEscapeKey';

/** Passager prêt à ajouter dans la réservation */
export interface PassagerChoisi {
  beneficiaireId: string;
  infoId: string;
  nomComplet: string;
}

interface Props {
  isOpen: boolean;
  onClose: () => void;
  clientFactureId: string;
  /** Qualité attendue par le rôle de la ligne (préremplie) */
  qualiteAttendueId?: string | null;
  onAjouter: (p: PassagerChoisi) => void;
}

const TAILLE_MAX = 5 * 1024 * 1024;
const TYPES_SCAN = ['application/pdf', 'image/png', 'image/jpeg', 'image/webp'];
const CLIENT_TYPES = ['ADULTE', 'ENFANT', 'BEBE', 'JEUNE', 'CONJOINT'];
const TYPES_DOC: Array<NonNullable<BeneficiaireExternePayload['typeDoc']>> = ['PASSEPORT', 'LAISSE_PASSER', 'CIN'];
const LIBELLE_TYPE_DOC: Record<string, string> = { PASSEPORT: 'Passeport', LAISSE_PASSER: 'Laissez-passer', CIN: 'CIN' };

const inputCls =
  'h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-800 placeholder:text-slate-400 outline-none focus:ring-2 focus:ring-slate-200';
const labelCls = 'mb-1 block text-xs text-slate-500';

const Champ: React.FC<{ label: string; required?: boolean; children: React.ReactNode; className?: string }> = ({ label, required, children, className }) => (
  <div className={className}>
    <label className={labelCls}>
      {label}
      {required && <span className="ml-0.5 text-red-500">*</span>}
    </label>
    {children}
  </div>
);

type Existant = {
  message: string;
  clientbeneficiaireId: string;
  clientbeneficiaireInfoId: string;
  /** Déjà liée au client facturé du dossier ? */
  liee: boolean;
  nomComplet: string;
};

export default function PersonneExterneModal({ isOpen, onClose, clientFactureId, qualiteAttendueId, onAjouter }: Props) {
  const dispatch = useDispatch<AppDispatch>();
  const qualites = useSelector((s: RootState) => s.qualite.items);

  const [form, setForm] = useState({
    nom: '',
    prenom: '',
    nationalite: '',
    referenceDoc: '',
    typeDoc: 'PASSEPORT' as NonNullable<BeneficiaireExternePayload['typeDoc']>,
    qualiteId: qualiteAttendueId ?? '',
    dateDelivranceDoc: '',
    dateValiditeDoc: '',
    dateNaissance: '',
    clientType: 'ADULTE',
    tel: '',
    whatsapp: '',
  });
  const [document, setDocument] = useState<File | null>(null);
  const [envoi, setEnvoi] = useState(false);
  const [existant, setExistant] = useState<Existant | null>(null);

  useEffect(() => {
    if (isOpen && qualites.length === 0) dispatch(fetchQualites());
  }, [isOpen, qualites.length, dispatch]);

  useEscapeKey(isOpen, onClose);
  if (!isOpen) return null;

  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    setForm((f) => ({ ...f, [k]: e.target.value }));

  const choisirScan = (f: File | null) => {
    if (f && !TYPES_SCAN.includes(f.type)) {
      toast.error('Le scan doit être un PDF ou une image PNG, JPG ou WEBP.');
      return;
    }
    if (f && f.size > TAILLE_MAX) {
      toast.error('Le scan dépasse 5 Mo.');
      return;
    }
    setDocument(f);
  };

  // Naissance toujours obligatoire ; délivrance / validité sauf pour une CIN
  const manquants = champsManquantsIdentite(form);
  const valide = manquants.length === 0;

  const enregistrer = async () => {
    if (!valide || envoi) return;
    setEnvoi(true);
    setExistant(null);
    try {
      const b = await createBeneficiaireExterne({
        clientFactureId,
        nom: form.nom.trim(),
        prenom: form.prenom.trim(),
        nationalite: form.nationalite.trim(),
        referenceDoc: form.referenceDoc.trim(),
        typeDoc: form.typeDoc,
        qualiteId: form.qualiteId || undefined,
        dateDelivranceDoc: form.dateDelivranceDoc || undefined,
        dateValiditeDoc: form.dateValiditeDoc || undefined,
        dateNaissance: form.dateNaissance || undefined,
        clientType: form.clientType,
        tel: form.tel.trim() || undefined,
        whatsapp: form.whatsapp.trim() || undefined,
        document,
      });
      const info = b.clientbeneficiaireInfo?.[0];
      if (!info) throw new Error("La personne a été créée mais sans identité : rechargez la liste");
      toast.success(`${b.libelle} a été créé(e) et lié(e) au client.`);
      onAjouter({ beneficiaireId: b.id, infoId: info.id, nomComplet: `${info.prenom} ${info.nom}`.trim() || b.libelle });
      onClose();
    } catch (err) {
      if (err instanceof ErreurBeneficiaireExterne && err.code === 'BENEFICIAIRE_EXISTANT' && err.existant) {
        // La personne existe déjà : est-elle liée au client facturé du dossier ?
        const ex = err.existant;
        let liee = false;
        let nomComplet = `${form.prenom} ${form.nom}`.trim();
        try {
          const duClient = await fetchBeneficiairesParClientFacture(clientFactureId, { search: form.referenceDoc.trim() });
          const trouve = duClient.find((x) => x.id === ex.clientbeneficiaireId);
          liee = !!trouve;
          const info = trouve?.clientbeneficiaireInfo.find((i) => i.id === ex.clientbeneficiaireInfoId);
          if (info) nomComplet = `${info.prenom} ${info.nom}`.trim() || nomComplet;
        } catch {
          // Vérification impossible : on propose de lier (la route existante est sans effet si déjà liée)
        }
        setExistant({ message: err.message, ...ex, liee, nomComplet });
      } else {
        toast.error(err instanceof Error ? err.message : 'Erreur lors de la création de la personne');
      }
    } finally {
      setEnvoi(false);
    }
  };

  const ajouterExistant = async () => {
    if (!existant || envoi) return;
    setEnvoi(true);
    try {
      if (!existant.liee) await lierBeneficiaireAuClientFacture(clientFactureId, existant.clientbeneficiaireId);
      onAjouter({ beneficiaireId: existant.clientbeneficiaireId, infoId: existant.clientbeneficiaireInfoId, nomComplet: existant.nomComplet });
      onClose();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erreur lors du lien au client');
    } finally {
      setEnvoi(false);
    }
  };

  const qualitesActives = qualites.filter((q) => q.actif || q.id === form.qualiteId);

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-900/50 p-4">
      <div role="dialog" aria-modal="true" aria-labelledby="personne-externe-titre"
        className="flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-lg border border-slate-200 bg-white text-sm shadow-xl">
        <header className="flex items-start justify-between gap-4 border-b border-slate-200 px-6 py-4">
          <div>
            <h3 id="personne-externe-titre" className="text-lg font-semibold tracking-tight text-slate-900">Nouvelle personne</h3>
            <p className="text-xs text-slate-500">Enregistrée comme bénéficiaire et liée au client facturé du dossier.</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Fermer" className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-900">
            <FiX size={18} />
          </button>
        </header>

        <div className="flex-1 space-y-5 overflow-y-auto px-6 py-5">
          {existant && (
            <div className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-amber-900">
              <p className="flex items-start gap-2 text-sm">
                <FiAlertTriangle className="mt-0.5 shrink-0" size={15} />
                <span>{existant.message}</span>
              </p>
              <p className="mt-1 pl-6 text-xs text-amber-800">
                {existant.liee
                  ? 'Cette personne est déjà liée au client : vous pouvez l’ajouter directement.'
                  : 'Cette personne n’est pas encore liée au client facturé du dossier.'}
              </p>
              <div className="mt-3 flex justify-end gap-2">
                <button type="button" onClick={() => setExistant(null)} className="h-9 rounded-lg border border-amber-200 bg-white px-3 text-xs font-medium text-amber-800 hover:bg-amber-100">
                  Corriger la saisie
                </button>
                <button type="button" onClick={ajouterExistant} disabled={envoi}
                  className="h-9 rounded-lg bg-slate-900 px-3 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-40">
                  {existant.liee ? `Ajouter ${existant.nomComplet}` : `Lier au client et ajouter ${existant.nomComplet}`}
                </button>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Champ label="Nom" required><input value={form.nom} onChange={set('nom')} className={inputCls} /></Champ>
            <Champ label="Prénom" required><input value={form.prenom} onChange={set('prenom')} className={inputCls} /></Champ>
            <Champ label="Nationalité" required><input value={form.nationalite} onChange={set('nationalite')} placeholder="Malagasy" className={inputCls} /></Champ>
            <Champ label="Qualité">
              <select value={form.qualiteId} onChange={set('qualiteId')} className={inputCls}>
                <option value="">Aucune</option>
                {qualitesActives.map((q) => <option key={q.id} value={q.id}>{q.libelle}</option>)}
              </select>
            </Champ>
            <Champ label="Type de document">
              <select value={form.typeDoc} onChange={set('typeDoc')} className={inputCls}>
                {TYPES_DOC.map((t) => <option key={t} value={t}>{LIBELLE_TYPE_DOC[t]}</option>)}
              </select>
            </Champ>
            <Champ label="N° du document" required><input value={form.referenceDoc} onChange={set('referenceDoc')} className={inputCls} /></Champ>
            <Champ label={datesDocumentObligatoires(form.typeDoc) ? 'Délivré le *' : 'Délivré le (facult.)'}><input type="date" value={form.dateDelivranceDoc} onChange={set('dateDelivranceDoc')} className={inputCls} /></Champ>
            <Champ label={datesDocumentObligatoires(form.typeDoc) ? 'Valide jusqu’au *' : 'Valide jusqu’au (facult.)'}><input type="date" value={form.dateValiditeDoc} onChange={set('dateValiditeDoc')} className={inputCls} /></Champ>
            <Champ label="Date de naissance *"><input type="date" value={form.dateNaissance} onChange={set('dateNaissance')} className={inputCls} /></Champ>
            <Champ label="Type de passager">
              <select value={form.clientType} onChange={set('clientType')} className={inputCls}>
                {CLIENT_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
              </select>
            </Champ>
            <Champ label="Téléphone"><input value={form.tel} onChange={set('tel')} placeholder="+261…" className={inputCls} /></Champ>
            <Champ label="WhatsApp"><input value={form.whatsapp} onChange={set('whatsapp')} className={inputCls} /></Champ>
            <Champ label="Scan du document (PDF, PNG, JPG, WEBP — 5 Mo max.)" className="sm:col-span-2">
              <input type="file" accept=".pdf,.png,.jpg,.jpeg,.webp,application/pdf,image/png,image/jpeg,image/webp"
                onChange={(e) => choisirScan(e.target.files?.[0] ?? null)}
                className="block w-full text-xs text-slate-600 file:mr-3 file:h-9 file:rounded-lg file:border-0 file:bg-slate-100 file:px-3 file:text-xs file:font-medium file:text-slate-700 hover:file:bg-slate-200" />
              {document && <p className="mt-1 text-xs text-slate-500">{document.name}</p>}
            </Champ>
          </div>
        </div>

        <footer className="flex items-center justify-between gap-3 border-t border-slate-200 px-6 py-3.5">
          <span className="text-xs text-slate-500"><span className="text-red-500">*</span> Champs obligatoires</span>
          <div className="flex gap-2">
            <button type="button" onClick={onClose} className="h-10 rounded-lg border border-slate-200 bg-white px-4 text-sm font-medium text-slate-700 hover:bg-slate-50">
              Annuler
            </button>
            <button type="button" onClick={enregistrer} disabled={!valide || envoi}
              className="flex h-10 items-center gap-2 rounded-lg bg-slate-900 px-4 text-sm font-medium text-white hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-40">
              <FiCheck size={15} /> {envoi ? 'Enregistrement…' : 'Créer et ajouter'}
            </button>
          </div>
        </footer>
      </div>
    </div>
  );
}
