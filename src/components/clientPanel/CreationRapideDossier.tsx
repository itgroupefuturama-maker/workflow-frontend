// Création rapide d'un dossier commun depuis le panneau Fiche client (PLAN_FICHE_CLIENT.md étape 6).
// L'agent coche le(s) module(s) ; le reste est prérempli :
//  • client facturé = le client affiché ;
//  • contact principal / WhatsApp = `dernierContact` (lot 1 §3), modifiables ;
//  • responsable par module = suggestion backend (même logique que DossierCommunForm.tsx).
// « Formulaire complet » ouvre DossierCommunForm avec les mêmes valeurs préremplies.
// Sans client (`client` null, bouton « Nouveau dossier sans client » sous la recherche) : le dossier est créé
// avec « Client à définir » ; le vrai client se choisit plus tard (au plus tard avant l'envoi à Odoo).
import { useState } from 'react';
import { useDispatch } from 'react-redux';
import { useNavigate } from 'react-router-dom';
import { FiLoader, FiCheckCircle, FiExternalLink, FiX } from 'react-icons/fi';
import type { AppDispatch } from '../../app/store';
import type { ClientFactureDetail } from '../../app/back_office/clientFacturesSlice';
import {
  createDossierCommun,
  resetCreateStatus,
  fetchDossierCommunById,
  setCurrentClientFactureId,
  type DossierCommun,
} from '../../app/front_office/dossierCommunSlice';
import { useModulesColabs } from '../../hooks/useModulesColabs';
import { toast } from '../Toast/toast';
import { closeClientPanel } from '../../app/front_office/clientPanelSlice';
import { creationBloqueeParCredit, type CreditEtat } from './credit/credit';
import AlerteCreditCreation from './credit/AlerteCreditCreation';

// Modules qui ont une page « dossier » ouvrable (clé = module.nom en minuscules, comme la Sidebar).
const MODULES_OUVRABLES = ['ticketing', 'attestation', 'hotel', 'visa', 'assurance'];

const champ = 'w-full rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-sm text-slate-800 outline-none focus:ring-2 focus:ring-slate-300';

