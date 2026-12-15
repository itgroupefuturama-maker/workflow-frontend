// Paramètre « Aéroports » (2026-12-10_ITINERAIRE_AEROPORTS_ESCALE_REPONSE.md §1) : saisi une fois, rattaché à sa ville,
// avec ses terminaux. Proposé sur les lignes dont l'itinéraire part de cette ville ou y arrive ; escale des itinéraires.
// Aéroport utilisé : code et ville figés, suppression refusée (le désactiver).
import { useCallback, useEffect, useMemo, useState, type FormEvent, type KeyboardEvent } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { FiEdit2, FiPlus, FiPower, FiTrash2, FiX } from 'react-icons/fi';
import { PlaneTakeoff } from 'lucide-react';
import type { AppDispatch, RootState } from '../../../../../../app/store';
import { fetchPays } from '../../../../../../app/front_office/parametre_ticketing/paysSlice';
import { fetchVillesByPays } from '../../../../../../app/front_office/parametre_ticketing/itineraireSlice';
import {
  creerAeroport, listerAeroports, messageAeroport, modifierAeroport, supprimerAeroport, type Aeroport,
} from '../../../../../../app/front_office/parametre_ticketing/aeroportApi';
import { ActionsLigne, BadgeStatut, BoutonAdmin, ChampAdmin, ModalAdmin, TableauAdmin, inputAdmin, type ColonneAdmin } from '../../../../../../components/admin';
import ConfirmDialog from '../../../../../../components/ConfirmDialog';
import { toast } from '../../../../../../components/Toast/toast';

/** Saisie des terminaux en étiquettes : Entrée ou virgule pour ajouter */
function ChampTerminaux({ valeur, onChange }: { valeur: string[]; onChange: (t: string[]) => void }) {
  const [saisie, setSaisie] = useState('');
  const ajouter = () => {
    const t = saisie.trim();
    if (!t) return;
    if (t.length > 10) { toast.warning('Un terminal fait 10 caractères au plus.'); return; }
    if (valeur.some((x) => x.toLowerCase() === t.toLowerCase())) { setSaisie(''); return; }
    onChange([...valeur, t]);
    setSaisie('');
  };
  const touche = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' || e.key === ',') { e.preventDefault(); ajouter(); }
    else if (e.key === 'Backspace' && !saisie && valeur.length) onChange(valeur.slice(0, -1));
  };
  return (
    <div className={`${inputAdmin} flex h-auto min-h-10 flex-wrap items-center gap-1.5 py-1.5`}>
      {valeur.map((t) => (
        <span key={t} className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-700">
          T{t}
          <button type="button" onClick={() => onChange(valeur.filter((x) => x !== t))} aria-label={`Retirer le terminal ${t}`}
            className="text-slate-400 hover:text-slate-800"><FiX size={11} /></button>
        </span>
      ))}
      <input value={saisie} onChange={(e) => setSaisie(e.target.value)} onKeyDown={touche} onBlur={ajouter}
        placeholder={valeur.length ? '' : 'Ex. 1, 2E, 3 (Entrée pour ajouter)'}
        className="min-w-[8rem] flex-1 border-0 bg-transparent p-0 text-sm outline-none focus:ring-0" />
    </div>
  );
}

type Formulaire = { id: string | null; code: string; nom: string; paysId: string; villeId: string; terminaux: string[] };
const VIDE: Formulaire = { id: null, code: '', nom: '', paysId: '', villeId: '', terminaux: [] };

