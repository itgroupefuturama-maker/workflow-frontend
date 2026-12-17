import { useEffect, useState } from 'react';
import { useDispatch } from 'react-redux';
import { FiX } from 'react-icons/fi';
import type { AppDispatch } from '../../app/store';
import { createServiceSpecifique, updateServiceSpecifique } from '../../app/front_office/parametre_ticketing/serviceSpecifiqueSlice';
import type { ServiceSpecifique, TypeService } from '../../app/front_office/parametre_ticketing/serviceSpecifiqueSlice';
import { useEscapeKey } from '../../hooks/useEscapeKey';

interface ServiceSpecifiqueModalProps {
  isOpen: boolean;
  onClose: () => void;
  typeService: TypeService;
  /**
   * Type créé (ticketing) : imposé par le tableau d'où la modal est ouverte
   * (« Nouveau service » → SERVICE, « Nouveau spécifique » → SPECIFIQUE). Il n'est plus modifiable dans la modal.
   */
  defaultType?: 'SERVICE' | 'SPECIFIQUE';
  /** Ouverte par-dessus une autre modal (saisie d'une ligne) */
  auDessus?: boolean;
  /** Libellé proposé (ex. texte cherché dans la liste) */
  libelleInitial?: string;
  /** Appelé avec le service créé */
  onCree?: (service: { id: string; libelle: string; type?: string | null }) => void;
  /** Modification d'un service existant (libellé, type, inclus par défaut) */
  service?: ServiceSpecifique | null;
}

const useAppDispatch = () => useDispatch<AppDispatch>();

const LIBELLE_TYPE = { SERVICE: 'Service', SPECIFIQUE: 'Spécifique' } as const;

