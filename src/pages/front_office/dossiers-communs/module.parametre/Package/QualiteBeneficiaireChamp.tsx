// Qualité d'un client bénéficiaire (Médecin…) sur sa fiche — FRONTEND_PROMPT_PACKAGE_BILLET_LOT2.md §1 et §4
// Enregistrée dès le choix (PATCH /client-beneficiaires/:id { qualiteId }).
import { useEffect, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import type { AppDispatch, RootState } from '../../../../../app/store';
import { fetchQualites } from '../../../../../app/front_office/parametre_ticketing/qualiteSlice';
import { updateQualiteBeneficiaire } from '../../../../../app/front_office/parametre_ticketing/beneficiairesPackageApi';
import type { QualiteResume } from '../../../../../app/front_office/packageTypes';
import { toast } from '../../../../../components/Toast/toast';

interface Props {
  clientbeneficiaireId: string;
  qualite: QualiteResume | null | undefined;
  qualiteId: string | null | undefined;
}

export default function QualiteBeneficiaireChamp({ clientbeneficiaireId, qualite, qualiteId }: Props) {
  const dispatch = useDispatch<AppDispatch>();
  const qualites = useSelector((s: RootState) => s.qualite.items);
  // Valeur affichée : mise à jour localement après enregistrement (la liste des bénéficiaires n'est pas rechargée)
  const [valeur, setValeur] = useState(qualiteId ?? qualite?.id ?? '');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (qualites.length === 0) dispatch(fetchQualites());
    // Chargement unique
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dispatch]);

  // Qualités actives + la qualité actuelle même désactivée
  const actuelle = qualiteId ?? qualite?.id ?? '';
  const proposees = qualites.filter((q) => q.actif || q.id === actuelle);
  const qualiteInconnue = actuelle && qualite && !qualites.some((q) => q.id === actuelle);

  const changer = async (id: string) => {
    const precedente = valeur;
    setValeur(id);
    setSaving(true);
    try {
      await updateQualiteBeneficiaire(clientbeneficiaireId, id || null);
      toast.success(id ? 'Qualité enregistrée' : 'Qualité retirée');
    } catch (err) {
      setValeur(precedente);
      toast.error(err instanceof Error ? err.message : 'Erreur lors de la modification de la qualité');
    } finally {
      setSaving(false);
    }
  };

  return (
    <select value={valeur} onChange={(e) => changer(e.target.value)} disabled={saving} aria-label="Qualité du bénéficiaire"
      className="h-8 max-w-[11rem] rounded-md border border-slate-200 bg-white px-2 text-tableau text-slate-800 outline-none focus:ring-2 focus:ring-slate-200 disabled:opacity-50">
      <option value="">— Aucune —</option>
      {qualiteInconnue && <option value={qualite!.id}>{qualite!.libelle}</option>}
      {proposees.map((q) => (
        <option key={q.id} value={q.id}>{q.libelle}{q.actif ? '' : ' (inactive)'}</option>
      ))}
    </select>
  );
}
