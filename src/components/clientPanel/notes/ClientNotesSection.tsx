// Section « Notes » d'un client (facturé ou bénéficiaire) — PLAN_FICHE_CLIENT.md étapes 3 et 5.
// Règles backend (lot 2 §1.1) :
//  • lire / créer / lier : tout agent ; modifier / supprimer / délier : auteur ou ADMIN → `peutModifier` ;
//  • on ne lie qu'entre un facturé et SES bénéficiaires → `candidats` fournis par le parent ;
//  • on ne peut pas délier le dernier client d'une note → proposer « Supprimer » à la place.
// Portée (FRONTEND_PROMPT_NOTES_CLIENTS_GLOBALES.md §5) : avec `module` (agent dans un dossier), seules
// les notes globales + celles de ce module sont chargées ; l'agent peut basculer sur « toutes ».
import { useState } from 'react';
import {
  FiPlus, FiEdit2, FiTrash2, FiLink, FiX, FiLoader, FiRefreshCw, FiStar,
} from 'react-icons/fi';
import ConfirmDialog from '../../ConfirmDialog';
import NoteForm from './NoteForm';
import PorteeBadge from './PorteeBadge';
import { toast } from '../../Toast/toast';
import {
  CATEGORIES, labelModule, messageErreur, noteInputDe, useClientNotes,
  type ClientNote, type ClientRef, type ClientType, type ModuleNote, type NoteCategorie,
} from './clientNotes';

const categorie = (c: NoteCategorie) => CATEGORIES.find((x) => x.value === c) ?? CATEGORIES[CATEGORIES.length - 1];

const nomAuteur = (a: ClientNote['auteur']) =>
  [a.prenom, a.nom].filter(Boolean).join(' ') || a.pseudo || a.email;

const formatDate = (iso: string) =>
  new Date(iso).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric' });

