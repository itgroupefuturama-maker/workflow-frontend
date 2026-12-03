// Création d'une note depuis le module Notes clients, en 3 étapes :
//  1. choisir le client de départ : un client facturé OU un bénéficiaire ;
//  2. cocher les clients à lier ;
//  3. saisir la note.
// Règle backend (FRONTEND_PROMPT_NOTES_BENEFICIAIRE_DIRECT.md §3) :
//  • cas A : 0 ou 1 facturé + N de SES bénéficiaires  → départ « Client facturé » ;
//  • cas B : 1 bénéficiaire + N de SES facturés         → départ « Bénéficiaire » ;
//  • un client inactif ne peut pas être lié (400 CLIENT_INACTIF) → case désactivée.
// Le backend renvoie un `message` lisible en cas de refus : on l'affiche tel quel.
import { useEffect, useMemo, useState } from 'react';
import { FiX, FiLoader, FiArrowLeft } from 'react-icons/fi';
import axiosInstance from '../../../../service/Axios';
import type { ClientFactureDetail } from '../../../../app/back_office/clientFacturesSlice';
import ClientSearch, { ChoixTypeRecherche, type ClientTrouve } from '../../../../components/clientPanel/ClientSearch';
import NoteForm from '../../../../components/clientPanel/notes/NoteForm';
import TypeClientBadge from '../../../../components/ui/TypeClientBadge';
import { toast } from '../../../../components/Toast/toast';
import { messageErreur, type ClientType, type NoteInput } from '../../../../components/clientPanel/notes/clientNotes';
import { useEscapeKey } from '../../../../hooks/useEscapeKey';

type Cible = { clientType: ClientType; clientId: string };
type Candidat = Cible & { libelle: string; code: string; type?: string | null; sous: string; inactif: boolean };

const cle = (c: Cible) => `${c.clientType}:${c.clientId}`;
const estInactif = (statut?: string | null) => statut === 'INACTIF';