export default function AeroportListe() {
  const dispatch = useDispatch<AppDispatch>();
  const { items: paysList } = useSelector((s: RootState) => s.pays);
  const { villesByPaysId, villesLoading } = useSelector((s: RootState) => s.itineraire);

  const [aeroports, setAeroports] = useState<Aeroport[]>([]);
  const [chargement, setChargement] = useState(true);
  const [filtre, setFiltre] = useState<'' | 'ACTIF' | 'INACTIF'>('');
  const [form, setForm] = useState<Formulaire | null>(null);
  const [enCours, setEnCours] = useState(false);
  const [aSupprimer, setASupprimer] = useState<Aeroport | null>(null);

  const charger = useCallback(async () => {
    setChargement(true);
    try { setAeroports(await listerAeroports()); }
    catch (err) { toast.error(messageAeroport(err, 'Les aéroports n’ont pas pu être chargés')); }
    finally { setChargement(false); }
  }, []);

  useEffect(() => { void charger(); }, [charger]);
  useEffect(() => { if (paysList.length === 0) dispatch(fetchPays()); }, [paysList.length, dispatch]);
  // Pays et villes redemandés à chaque ouverture / choix : une ville ajoutée dans le paramètre apparaît sans
  // recharger la page (la liste déjà connue reste affichée pendant ce temps)

  const paysTries = useMemo(() => [...paysList].sort((a, b) => a.pays.localeCompare(b.pays, 'fr')), [paysList]);
  const visibles = aeroports.filter((a) => !filtre || a.statut === filtre);

  const choisirPays = (paysId: string) => {
    setForm((f) => f && { ...f, paysId, villeId: '' });
    if (paysId) dispatch(fetchVillesByPays(paysId));
  };

  const ouvrir = (a?: Aeroport) => {
    dispatch(fetchPays());
    if (!a) { setForm({ ...VIDE }); return; }
    const paysId = a.ville?.pays?.id ?? '';
    if (paysId) dispatch(fetchVillesByPays(paysId));
    setForm({ id: a.id, code: a.code, nom: a.nom, paysId, villeId: a.villeId, terminaux: [...a.terminaux] });
  };

  const enregistrer = async (e: FormEvent) => {
    e.preventDefault();
    if (!form || enCours) return;
    const code = form.code.trim().toUpperCase();
    if (!/^[A-Z]{3}$/.test(code)) { toast.warning('Le code doit faire 3 lettres (code IATA, ex. CDG).'); return; }
    if (!form.nom.trim()) { toast.warning('Le nom est obligatoire.'); return; }
    if (!form.villeId) { toast.warning('Choisissez la ville de l’aéroport.'); return; }
    setEnCours(true);
    try {
      const payload = { code, nom: form.nom.trim(), villeId: form.villeId, terminaux: form.terminaux };
      if (form.id) await modifierAeroport(form.id, payload);
      else await creerAeroport(payload);
      toast.success(form.id ? `Aéroport ${code} modifié` : `Aéroport ${code} créé`);
      setForm(null);
      void charger();
    } catch (err) {
      toast.error(messageAeroport(err, 'L’aéroport n’a pas été enregistré'));
    } finally {
      setEnCours(false);
    }
  };

  const basculer = async (a: Aeroport) => {
    try {
      await modifierAeroport(a.id, { statut: a.statut === 'ACTIF' ? 'INACTIF' : 'ACTIF' });
      toast.success(a.statut === 'ACTIF' ? `${a.code} désactivé : il n’est plus proposé sur les nouvelles lignes` : `${a.code} réactivé`);
      void charger();
    } catch (err) {
      toast.error(messageAeroport(err, 'Le statut n’a pas été changé'));
    }
  };

  const supprimer = async () => {
    if (!aSupprimer) return;
    setEnCours(true);
    try {
      await supprimerAeroport(aSupprimer.id);
      toast.success(`Aéroport ${aSupprimer.code} supprimé`);
      void charger();
    } catch (err) {
      toast.error(messageAeroport(err, 'L’aéroport n’a pas été supprimé'));
    } finally {
      setEnCours(false);
      setASupprimer(null);
    }
  };

  const colonnes: ColonneAdmin<Aeroport>[] = [
    { cle: 'code', titre: 'Code', className: 'w-24', rendu: (a) => <span className="rounded-md bg-slate-100 px-2 py-0.5 font-mono text-xs font-semibold text-slate-800">{a.code}</span> },
    { cle: 'nom', titre: 'Aéroport', rendu: (a) => <span className="font-medium text-slate-900">{a.nom}</span> },
    {
      cle: 'ville', titre: 'Ville',
      rendu: (a) => <span className="text-slate-700">{a.ville?.ville ?? '—'}{a.ville?.pays?.pays && <span className="ml-1.5 text-xs text-slate-400">{a.ville.pays.pays}</span>}</span>,
    },
    {
      cle: 'terminaux', titre: 'Terminaux',
      rendu: (a) => a.terminaux.length ? (
        <span className="flex flex-wrap gap-1">{a.terminaux.map((t) => <span key={t} className="rounded bg-slate-100 px-1.5 py-0.5 text-xs font-semibold text-slate-700">T{t}</span>)}</span>
      ) : <span className="text-xs text-slate-400">Aucun</span>,
    },
    { cle: 'statut', titre: 'Statut', className: 'w-28', rendu: (a) => <BadgeStatut statut={a.statut} /> },
    {
      cle: 'actions', titre: <span className="sr-only">Actions</span>, align: 'droite', className: 'w-36',
      rendu: (a) => (
        <ActionsLigne actions={[
          { libelle: 'Modifier', icone: <FiEdit2 size={14} />, onClick: () => ouvrir(a) },
          {
            libelle: a.statut === 'ACTIF' ? 'Désactiver' : 'Activer', icone: <FiPower size={14} />,
            ton: a.statut === 'ACTIF' ? 'alerte' : 'succes', onClick: () => void basculer(a),
          },
          { libelle: 'Supprimer', icone: <FiTrash2 size={14} />, ton: 'danger', onClick: () => setASupprimer(a) },
        ]} />
      ),
    },
  ];

  const villes = form ? villesByPaysId[form.paysId] ?? [] : [];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-slate-900">Aéroports</h2>
          <p className="text-xs text-slate-500">Saisis une fois, rattachés à leur ville : proposés sur les lignes dont l’itinéraire part de cette ville ou y arrive.</p>
        </div>
        <BoutonAdmin icone={<FiPlus size={15} />} onClick={() => ouvrir()}>Nouvel aéroport</BoutonAdmin>
      </div>

      <TableauAdmin
        colonnes={colonnes}
        lignes={visibles}
        cleLigne={(a) => a.id}
        chargement={chargement}
        texteRecherche={(a) => `${a.code} ${a.nom} ${a.ville?.ville ?? ''} ${a.ville?.pays?.pays ?? ''}`}
        placeholderRecherche="Rechercher (code, nom, ville, pays)…"
        libelleCompte="aéroport"
        filtres={
          <div className="flex gap-1.5">
            {([['', 'Tous'], ['ACTIF', 'Actifs'], ['INACTIF', 'Inactifs']] as const).map(([v, l]) => (
              <button key={v} type="button" onClick={() => setFiltre(v)}
                className={`h-8 rounded-full border px-3 text-xs font-medium ${filtre === v ? 'border-slate-900 bg-slate-900 text-white' : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300'}`}>
                {l}
              </button>
            ))}
          </div>
        }
        vide="Aucun aéroport : créez le premier avec « Nouvel aéroport »."
      />

      <ModalAdmin
        ouvert={!!form}
        titre={form?.id ? `Modifier l’aéroport ${form.code}` : 'Nouvel aéroport'}
        sousTitre="Paramètres ticketing › Aéroports"
        icone={<PlaneTakeoff size={15} />}
        onFermer={() => setForm(null)}
        onSubmit={enregistrer}
        enCours={enCours}
      >
        {form && (<>
          <div className="grid grid-cols-[110px_1fr] gap-3">
            <ChampAdmin libelle="Code" requis aide="IATA, 3 lettres">
              <input value={form.code} maxLength={3} onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase() })}
                placeholder="CDG" className={`${inputAdmin} font-mono uppercase`} autoFocus />
            </ChampAdmin>
            <ChampAdmin libelle="Nom" requis>
              <input value={form.nom} maxLength={100} onChange={(e) => setForm({ ...form, nom: e.target.value })}
                placeholder="Charles-de-Gaulle" className={inputAdmin} />
            </ChampAdmin>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <ChampAdmin libelle="Pays" requis>
              <select value={form.paysId} onChange={(e) => choisirPays(e.target.value)} className={inputAdmin}>
                <option value="">— Sélectionner —</option>
                {paysTries.map((p) => <option key={p.id} value={p.id}>{p.pays}</option>)}
              </select>
            </ChampAdmin>
            <ChampAdmin libelle="Ville" requis>
              <select value={form.villeId} onChange={(e) => setForm({ ...form, villeId: e.target.value })} className={inputAdmin} disabled={!form.paysId}>
                <option value="">{!form.paysId ? 'Choisir d’abord le pays' : villesLoading && villes.length === 0 ? 'Chargement…' : '— Sélectionner —'}</option>
                {villes.map((v) => <option key={v.id} value={v.id}>{v.ville}</option>)}
              </select>
            </ChampAdmin>
          </div>
          <ChampAdmin libelle="Terminaux" aide="Facultatif. Proposés à la saisie des lignes ; l’agent peut aussi en taper un autre.">
            <ChampTerminaux valeur={form.terminaux} onChange={(terminaux) => setForm({ ...form, terminaux })} />
          </ChampAdmin>
          {form.id && <p className="text-2xs text-slate-500">Si l’aéroport est déjà utilisé, son code et sa ville ne peuvent plus changer.</p>}
        </>)}
      </ModalAdmin>

      <ConfirmDialog
        isOpen={!!aSupprimer}
        title="Supprimer l’aéroport"
        message={aSupprimer ? `Supprimer ${aSupprimer.code} · ${aSupprimer.nom} ? Refusé s’il est déjà utilisé : désactivez-le alors.` : ''}
        confirmLabel="Supprimer"
        isLoading={enCours}
        onClose={() => setASupprimer(null)}
        onConfirm={() => void supprimer()}
      />
    </div>
  );
}