export default function CreationRapideDossier({
  client, credit, onFermer,
}: {
  /** null : dossier sans client facturé (« Client à définir ») */
  client: ClientFactureDetail | null;
  /** Crédit Odoo du client (chargé par le panneau) : création refusée si la limite est dépassée */
  credit?: CreditEtat;
  onFermer: () => void;
}) {
  const dispatch = useDispatch<AppDispatch>();
  const navigate = useNavigate();
  const [colabs, setColabs] = useState<Record<string, string>>({}); // moduleId -> userId
  const [contactPrincipal, setContactPrincipal] = useState(client?.dernierContact?.contactPrincipal ?? '');
  const [whatsapp, setWhatsapp] = useState(client?.dernierContact?.whatsapp ?? '');
  const [description, setDescription] = useState('');
  const [creating, setCreating] = useState(false);
  // Dossier créé + modules cochés (noms en minuscules) pour proposer « Ouvrir … ».
  const [cree, setCree] = useState<{ dossier: DossierCommun; modules: string[] } | null>(null);

  const { modules, suggestionsChargees, responsableParDefaut, moi } = useModulesColabs(client?.id ?? null);

  const toggleModule = (moduleId: string) => {
    setColabs((prev) => {
      if (moduleId in prev) {
        const rest = { ...prev };
        delete rest[moduleId];
        return rest;
      }
      return { ...prev, [moduleId]: responsableParDefaut(moduleId) };
    });
  };

  const nbModules = Object.keys(colabs).length;
  const responsableManquant = Object.values(colabs).some((u) => !u);

  const reinitialiser = () => {
    setColabs({});
    setDescription('');
    setCree(null);
  };

  const bloqueParCredit = !!client && creationBloqueeParCredit(credit?.credit ?? null);

  const creer = async () => {
    if (nbModules === 0 || responsableManquant || creating || bloqueParCredit) return;
    setCreating(true);
    try {
      const dossier = await dispatch(
        createDossierCommun({
          clientFactureId: client?.id,
          contactPrincipal: contactPrincipal.trim() || undefined,
          whatsapp: whatsapp.trim() || undefined,
          description: description.trim() || undefined,
          colabs: Object.entries(colabs).map(([moduleId, userId]) => ({ moduleId, userId })),
        }),
      ).unwrap();
      dispatch(resetCreateStatus());
      toast.success(client ? `Dossier n° ${dossier.numero} créé pour ${client.libelle}.` : `Dossier n° ${dossier.numero} créé avec « Client à définir ».`);
      const nomsModules = modules
        .filter((m) => m.id in colabs)
        .map((m) => m.module.nom?.toLowerCase())
        .filter((nom): nom is string => !!nom && MODULES_OUVRABLES.includes(nom));
      setCree({ dossier, modules: nomsModules });
    } catch (err) {
      // Création tout ou rien côté backend : rien n'a été enregistré, l'agent peut réessayer.
      toast.error(typeof err === 'string' ? err : 'Impossible de créer le dossier.', 'Dossier non créé');
    } finally {
      setCreating(false);
    }
  };

  const ouvrirDossier = async (dossier: DossierCommun, moduleNom: string) => {
    try {
      // Le POST renvoie un dossier incomplet (sans clientfacture ni prestation par colab), et la
      // liste ne contient pas les dossiers dont l'agent n'est pas collaborateur : on charge le
      // dossier complet par son id.
      const complet = await dispatch(fetchDossierCommunById(dossier.id)).unwrap();
      dispatch(setCurrentClientFactureId(complet));
    } catch {
      toast.error("Impossible d'ouvrir le dossier.");
      return;
    }
    dispatch(closeClientPanel());
    navigate(`/dossiers-communs/${moduleNom}/pages`, { state: { targetTab: 'prospection' } });
  };

  const formulaireComplet = () => {
    dispatch(closeClientPanel());
    navigate('/dossiers-communs/nouveau', {
      state: client ? { clientFactureId: client.id, contactPrincipal, whatsapp } : { sansClient: true, contactPrincipal, whatsapp },
    });
  };

  // ── Dossier créé : proposer de l'ouvrir ──
  if (cree) {
    return (
      <div className="flex flex-col gap-2 rounded-lg border border-emerald-200 bg-emerald-50 p-3">
        <p className="flex items-center gap-2 text-sm font-semibold text-emerald-800">
          <FiCheckCircle size={15} /> Dossier n° {cree.dossier.numero} créé
        </p>
        <div className="flex flex-wrap gap-1.5">
          {cree.modules.map((nom) => (
            <button
              key={nom}
              onClick={() => ouvrirDossier(cree.dossier, nom)}
              className="flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-emerald-800 bg-white border border-emerald-200 hover:bg-emerald-100 rounded-md capitalize"
            >
              <FiExternalLink size={11} /> Ouvrir {nom}
            </button>
          ))}
        </div>
        <div className="flex justify-between">
          <button onClick={reinitialiser} className="text-xs font-medium text-emerald-700 underline">
            Créer un autre dossier
          </button>
          <button onClick={() => { reinitialiser(); onFermer(); }} className="text-xs text-emerald-700">
            Fermer
          </button>
        </div>
      </div>
    );
  }

  // ── Formulaire rapide ──
  return (
    <div className="flex flex-col gap-3 rounded-lg border border-slate-300 bg-white p-3 shadow-sm">
      <div className="flex items-center justify-between">
        <p className="text-sm font-semibold text-slate-800">{client ? 'Nouveau dossier' : 'Nouveau dossier sans client'}</p>
        <button
          onClick={() => { reinitialiser(); onFermer(); }}
          className="p-1 text-slate-400 hover:text-slate-700"
          aria-label="Annuler la création"
        >
          <FiX size={14} />
        </button>
      </div>

      {client && credit && <AlerteCreditCreation etat={credit} compact />}
      {!client && (
        <p className="rounded-md border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-xs text-amber-800">
          Client facturé : « Client à définir ». Le vrai client sera demandé au plus tard à l’envoi à Odoo.
        </p>
      )}

      {client?.statut === 'INACTIF' && (
        <p className="text-xs rounded-md bg-amber-50 border border-amber-200 text-amber-800 px-2.5 py-1.5">
          Ce client est inactif.
        </p>
      )}

      {/* Modules */}
      <div className="flex flex-col gap-1.5">
        <p className="text-2xs font-medium uppercase tracking-wide text-slate-500">Modules *</p>
        {modules.length === 0 && <p className="text-xs text-slate-400 italic">Aucun module actif.</p>}
        {modules.map((m) => {
          const actif = m.id in colabs;
          return (
            <div key={m.id} className={`rounded-md border px-2.5 py-1.5 ${actif ? 'border-slate-400 bg-slate-50' : 'border-slate-200'}`}>
              <label className="flex items-center gap-2 text-sm text-slate-700 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={actif}
                  onChange={() => toggleModule(m.id)}
                  disabled={!suggestionsChargees && !actif}
                />
                <span className="capitalize">{m.module.nom}</span>
                {!suggestionsChargees && <FiLoader className="animate-spin text-slate-300" size={11} />}
              </label>
              {actif && (
                <select
                  value={colabs[m.id]}
                  onChange={(e) => setColabs((prev) => ({ ...prev, [m.id]: e.target.value }))}
                  aria-label={`Responsable ${m.module.nom}`}
                  className={`${champ} mt-1.5 text-xs`}
                >
                  {!colabs[m.id] && <option value="">— Choisir un responsable —</option>}
                  {m.users.map((u) => (
                    <option key={u.userId} value={u.userId}>{u.prenom} {u.nom}{u.userId === moi ? ' (vous)' : ''}</option>
                  ))}
                </select>
              )}
            </div>
          );
        })}
      </div>

      {/* Contact (prérempli depuis le dernier dossier) */}
      <div className="flex flex-col gap-1.5">
        <p className="text-2xs font-medium uppercase tracking-wide text-slate-500">
          Contact {client?.dernierContact && <span className="normal-case font-normal tracking-normal">(du dossier n° {client.dernierContact.numeroDossier})</span>}
        </p>
        <input value={contactPrincipal} onChange={(e) => setContactPrincipal(e.target.value)} placeholder="Contact principal" aria-label="Contact principal" className={champ} />
        <input value={whatsapp} onChange={(e) => setWhatsapp(e.target.value)} placeholder="WhatsApp" aria-label="WhatsApp" className={champ} />
        <input value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Description (optionnel)" aria-label="Description" className={champ} />
      </div>

      <div className="flex items-center justify-between gap-2">
        <button onClick={formulaireComplet} className="text-xs font-medium text-slate-500 hover:text-slate-800 underline">
          Formulaire complet
        </button>
        <button
          onClick={creer}
          disabled={nbModules === 0 || responsableManquant || creating || bloqueParCredit}
          title={bloqueParCredit ? 'Limite de crédit atteinte : création impossible' : undefined}
          className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-md disabled:opacity-40"
        >
          {creating && <FiLoader className="animate-spin" size={12} />}
          Créer le dossier
        </button>
      </div>
    </div>
  );
}
