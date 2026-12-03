// Ajout / modification d'un article de package — FRONTEND_PROMPT_PACKAGE_BILLET_LOT1.md §3
// Un formulaire par type, choisi AVANT l'ouverture (boutons « + Billet », « + Service », « + Prix total ») :
// aucun champ n'est partagé entre les types. Le libellé est déduit (rôle, service) et reste modifiable.
import { useEffect, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { FiChevronDown, FiX } from 'react-icons/fi';
import type { AppDispatch, RootState } from '../../../../../app/store';
import {
  addPackageArticle,
  updatePackageArticle,
  CLASSES_VOL,
  TYPES_PASSAGER,
  type ArticlePayload,
  type Package,
  type PackageArticle,
} from '../../../../../app/front_office/parametre_ticketing/packageSlice';
import { fetchServicesByType } from '../../../../../app/front_office/parametre_ticketing/serviceSpecifiqueSlice';
import { fetchQualites } from '../../../../../app/front_office/parametre_ticketing/qualiteSlice';
import type { TypeArticlePackage } from '../../../../../app/front_office/packageTypes';
import { useEscapeKey } from '../../../../../hooks/useEscapeKey';
import { toast } from '../../../../../components/Toast/toast';
import { CLASSE_LABEL, PASSAGER_LABEL } from './packageLibelles';

const champCls =
  'h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-800 outline-none placeholder:text-slate-300 focus:ring-2 focus:ring-slate-200';
const labelCls = 'mb-1 block text-xs font-medium text-slate-600';
const aideCls = 'mt-1 text-2xs text-slate-400';

const TITRE: Record<TypeArticlePackage, { nouveau: string; aide: string }> = {
  BILLET: {
    nouveau: 'Ajouter un billet',
    aide: 'Une personne qui voyage (patient, médecin, accompagnateur…). Elle aura sa propre ligne billet, réservée et émise comme une ligne normale.',
  },
  SERVICE: {
    nouveau: 'Ajouter un service',
    aide: 'Un élément facturé sans vol ni passager : civière, oxygène, assistance…',
  },
  TOTAL: {
    nouveau: 'Ajouter un prix total',
    aide: "Permet de vendre le package à un prix global. Quand l'agent le remplit, les prix de vente des autres articles deviennent facultatifs (ils restent enregistrés pour le suivi).",
  },
};

interface Props {
  pkg: Package;
  /** Type de l'article : celui de l'article modifié, ou celui du bouton cliqué */
  type: TypeArticlePackage;
  editing: PackageArticle | null;
  onClose: () => void;
}

/** À monter seulement quand la modale est ouverte : l'état part de l'article édité */
export default function PackageArticleModal({ pkg, type, editing, onClose }: Props) {
  const dispatch = useDispatch<AppDispatch>();
  const services = useSelector((s: RootState) => s.serviceSpecifique.itemsByType.TICKET);
  const qualites = useSelector((s: RootState) => s.qualite.items);

  const [role, setRole] = useState(editing?.role ?? '');
  const [qualiteAttendueId, setQualiteAttendueId] = useState(editing?.qualiteAttendueId ?? '');
  const [classe, setClasse] = useState(editing?.classeParDefaut ?? '');
  const [typePassager, setTypePassager] = useState(editing?.typePassagerParDefaut ?? '');
  const [serviceSpecifiqueId, setServiceSpecifiqueId] = useState(editing?.serviceSpecifiqueId ?? '');
  const [nombre, setNombre] = useState(String(editing?.quantiteParDefaut ?? 1));
  // Libellé : déduit tant que l'agent ne l'a pas modifié lui-même
  const [libelle, setLibelle] = useState(editing?.libelle ?? (type === 'TOTAL' ? 'Prix total' : ''));
  const [libelleManuel, setLibelleManuel] = useState(!!editing);
  const [options, setOptions] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (type === 'SERVICE' && services.length === 0) dispatch(fetchServicesByType('TICKET'));
    if (type === 'BILLET' && qualites.length === 0) dispatch(fetchQualites());
    // Chargement unique à l'ouverture
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dispatch]);

  const fermer = () => { if (!saving) onClose(); };
  useEscapeKey(true, fermer);

  // Qualités actives + la qualité actuelle même désactivée (elle reste acceptée sur l'article)
  const qualitesProposees = qualites.filter((q) => q.actif || q.id === editing?.qualiteAttendueId);

  const majRole = (v: string) => {
    setRole(v);
    if (!libelleManuel) setLibelle(v.trim() ? `Billet ${v.trim().toLowerCase()}` : '');
  };
  const majService = (id: string) => {
    setServiceSpecifiqueId(id);
    const s = services.find((x) => x.id === id);
    if (!libelleManuel) setLibelle(s?.libelle ?? '');
  };

  const construirePayload = (): ArticlePayload | null => {
    const n = Number(nombre);
    if (type === 'BILLET' && !role.trim()) { setError('Indiquez qui voyage (ex. Médecin).'); return null; }
    if (type === 'SERVICE' && !libelle.trim()) { setError('Choisissez un service ou saisissez son nom.'); return null; }
    if (!libelle.trim()) { setError('Le nom affiché est obligatoire.'); return null; }
    if (!Number.isInteger(n) || n < 1) { setError('Le nombre doit être un entier supérieur ou égal à 1.'); return null; }
    const base: ArticlePayload = { type, libelle: libelle.trim(), quantiteParDefaut: type === 'TOTAL' ? 1 : n };
    if (type === 'BILLET') {
      return {
        ...base,
        role: role.trim(),
        qualiteAttendueId: qualiteAttendueId || null,
        typePassagerParDefaut: typePassager || null,
        classeParDefaut: classe || null,
      };
    }
    if (type === 'SERVICE') return { ...base, serviceSpecifiqueId: serviceSpecifiqueId || null };
    return base;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const payload = construirePayload();
    if (!payload) return;
    setSaving(true);
    const res = editing
      ? await dispatch(updatePackageArticle({ packageId: pkg.id, articleId: editing.id, article: payload }))
      : await dispatch(addPackageArticle({ packageId: pkg.id, article: payload }));
    setSaving(false);
    if (addPackageArticle.fulfilled.match(res) || updatePackageArticle.fulfilled.match(res)) {
      toast.success(editing ? 'Article modifié' : 'Article ajouté');
      onClose();
    } else {
      setError((res.payload as string) || "Erreur lors de l'enregistrement de l'article");
    }
  };

  const champNomAffiche = (
    <div>
      <label htmlFor="art-libelle" className={labelCls}>Nom affiché</label>
      <input id="art-libelle" type="text" value={libelle}
        onChange={(e) => { setLibelle(e.target.value); setLibelleManuel(true); }}
        className={champCls} placeholder={type === 'BILLET' ? 'Billet médecin' : type === 'SERVICE' ? 'Oxygène' : 'Prix total'} />
      <p className={aideCls}>Nom vu dans le dossier, le devis et la facture.{!libelleManuel && type !== 'TOTAL' ? ' Rempli automatiquement.' : ''}</p>
    </div>
  );

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4" onClick={fermer}>
      <div className="flex max-h-[90vh] w-full max-w-lg flex-col overflow-hidden rounded-xl bg-white shadow-xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-start justify-between gap-3 border-b border-slate-200 px-5 py-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">{editing ? `Modifier « ${editing.libelle} »` : TITRE[type].nouveau}</h2>
            <p className="mt-1 text-xs text-slate-500">{TITRE[type].aide}</p>
          </div>
          <button type="button" onClick={fermer} aria-label="Fermer" className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-800">
            <FiX size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex min-h-0 flex-col">
          <div className="min-h-0 space-y-4 overflow-y-auto px-5 py-4">
            {error && <div className="rounded-lg border border-red-100 bg-red-50 px-3 py-2.5 text-tableau text-red-700">{error}</div>}

            {type === 'BILLET' && (
              <>
                <div>
                  <label htmlFor="art-role" className={labelCls}>Qui voyage ? <span className="text-red-500">*</span></label>
                  <input id="art-role" type="text" value={role} onChange={(e) => majRole(e.target.value)} autoFocus
                    className={champCls} placeholder="Patient, Médecin, Accompagnateur…" />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="art-qualite" className={labelCls}>Personnes à proposer</label>
                    <select id="art-qualite" value={qualiteAttendueId} onChange={(e) => setQualiteAttendueId(e.target.value)} className={champCls}>
                      <option value="">Tout le monde</option>
                      {qualitesProposees.map((q) => (
                        <option key={q.id} value={q.id}>{q.libelle}{q.actif ? '' : ' (inactive)'}</option>
                      ))}
                    </select>
                    <p className={aideCls}>À la réservation, ces personnes du client sont proposées en premier.</p>
                  </div>
                  <div>
                    <label htmlFor="art-classe" className={labelCls}>Classe</label>
                    <select id="art-classe" value={classe} onChange={(e) => setClasse(e.target.value)} className={champCls}>
                      <option value="">À choisir dans le dossier</option>
                      {CLASSES_VOL.map((c) => <option key={c} value={c}>{CLASSE_LABEL[c] ?? c}</option>)}
                    </select>
                  </div>
                </div>

                <button type="button" onClick={() => setOptions((o) => !o)} aria-expanded={options}
                  className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-slate-900">
                  <FiChevronDown size={14} className={`transition-transform ${options ? 'rotate-180' : ''}`} />
                  Plus d'options
                </button>
                {options && (
                  <div className="space-y-3 rounded-lg border border-slate-100 bg-slate-50 p-3">
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label htmlFor="art-nombre" className={labelCls}>Nombre de personnes</label>
                        <input id="art-nombre" type="number" min={1} step={1} value={nombre} onChange={(e) => setNombre(e.target.value)} className={champCls} />
                        <p className={aideCls}>Ex. 2 accompagnateurs sur la même ligne.</p>
                      </div>
                      <div>
                        <label htmlFor="art-pax" className={labelCls}>Type de passager</label>
                        <select id="art-pax" value={typePassager} onChange={(e) => setTypePassager(e.target.value)} className={champCls}>
                          <option value="">Adulte</option>
                          {TYPES_PASSAGER.filter((t) => t !== 'ADULTE').map((t) => <option key={t} value={t}>{PASSAGER_LABEL[t] ?? t}</option>)}
                        </select>
                      </div>
                    </div>
                    {champNomAffiche}
                  </div>
                )}
              </>
            )}

            {type === 'SERVICE' && (
              <>
                <div className="grid grid-cols-[1fr_130px] gap-3">
                  <div>
                    <label htmlFor="art-service" className={labelCls}>Service <span className="text-red-500">*</span></label>
                    <select id="art-service" value={serviceSpecifiqueId} onChange={(e) => majService(e.target.value)} className={champCls}>
                      <option value="">Autre (saisir le nom)</option>
                      {services.map((s) => <option key={s.id} value={s.id}>{s.libelle}</option>)}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="art-unites" className={labelCls}>Nombre d'unités</label>
                    <input id="art-unites" type="number" min={1} step={1} value={nombre} onChange={(e) => setNombre(e.target.value)} className={champCls} />
                  </div>
                </div>
                {champNomAffiche}
                <p className={aideCls}>Le nombre d'unités est proposé par défaut ; l'agent peut le changer dans le dossier. Le prix saisi est un prix par unité.</p>
              </>
            )}

            {type === 'TOTAL' && champNomAffiche}

            <p className="rounded-lg bg-slate-50 px-3 py-2 text-2xs text-slate-500">
              Les prix d'achat et de vente ne se mettent pas ici : l'agent les saisit dans chaque dossier, au moment d'appliquer le package.
            </p>
          </div>

          <div className="flex justify-end gap-2 border-t border-slate-200 px-5 py-3">
            <button type="button" onClick={fermer} disabled={saving}
              className="h-9 rounded-lg border border-slate-200 px-3 text-xs font-medium text-slate-600 hover:bg-slate-50 disabled:opacity-50">Annuler</button>
            <button type="submit" disabled={saving}
              className="h-9 rounded-lg bg-slate-900 px-4 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-50">
              {saving ? 'Enregistrement…' : editing ? 'Enregistrer' : 'Ajouter'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