export default function NouvelleNoteModal({ onClose, onCreee }: { onClose: () => void; onCreee: () => void }) {
  useEscapeKey(true, onClose);
  const [depart, setDepart] = useState<ClientType>('FACTURE');
  const [factureId, setFactureId] = useState<string | null>(null);
  /** Clients proposés à l'étape 2 ; le 1er est le client de départ. null = pas encore choisi / en chargement. */
  const [candidats, setCandidats] = useState<Candidat[] | null>(null);
  const [erreurClient, setErreurClient] = useState<string | null>(null);
  const [coches, setCoches] = useState<Set<string>>(new Set());

  const choisi = factureId !== null || candidats !== null;

  // Départ « Client facturé » : charge le facturé avec ses bénéficiaires.
  useEffect(() => {
    if (!factureId) return;
    let cancelled = false;
    axiosInstance
      .get(`/client-factures/${factureId}`)
      .then((res) => {
        if (cancelled) return;
        if (!res.data.success) throw new Error();
        const f = res.data.data as ClientFactureDetail;
        setCandidats([
          { clientType: 'FACTURE', clientId: f.id, libelle: f.libelle, code: f.code, type: f.typeClient, sous: 'Client facturé', inactif: estInactif(f.statut) },
          ...(f.beneficiaires ?? []).map(({ clientBeneficiaire: b }) => ({
            clientType: 'BENEFICIAIRE' as const, clientId: b.id, libelle: b.libelle, code: b.code, type: b.typeClient,
            sous: 'Bénéficiaire', inactif: estInactif(b.statut),
          })),
        ]);
        setCoches(new Set([cle({ clientType: 'FACTURE', clientId: f.id })]));
      })
      .catch((err) => { if (!cancelled) setErreurClient(messageErreur(err, 'Client introuvable')); });
    return () => { cancelled = true; };
  }, [factureId]);

  // Départ « Bénéficiaire » : ses facturés sont déjà dans le résultat de recherche.
  const choisirBeneficiaire = (b: ClientTrouve) => {
    setCandidats([
      { clientType: 'BENEFICIAIRE', clientId: b.id, libelle: b.libelle, code: b.code, type: b.typeClient, sous: 'Bénéficiaire', inactif: estInactif(b.statut) },
      ...(b.factures ?? []).map(({ clientFacture: f }) => ({
        clientType: 'FACTURE' as const, clientId: f.id, libelle: f.libelle, code: f.code, type: f.typeClient,
        sous: 'Client facturé', inactif: estInactif(f.statut),
      })),
    ]);
    setCoches(new Set([cle({ clientType: 'BENEFICIAIRE', clientId: b.id })]));
  };

  const changerClient = () => {
    setFactureId(null);
    setCandidats(null);
    setErreurClient(null);
    setCoches(new Set());
  };

  const basculer = (c: Candidat) => {
    if (c.inactif) return;
    setCoches((prev) => {
      const next = new Set(prev);
      const k = cle(c);
      if (next.has(k)) next.delete(k); else next.add(k);
      return next;
    });
  };

  // Cas B : plusieurs facturés sans le bénéficiaire = refusé par le backend (FACTURES_SANS_BENEFICIAIRE).
  const erreurSelection = useMemo(() => {
    if (coches.size === 0) return 'Cochez au moins un client.';
    const facturesCoches = [...coches].filter((k) => k.startsWith('FACTURE:')).length;
    const benefCoches = coches.size - facturesCoches;
    if (facturesCoches > 1 && benefCoches === 0) return 'Avec plusieurs clients facturés, gardez le bénéficiaire coché.';
    return null;
  }, [coches]);

  const creer = async (input: NoteInput) => {
    const liens = [...coches].map((k) => {
      const [clientType, clientId] = k.split(':');
      return { clientType: clientType as ClientType, clientId };
    });
    try {
      const res = await axiosInstance.post('/client-notes', { ...input, liens });
      if (!res.data.success) throw { response: { data: { message: res.data.message } } };
      toast.success('Note créée');
      onCreee();
    } catch (err) {
      toast.error(messageErreur(err, "La note n'a pas pu être créée"));
    }
  };

  const autres = candidats?.slice(1) ?? [];

  return (
    <div className="fixed inset-0 z-[120] flex items-center justify-center bg-slate-900/50 p-4" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Nouvelle note client"
        className="flex max-h-[90vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2 border-b border-slate-100 px-5 py-3.5">
          {choisi && (
            <button onClick={changerClient} className="-ml-1.5 rounded-lg p-1.5 text-slate-500 hover:bg-slate-100" aria-label="Changer de client">
              <FiArrowLeft size={16} />
            </button>
          )}
          <h2 className="flex-1 text-sm font-bold text-slate-900">Nouvelle note client</h2>
          <button onClick={onClose} className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100" aria-label="Fermer">
            <FiX size={16} />
          </button>
        </div>

        <div className="flex flex-col gap-4 overflow-y-auto px-5 py-4">
          {!choisi ? (
            <>
              <div className="flex flex-col gap-2">
                <p className="text-xs text-slate-500">1. Choisissez le client concerné.</p>
                <ChoixTypeRecherche valeur={depart} onChange={setDepart} />
              </div>
              <ClientSearch
                key={depart}
                type={depart}
                actifsSeulement
                onSelect={(id, c) => (depart === 'FACTURE' ? setFactureId(id) : choisirBeneficiaire(c))}
              />
            </>
          ) : erreurClient ? (
            <p className="py-6 text-center text-sm text-red-500">{erreurClient}</p>
          ) : !candidats ? (
            <p className="flex items-center justify-center gap-2 py-6 text-sm text-slate-400"><FiLoader className="animate-spin" /> Chargement du client…</p>
          ) : (
            <>
              <div>
                <p className="mb-2 text-xs text-slate-500">2. Cochez les clients concernés par la note.</p>
                <ul className="flex max-h-48 flex-col divide-y divide-slate-100 overflow-y-auto rounded-lg border border-slate-200">
                  {candidats.map((c) => (
                    <li key={cle(c)}>
                      <label
                        className={`flex items-center gap-2.5 px-3 py-2 ${c.inactif ? 'cursor-not-allowed opacity-50' : 'cursor-pointer hover:bg-slate-50'}`}
                        title={c.inactif ? 'Client inactif : impossible de lui ajouter une note' : undefined}
                      >
                        <input type="checkbox" checked={coches.has(cle(c))} disabled={c.inactif} onChange={() => basculer(c)} />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm text-slate-800">{c.libelle}</span>
                          <span className="block text-2xs text-slate-400">
                            {c.sous} · <span className="font-mono">{c.code}</span>
                            {c.inactif && <span className="ml-1.5 text-red-400">inactif</span>}
                          </span>
                        </span>
                        <TypeClientBadge type={c.type} />
                      </label>
                    </li>
                  ))}
                </ul>
                {autres.length === 0 && (
                  <p className="mt-1.5 text-2xs text-slate-400">
                    {candidats[0].clientType === 'BENEFICIAIRE' ? 'Ce bénéficiaire n’est rattaché à aucun client facturé.' : 'Ce client facturé n’a aucun bénéficiaire.'}
                  </p>
                )}
                {erreurSelection && <p className="mt-1.5 text-2xs text-red-500">{erreurSelection}</p>}
              </div>
              <div>
                <p className="mb-2 text-xs text-slate-500">3. Rédigez la note.</p>
                <NoteForm
                  onCancel={onClose}
                  onSubmit={async (input) => { if (!erreurSelection) await creer(input); }}
                />
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