// ── Section ─────────────────────────────────────────────────────────────────
export default function ClientNotesSection({
  clientType, clientId, candidats, compact = false, module = null,
}: {
  clientType: ClientType;
  clientId: string;
  /** Clients auxquels on peut lier une note (facturé → ses bénéficiaires ; bénéficiaire → son facturé). */
  candidats: ClientRef[];
  /** Affichage réduit (dans la ligne dépliée d'un bénéficiaire). */
  compact?: boolean;
  /** Module du dossier ouvert : filtre les notes (globales + ce module). */
  module?: ModuleNote | null;
}) {
  const [voirToutes, setVoirToutes] = useState(false);
  const filtre = module && !voirToutes ? module : null;
  const { notes, loading, error, reload, create, update, remove, link, unlink } = useClientNotes(clientType, clientId, filtre);
  const [creation, setCreation] = useState(false);
  const [edition, setEdition] = useState<string | null>(null);
  const [liaison, setLiaison] = useState<string | null>(null);
  const [aSupprimer, setASupprimer] = useState<ClientNote | null>(null);
  const [busy, setBusy] = useState(false);

  // Exécute une action et affiche l'erreur du backend (403, 400, 409…) en toast.
  const action = async (fn: () => Promise<void>, succes?: string) => {
    setBusy(true);
    try {
      await fn();
      if (succes) toast.success(succes);
      return true;
    } catch (err) {
      toast.error(messageErreur(err, "L'action n'a pas pu être effectuée"));
      return false;
    } finally {
      setBusy(false);
    }
  };

  const supprimer = async () => {
    if (!aSupprimer) return;
    const ok = await action(() => remove(aSupprimer.id), 'Note supprimée');
    if (ok) setASupprimer(null);
  };

  const autresClients = aSupprimer ? aSupprimer.liens.length - 1 : 0;

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between">
        {!compact && (
          <h3 className="text-sm font-semibold text-slate-800">
            Notes {notes.length > 0 && `(${notes.length})`}
          </h3>
        )}
        <div className={`flex items-center gap-1 ${compact ? 'ml-auto' : ''}`}>
          {error && (
            <button onClick={reload} className="p-1 text-slate-400 hover:text-slate-700" title="Recharger les notes" aria-label="Recharger les notes">
              <FiRefreshCw size={12} />
            </button>
          )}
          {!creation && (
            <button
              onClick={() => { setCreation(true); setEdition(null); }}
              className="flex items-center gap-1 px-2 py-1 text-2xs font-semibold text-slate-700 bg-white border border-slate-200 hover:bg-slate-100 rounded-md"
            >
              <FiPlus size={12} /> Note
            </button>
          )}
        </div>
      </div>

      {module && (
        <p className="flex items-center gap-1 text-2xs text-slate-400">
          {filtre ? <>Notes globales + {labelModule(module)}</> : <>Toutes les notes, tous modules</>}
          <button onClick={() => setVoirToutes((v) => !v)} className="font-semibold text-slate-500 underline hover:text-slate-800">
            {filtre ? 'voir toutes' : `limiter à ${labelModule(module)}`}
          </button>
        </p>
      )}

      {creation && (
        <NoteForm
          moduleSuggere={module}
          onCancel={() => setCreation(false)}
          onSubmit={async (input) => {
            if (await action(() => create(input), 'Note ajoutée')) setCreation(false);
          }}
        />
      )}

      {loading && notes.length === 0 ? (
        <p className="text-xs text-slate-400 flex items-center gap-1.5 py-1"><FiLoader className="animate-spin" size={12} /> Chargement des notes…</p>
      ) : error && notes.length === 0 ? (
        <p className="text-xs text-red-400 py-1">{error}</p>
      ) : notes.length === 0 && !creation ? (
        <p className="text-xs text-slate-400 italic py-1">Aucune note pour ce client.</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {notes.map((n) => {
            const cat = categorie(n.categorie);
            const enEdition = edition === n.id;
            const nonLies = candidats.filter(
              (c) => !n.liens.some((l) => l.clientType === c.clientType && l.clientId === c.clientId),
            );

            if (enEdition) {
              return (
                <li key={n.id}>
                  <NoteForm
                    initial={noteInputDe(n)}
                    moduleSuggere={module}
                    onCancel={() => setEdition(null)}
                    onSubmit={async (input) => {
                      if (await action(() => update(n.id, input), 'Note modifiée')) setEdition(null);
                    }}
                  />
                </li>
              );
            }

            return (
              <li
                key={n.id}
                className={`rounded-lg border bg-white px-3 py-2 ${n.epinglee ? 'border-amber-300 ring-1 ring-amber-200' : 'border-slate-200'} ${n.categorie === 'ALERTE' ? 'border-l-4 border-l-red-400' : ''}`}
              >
                <div className="flex items-start gap-2">
                  <div className="flex-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {n.epinglee && <FiStar size={12} className="text-amber-500 fill-amber-400 shrink-0" aria-label="Épinglée" />}
                      <span className="text-sm font-semibold text-slate-800 break-words">{n.titre}</span>
                      <span className={`px-1.5 py-0.5 rounded-full border text-2xs font-bold uppercase ${cat.badge}`}>{cat.label}</span>
                      <PorteeBadge note={n} masquerGlobale />
                    </div>
                    <p className="mt-1 text-xs text-slate-600 whitespace-pre-wrap break-words">{n.contenu}</p>
                  </div>
                  {n.peutModifier && (
                    <div className="flex shrink-0 gap-0.5">
                      <button
                        onClick={() => action(() => update(n.id, { epinglee: !n.epinglee }))}
                        disabled={busy}
                        className="p-1 text-slate-400 hover:text-amber-500"
                        title={n.epinglee ? 'Désépingler' : 'Épingler'}
                        aria-label={n.epinglee ? 'Désépingler la note' : 'Épingler la note'}
                      >
                        <FiStar size={12} />
                      </button>
                      <button
                        onClick={() => { setEdition(n.id); setCreation(false); }}
                        className="p-1 text-slate-400 hover:text-slate-700"
                        title="Modifier"
                        aria-label="Modifier la note"
                      >
                        <FiEdit2 size={12} />
                      </button>
                      <button
                        onClick={() => setASupprimer(n)}
                        className="p-1 text-slate-400 hover:text-red-600"
                        title="Supprimer"
                        aria-label="Supprimer la note"
                      >
                        <FiTrash2 size={12} />
                      </button>
                    </div>
                  )}
                </div>

                {/* Clients liés */}
                <div className="mt-2 flex flex-wrap items-center gap-1">
                  {n.liens.map((l) => {
                    const estCeClient = l.clientType === clientType && l.clientId === clientId;
                    const peutDelier = n.peutModifier && n.liens.length > 1;
                    return (
                      <span
                        key={`${l.clientType}:${l.clientId}`}
                        className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-2xs ${estCeClient ? 'bg-slate-200 text-slate-700 font-semibold' : 'bg-slate-100 text-slate-500'}`}
                        title={`${l.clientType === 'FACTURE' ? 'Client facturé' : 'Bénéficiaire'} · ${l.code}`}
                      >
                        {l.libelle}
                        {peutDelier && (
                          <button
                            onClick={() => action(() => unlink(n.id, l), 'Note déliée')}
                            disabled={busy}
                            className="text-slate-400 hover:text-red-600"
                            aria-label={`Délier de ${l.libelle}`}
                            title="Délier de ce client"
                          >
                            <FiX size={10} />
                          </button>
                        )}
                      </span>
                    );
                  })}
                  {nonLies.length > 0 && (
                    liaison === n.id ? (
                      <select
                        autoFocus
                        defaultValue=""
                        disabled={busy}
                        onBlur={() => setLiaison(null)}
                        onChange={async (e) => {
                          const cible = nonLies.find((c) => `${c.clientType}:${c.clientId}` === e.target.value);
                          if (cible) await action(() => link(n.id, cible), `Note liée à ${cible.libelle}`);
                          setLiaison(null);
                        }}
                        aria-label="Lier à un autre client"
                        className="text-2xs border border-slate-200 rounded px-1 py-0.5 bg-white max-w-full"
                      >
                        <option value="" disabled>Lier à…</option>
                        {nonLies.map((c) => (
                          <option key={`${c.clientType}:${c.clientId}`} value={`${c.clientType}:${c.clientId}`}>
                            {c.libelle} ({c.code})
                          </option>
                        ))}
                      </select>
                    ) : (
                      <button
                        onClick={() => setLiaison(n.id)}
                        className="inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 text-2xs text-slate-500 hover:bg-slate-100 hover:text-slate-800"
                        title="Lier cette note à un autre client"
                      >
                        <FiLink size={10} /> Lier
                      </button>
                    )
                  )}
                </div>

                <p className="mt-1.5 text-2xs text-slate-400">
                  {nomAuteur(n.auteur)} · {formatDate(n.createdAt)}
                  {n.updatedAt !== n.createdAt && ` · modifiée le ${formatDate(n.updatedAt)}`}
                </p>
              </li>
            );
          })}
        </ul>
      )}

      <ConfirmDialog
        isOpen={!!aSupprimer}
        title="Supprimer la note"
        message={
          autresClients > 0
            ? `Cette note est aussi liée à ${autresClients} autre${autresClients > 1 ? 's' : ''} client${autresClients > 1 ? 's' : ''}. Elle sera supprimée pour tous.`
            : 'La note sera supprimée définitivement.'
        }
        confirmLabel="Supprimer"
        isLoading={busy}
        onConfirm={supprimer}
        onClose={() => setASupprimer(null)}
      />
    </div>
  );
}
