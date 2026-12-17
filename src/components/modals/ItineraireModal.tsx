// src/components/modals/ItineraireModal.tsx
// Création / modification d'un itinéraire (géré dans l'application, plus par Odoo — FRONTEND_PROMPT_ITINERAIRES.md).
import { useEffect, useMemo, useRef, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { FiX } from 'react-icons/fi';
import type { AppDispatch, RootState } from '../../app/store';
import { fetchPays } from '../../app/front_office/parametre_ticketing/paysSlice';
import {
  createItineraire,
  updateItineraire,
  fetchVillesByPays,
  type Itineraire,
} from '../../app/front_office/parametre_ticketing/itineraireSlice';
import { useEscapeKey } from '../../hooks/useEscapeKey';
import ChampDuree from '../ui/ChampDuree';
import { listerAeroports, libelleAeroport, type Aeroport } from '../../app/front_office/parametre_ticketing/aeroportApi';
import { toast } from '../Toast/toast';
import NouvelAeroportRapide from '../NouvelAeroportRapide';

const useAppDispatch = () => useDispatch<AppDispatch>();

interface ItineraireModalProps {
  isOpen: boolean;
  onClose: () => void;
  /** Création : reçoit l'itinéraire créé (l'aller) */
  onSaved: (cree?: Itineraire) => void;
  editingItineraire: Itineraire | null;
  /** Ouverte par-dessus une autre modal (saisie d'une ligne) */
  auDessus?: boolean;
}

const champCls =
  'h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-800 outline-none placeholder:text-slate-300 focus:ring-2 focus:ring-slate-200 disabled:bg-slate-50 disabled:text-slate-400';

/** Contenu monté à chaque ouverture : l'état part de l'itinéraire édité (ou vide) sans effet de synchronisation */
function ContenuItineraire({ onClose, onSaved, editingItineraire, auDessus }: Omit<ItineraireModalProps, 'isOpen'>) {
  const dispatch = useAppDispatch();
  const isEdit = !!editingItineraire;

  const { items: paysList, loading: paysLoading } = useSelector((state: RootState) => state.pays);
  const { villesByPaysId, villesLoading, creating, updating } = useSelector((state: RootState) => state.itineraire);

  const [paysDepartId, setPaysDepartId] = useState(editingItineraire?.paysDepartId ?? '');
  const [villeDepartId, setVilleDepartId] = useState(editingItineraire?.villeDepartId ?? '');
  const [paysArriveeId, setPaysArriveeId] = useState(editingItineraire?.paysArriveeId ?? '');
  const [villeArriveeId, setVilleArriveeId] = useState(editingItineraire?.villeArriveeId ?? '');
  const [libelle, setLibelle] = useState(editingItineraire?.libelle ?? '');
  const [statut, setStatut] = useState<'ACTIF' | 'INACTIF'>(editingItineraire?.statut ?? 'ACTIF');
  const [avecRetour, setAvecRetour] = useState(true);
  // Valeurs par défaut des lignes : durée de vol, escale (une seule) et durée d'escale
  const [dureeVol, setDureeVol] = useState(editingItineraire?.dureeVol ?? '');
  const [aeroportEscaleId, setAeroportEscaleId] = useState(editingItineraire?.aeroportEscaleId ?? '');
  const [dureeEscale, setDureeEscale] = useState(editingItineraire?.dureeEscale ?? '');
  const [changementAvion, setChangementAvion] = useState(!!editingItineraire?.changementAvion);
  const [aeroports, setAeroports] = useState<Aeroport[]>([]);
  useEffect(() => {
    listerAeroports({ statut: 'ACTIF' }).then(setAeroports).catch(() => setAeroports([]));
  }, []);
  const [error, setError] = useState<string | null>(null);

  const saving = creating || updating;

  // Chargements : une seule demande par ouverture (pas de boucle si la liste reste vide)
  const demande = useRef(false);
  useEffect(() => {
    if (demande.current) return;
    demande.current = true;
    // Toujours redemandé à l'ouverture : un pays ou une ville ajouté entre-temps apparaît sans recharger la page
    dispatch(fetchPays());
    if (editingItineraire) {
      dispatch(fetchVillesByPays(editingItineraire.paysDepartId));
      if (editingItineraire.paysArriveeId !== editingItineraire.paysDepartId) dispatch(fetchVillesByPays(editingItineraire.paysArriveeId));
    }
  }, [dispatch, editingItineraire]);

  const fermer = () => { if (!saving) onClose(); };
  useEscapeKey(true, fermer, !!auDessus);

  const paysTries = useMemo(() => [...paysList].sort((a, b) => a.pays.localeCompare(b.pays, 'fr')), [paysList]);
  const villesDepart = villesByPaysId[paysDepartId] ?? [];
  const villesArrivee = villesByPaysId[paysArriveeId] ?? [];
  const nomVilleDepart = villesDepart.find((v) => v.id === villeDepartId)?.ville;
  const nomVilleArrivee = villesArrivee.find((v) => v.id === villeArriveeId)?.ville;
  const libelleAuto = nomVilleDepart && nomVilleArrivee ? `${nomVilleDepart} - ${nomVilleArrivee}` : '';
  const villesModifiees = isEdit && (villeDepartId !== editingItineraire!.villeDepartId || villeArriveeId !== editingItineraire!.villeArriveeId);

  const choisirPays = (sens: 'depart' | 'arrivee', value: string) => {
    if (sens === 'depart') { setPaysDepartId(value); setVilleDepartId(''); }
    else { setPaysArriveeId(value); setVilleArriveeId(''); }
    setError(null);
    // Villes redemandées à chaque choix (la liste déjà connue reste affichée pendant ce temps)
    if (value) dispatch(fetchVillesByPays(value));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!villeDepartId || !villeArriveeId) { setError("Veuillez choisir une ville de départ et une ville d'arrivée."); return; }
    if (villeDepartId === villeArriveeId) { setError("Le départ et l'arrivée doivent être différents."); return; }

    if (dureeEscale && !aeroportEscaleId) { setError("Choisissez l'aéroport d'escale, ou effacez la durée d'escale."); return; }
    const base = {
      villeDepartId, villeArriveeId, libelle: libelle.trim() || undefined, statut,
      dureeVol: dureeVol || null, aeroportEscaleId: aeroportEscaleId || null, dureeEscale: aeroportEscaleId ? dureeEscale || null : null,
      changementAvion: !!aeroportEscaleId && changementAvion,
    };

    if (isEdit) {
      const res = await dispatch(updateItineraire({ id: editingItineraire!.id, ...base }));
      if (updateItineraire.fulfilled.match(res)) {
        toast.success('Itinéraire modifié');
        onSaved(); onClose();
      } else {
        // 409 si les villes changent alors que l'itinéraire est déjà utilisé par une ligne
        setError((res.payload as string) || "Erreur lors de la modification de l'itinéraire");
      }
      return;
    }

    const res = await dispatch(createItineraire({ ...base, avecRetour }));
    if (createItineraire.fulfilled.match(res)) {
      const cree = res.payload;
      if (avecRetour && cree.retour) toast.success(`Aller ${cree.code} et retour ${cree.retour.code} créés`);
      else if (avecRetour) toast.success(`Aller ${cree.code ?? ''} créé — le retour existait déjà`);
      else toast.success(`Itinéraire ${cree.code ?? ''} créé`);
      onSaved(cree); onClose();
    } else {
      // 409 doublon (« L'itinéraire "A → B" existe déjà (IT-n) »), 400 départ = arrivée
      setError((res.payload as string) || "Erreur lors de la création de l'itinéraire");
    }
  };

  const selectVille = (value: string, onChange: (v: string) => void, paysId: string, villes: { id: string; ville: string }[]) => (
    <select value={value} onChange={(e) => { onChange(e.target.value); setError(null); }} className={champCls} disabled={!paysId} required>
      <option value="">{!paysId ? "Choisir d'abord le pays" : villesLoading && villes.length === 0 ? 'Chargement…' : '— Sélectionner —'}</option>
      {villes.map((v) => <option key={v.id} value={v.id}>{v.ville}</option>)}
    </select>
  );
  // Aéroports de la ville choisie (proposés sur les lignes) + création rapide pour cette ville
  const aeroportsDeVille = (villeId: string, villeNom?: string) => {
    if (!villeId) return null;
    const liste = aeroports.filter((a) => a.villeId === villeId);
    return (
      <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1">
        <span className={`text-2xs ${liste.length ? 'text-slate-500' : 'text-amber-700'}`}>
          {liste.length ? `Aéroports : ${liste.map((a) => a.code).join(', ')}` : 'Aucun aéroport pour cette ville'}
        </span>
        <NouvelAeroportRapide villeId={villeId} villeNom={villeNom} libelle="+ Aéroport" className="basis-full sm:basis-auto"
          onCree={(a) => setAeroports((l) => [...l, a])} />
      </div>
    );
  };
  const selectPays = (value: string, sens: 'depart' | 'arrivee') => (
    <select value={value} onChange={(e) => choisirPays(sens, e.target.value)} className={champCls} required>
      <option value="">{paysLoading && paysList.length === 0 ? 'Chargement…' : '— Sélectionner —'}</option>
      {paysTries.map((p) => <option key={p.id} value={p.id}>{p.pays}</option>)}
    </select>
  );

  return (
    <div className={`fixed inset-0 ${auDessus ? 'z-[10000]' : 'z-50'} flex items-center justify-center bg-slate-900/40 p-4`} onClick={fermer}>
      <div className="flex max-h-[90vh] w-full max-w-lg flex-col overflow-hidden rounded-xl bg-white shadow-xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              {isEdit ? `Modifier l'itinéraire ${editingItineraire!.code}` : 'Nouvel itinéraire'}
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              {isEdit ? "Les villes ne peuvent plus changer si l'itinéraire est utilisé par une ligne : désactivez-le et créez-en un autre."
                : 'Trajet proposé dans la saisie des lignes (pays et villes créés par Odoo).'}
            </p>
          </div>
          <button type="button" onClick={fermer} aria-label="Fermer"
            className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-800">
            <FiX size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex min-h-0 flex-col">
          <div className="min-h-0 space-y-4 overflow-y-auto px-5 py-4">
            {error && <div className="rounded-lg border border-red-100 bg-red-50 px-3 py-2.5 text-tableau text-red-700">{error}</div>}

            <div>
              <p className="mb-2 text-2xs font-semibold uppercase tracking-wide text-slate-400">Départ</p>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs text-slate-500">Pays <span className="text-red-500">*</span></label>
                  {selectPays(paysDepartId, 'depart')}
                </div>
                <div>
                  <label className="mb-1 block text-xs text-slate-500">Ville <span className="text-red-500">*</span></label>
                  {selectVille(villeDepartId, setVilleDepartId, paysDepartId, villesDepart)}
                </div>
              </div>
              {aeroportsDeVille(villeDepartId, nomVilleDepart)}
            </div>

            <div>
              <p className="mb-2 text-2xs font-semibold uppercase tracking-wide text-slate-400">Arrivée</p>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs text-slate-500">Pays <span className="text-red-500">*</span></label>
                  {selectPays(paysArriveeId, 'arrivee')}
                </div>
                <div>
                  <label className="mb-1 block text-xs text-slate-500">Ville <span className="text-red-500">*</span></label>
                  {selectVille(villeArriveeId, setVilleArriveeId, paysArriveeId, villesArrivee)}
                </div>
              </div>
              {aeroportsDeVille(villeArriveeId, nomVilleArrivee)}
              {villeDepartId && villeDepartId === villeArriveeId && (
                <p className="mt-1 text-2xs text-amber-700">Le départ et l'arrivée doivent être différents.</p>
              )}
              {villesModifiees && (
                <p className="mt-1 text-2xs text-amber-700">Changement de villes : refusé si l'itinéraire est déjà utilisé par une ligne.</p>
              )}
            </div>

            <div className="space-y-3 border-t border-slate-100 pt-4">
              <div>
                <p className="text-2xs font-semibold uppercase tracking-wide text-slate-400">Vol par défaut <span className="normal-case font-normal tracking-normal">(facultatif, modifiable sur chaque ligne)</span></p>
                <p className="mt-0.5 text-2xs text-slate-400">Les aéroports proposés sur la ligne sont ceux des villes de départ et d'arrivée (Paramètres › Aéroports).</p>
              </div>
              <div>
                <label className="mb-1 block text-xs text-slate-500">Durée de vol</label>
                <ChampDuree valeur={dureeVol} onChange={setDureeVol} />
              </div>
              <div className="grid grid-cols-[1fr_auto] items-end gap-3">
                <div>
                  <label className="mb-1 block text-xs text-slate-500">Aéroport d'escale</label>
                  <select value={aeroportEscaleId} onChange={(e) => { setAeroportEscaleId(e.target.value); if (!e.target.value) { setDureeEscale(''); setChangementAvion(false); } }} className={champCls}>
                    <option value="">Vol direct (pas d'escale)</option>
                    {editingItineraire?.aeroportEscale && !aeroports.some((a) => a.id === editingItineraire.aeroportEscale!.id) && (
                      <option value={editingItineraire.aeroportEscale.id}>{libelleAeroport(editingItineraire.aeroportEscale)}</option>
                    )}
                    {aeroports.map((a) => <option key={a.id} value={a.id}>{libelleAeroport(a)}{a.ville?.ville ? ` (${a.ville.ville})` : ''}</option>)}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs text-slate-500">Durée d'escale</label>
                  <ChampDuree valeur={dureeEscale} onChange={setDureeEscale} disabled={!aeroportEscaleId} />
                </div>
              </div>
              {aeroportEscaleId && (
                <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-700"
                  title="Proposé sur les lignes de cet itinéraire (l'avion du 2e tronçon se saisit sur la ligne)">
                  <input type="checkbox" checked={changementAvion} onChange={(e) => setChangementAvion(e.target.checked)}
                    className="h-3.5 w-3.5 rounded border-slate-300 text-slate-800" />
                  Changement d'avion à l'escale
                </label>
              )}
              {aeroports.length === 0 && (
                <p className="text-2xs text-amber-700">Aucun aéroport paramétré : créez-en un ci-dessous.</p>
              )}
              <NouvelAeroportRapide libelle="+ Nouvel aéroport d'escale"
                choixVille={{
                  pays: paysTries,
                  villesDuPays: (id) => villesByPaysId[id] ?? [],
                  chargerVilles: (id) => { dispatch(fetchVillesByPays(id)); },
                }}
                onCree={(a) => { setAeroports((l) => [...l, a]); setAeroportEscaleId(a.id); }} />
            </div>

            <div className="grid grid-cols-[1fr_140px] gap-3 border-t border-slate-100 pt-4">
              <div>
                <label className="mb-1 block text-xs text-slate-500">Libellé <span className="text-slate-400">(facultatif)</span></label>
                <input type="text" value={libelle} onChange={(e) => setLibelle(e.target.value)}
                  placeholder={libelleAuto || 'Ex. : Antananarivo - Paris'} className={champCls} />
                {!libelle.trim() && libelleAuto && <p className="mt-1 text-2xs text-slate-400">Sera enregistré : « {libelleAuto} »</p>}
              </div>
              <div>
                <label className="mb-1 block text-xs text-slate-500">Statut</label>
                <select value={statut} onChange={(e) => setStatut(e.target.value as 'ACTIF' | 'INACTIF')} className={champCls}>
                  <option value="ACTIF">Actif</option>
                  <option value="INACTIF">Inactif</option>
                </select>
              </div>
            </div>

            {!isEdit && (
              <label className="flex cursor-pointer items-start gap-3 rounded-lg bg-slate-50 px-3 py-2.5 ring-1 ring-inset ring-slate-200">
                <input type="checkbox" checked={avecRetour} onChange={(e) => setAvecRetour(e.target.checked)} className="mt-0.5 accent-slate-900" />
                <span className="text-tableau text-slate-700">
                  Créer aussi le retour
                  <span className="block text-xs text-slate-500">
                    {libelleAuto ? `« ${nomVilleArrivee} - ${nomVilleDepart} »` : 'Ville d\'arrivée → ville de départ'}, ignoré s'il existe déjà. Même durée de vol et même escale.
                  </span>
                </span>
              </label>
            )}
          </div>

          <div className="flex justify-end gap-2 border-t border-slate-100 bg-slate-50 px-5 py-3">
            <button type="button" onClick={fermer} disabled={saving}
              className="h-9 rounded-lg border border-slate-200 bg-white px-4 text-xs font-medium text-slate-600 hover:bg-slate-50 disabled:opacity-50">
              Annuler
            </button>
            <button type="submit" disabled={saving}
              className="flex h-9 items-center gap-2 rounded-lg bg-slate-900 px-4 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-50">
              {saving && <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-white border-t-transparent" />}
              {isEdit ? 'Enregistrer' : avecRetour ? 'Créer aller et retour' : 'Créer'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export default function ItineraireModal({ isOpen, ...props }: ItineraireModalProps) {
  if (!isOpen) return null;
  return <ContenuItineraire key={props.editingItineraire?.id ?? 'nouveau'} {...props} />;
}