export default function ServiceSpecifiqueModal({ isOpen, onClose, typeService, defaultType = 'SERVICE', auDessus, libelleInitial, onCree, service }: ServiceSpecifiqueModalProps) {
  const dispatch = useAppDispatch();
  const estModif = !!service;

  const [libelle, setLibelle] = useState(libelleInitial ?? '');
  const [type, setType] = useState<'SERVICE' | 'SPECIFIQUE'>(defaultType);
  // Compris dans tout billet : toujours affiché au client (2026-12-16_SERVICES_INCLUS_PAR_DEFAUT_REPONSE)
  const [inclus, setInclus] = useState(false);
  const [valeurDefaut, setValeurDefaut] = useState('');
  // À chaque ouverture : valeurs du service modifié, sinon vides
  useEffect(() => {
    if (!isOpen) return;
    setLibelle(service?.libelle ?? libelleInitial ?? '');
    setType((service?.type as 'SERVICE' | 'SPECIFIQUE' | null) ?? defaultType);
    setInclus(!!service?.inclusParDefaut);
    setValeurDefaut(service?.valeurParDefaut ?? '');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, service?.id]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fermer = () => {
    if (submitting) return;
    setLibelle('');
    setError(null);
    onClose();
  };

  useEscapeKey(isOpen, fermer, !!auDessus);

  if (!isOpen) return null;

  const estHotel = typeService === 'HOTEL';
  const titre = estModif ? `Modifier « ${service!.libelle} »` : estHotel ? 'Nouveau service hôtel' : `Nouveau ${LIBELLE_TYPE[type].toLowerCase()}`;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!libelle.trim()) {
      setError('Le libellé est requis');
      return;
    }

    setSubmitting(true);
    setError(null);

    const valeur = valeurDefaut.trim();
    if (valeur.length > 40) { setSubmitting(false); setError('Valeur par défaut : 40 caractères au plus'); return; }

    if (estModif) {
      const res = await dispatch(updateServiceSpecifique({
        id: service!.id,
        libelle: libelle.trim(),
        ...(estHotel ? {} : { type, inclusParDefaut: inclus, valeurParDefaut: inclus ? valeur || null : null }),
      }));
      setSubmitting(false);
      if (updateServiceSpecifique.fulfilled.match(res)) onClose();
      else setError(res.payload as string);
      return;
    }

    const payload = estHotel
      ? { libelle: libelle.trim(), typeService }
      : { libelle: libelle.trim(), type, typeService, ...(inclus ? { inclusParDefaut: true, valeurParDefaut: valeur || null } : {}) };

    const resultAction = await dispatch(createServiceSpecifique(payload));

    setSubmitting(false);
    if (createServiceSpecifique.fulfilled.match(resultAction)) {
      setLibelle('');
      onCree?.(resultAction.payload);
      onClose();
    } else {
      setError(resultAction.payload as string);
    }
  };

  return (
    <div className={`fixed inset-0 ${auDessus ? 'z-[10000]' : 'z-50'} flex items-center justify-center bg-slate-900/40 p-4`} onClick={fermer}>
      <div className="w-full max-w-md overflow-hidden rounded-xl bg-white shadow-xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">{titre}</h2>
            {!estHotel && !estModif && (
              <p className="mt-0.5 text-xs text-slate-500">
                Ajouté au tableau « {type === 'SERVICE' ? 'Services' : 'Spécifiques'} ».
              </p>
            )}
          </div>
          <button type="button" onClick={fermer} aria-label="Fermer"
            className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-800">
            <FiX size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="space-y-4 px-5 py-4">
            {error && (
              <div className="rounded-lg border border-red-100 bg-red-50 px-3 py-2.5 text-tableau text-red-700">{error}</div>
            )}

            <div>
              <label className="mb-1 block text-xs text-slate-500">Libellé <span className="text-red-500">*</span></label>
              <input
                type="text"
                value={libelle}
                onChange={(e) => setLibelle(e.target.value)}
                autoFocus
                className="h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-800 outline-none placeholder:text-slate-300 focus:ring-2 focus:ring-slate-200"
                placeholder={estHotel ? 'Ex. : Parking, Petit-déjeuner…' : type === 'SERVICE' ? 'Ex. : Bagage cabine, Choix du siège…' : 'Ex. : Animal en cabine, Assistance PMR…'}
                required
              />
            </div>

            {!estHotel && (
              <div className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2.5 ring-1 ring-inset ring-slate-200">
                <span className="text-xs text-slate-500">Type</span>
                {estModif ? (
                  // Modification : reclasser un élément mal rangé (ex. « Xbag » créé comme spécifique)
                  <div className="flex gap-1">
                    {(['SERVICE', 'SPECIFIQUE'] as const).map((t) => (
                      <button key={t} type="button" onClick={() => setType(t)}
                        className={`rounded-full px-2.5 py-0.5 text-2xs font-medium ring-1 ring-inset ${type === t ? 'bg-slate-900 text-white ring-slate-900' : 'bg-white text-slate-600 ring-slate-200 hover:bg-slate-100'}`}>
                        {LIBELLE_TYPE[t]}
                      </button>
                    ))}
                  </div>
                ) : (
                  <span className="rounded-full bg-white px-2 py-0.5 text-2xs font-medium text-slate-700 ring-1 ring-inset ring-slate-200">
                    {LIBELLE_TYPE[type]}
                  </span>
                )}
              </div>
            )}

            {!estHotel && (
              <div className="rounded-lg px-3 py-2.5 ring-1 ring-inset ring-slate-200">
                <label className="flex cursor-pointer items-start gap-2">
                  <input type="checkbox" checked={inclus} onChange={(e) => setInclus(e.target.checked)}
                    className="mt-0.5 h-4 w-4 rounded border-slate-300 text-slate-900" />
                  <span>
                    <span className="block text-sm font-medium text-slate-800">Inclus dans tous les billets</span>
                    <span className="block text-2xs text-slate-500">Toujours affiché au client sur le devis (ex. bagage à main), coché d'office sur les nouvelles lignes.</span>
                  </span>
                </label>
                {inclus && (
                  <div className="mt-2 pl-6">
                    <label className="mb-1 block text-xs text-slate-500">Valeur par défaut <span className="text-slate-400">(facultatif)</span></label>
                    <input type="text" value={valeurDefaut} maxLength={40} onChange={(e) => setValeurDefaut(e.target.value)}
                      placeholder="Ex. : 7 kg, 1 pièce"
                      className="h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-800 outline-none placeholder:text-slate-300 focus:ring-2 focus:ring-slate-200" />
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="flex justify-end gap-2 border-t border-slate-100 bg-slate-50 px-5 py-3">
            <button type="button" onClick={fermer} disabled={submitting}
              className="h-9 rounded-lg border border-slate-200 bg-white px-4 text-xs font-medium text-slate-600 hover:bg-slate-50 disabled:opacity-50">
              Annuler
            </button>
            <button type="submit" disabled={submitting}
              className="flex h-9 items-center gap-2 rounded-lg bg-slate-900 px-4 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-50">
              {submitting && <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-white border-t-transparent" />}
              Enregistrer
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
