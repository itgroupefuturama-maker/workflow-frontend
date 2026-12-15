// Création rapide d'un aéroport (Paramètres › Aéroports) depuis un autre formulaire :
// code IATA (3 lettres) + nom complet ; ville imposée (`villeId`) ou choisie (pays puis ville, `choixVille`).
// Pas de <form> : utilisable à l'intérieur d'un formulaire (Entrée enregistre l'aéroport, pas le formulaire parent).
import { useState } from 'react';
import { creerAeroport, messageAeroport, type Aeroport } from '../app/front_office/parametre_ticketing/aeroportApi';
import { toast } from './Toast/toast';

const miniCls = 'h-8 w-full rounded-md border border-slate-300 bg-white px-2 text-xs focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 disabled:bg-slate-50 disabled:text-slate-400';

interface ChoixVille {
  pays: { id: string; pays: string }[];
  villesDuPays: (paysId: string) => { id: string; ville: string }[];
  /** Charge les villes d'un pays (appelé au choix du pays) */
  chargerVilles: (paysId: string) => void;
}

export default function NouvelAeroportRapide({ villeId, villeNom, choixVille, libelle = '+ Nouvel aéroport', onCree, className = '' }: {
  villeId?: string | null;
  villeNom?: string | null;
  choixVille?: ChoixVille;
  libelle?: string;
  onCree: (a: Aeroport) => void;
  className?: string;
}) {
  const [ouvert, setOuvert] = useState(false);
  const [code, setCode] = useState('');
  const [nom, setNom] = useState('');
  const [paysId, setPaysId] = useState('');
  const [villeChoisie, setVilleChoisie] = useState('');
  const [enCours, setEnCours] = useState(false);

  const fermer = () => { setOuvert(false); setCode(''); setNom(''); setPaysId(''); setVilleChoisie(''); };
  const ville = villeId || villeChoisie;

  const enregistrer = async () => {
    const c = code.trim().toUpperCase();
    if (!/^[A-Z]{3}$/.test(c)) { toast.error('Code IATA : 3 lettres (ex. TNR)'); return; }
    if (!nom.trim()) { toast.error("Saisissez le nom de l'aéroport (ex. Aéroport d'Ivato)"); return; }
    if (!ville) { toast.error("Choisissez la ville de l'aéroport"); return; }
    setEnCours(true);
    try {
      const a = await creerAeroport({ code: c, nom: nom.trim(), villeId: ville });
      toast.success(`Aéroport ${a.code} enregistré${villeNom ? ` pour ${villeNom}` : ''}`);
      onCree(a);
      fermer();
    } catch (err) {
      toast.error(messageAeroport(err, "L'aéroport n'a pas pu être enregistré"), 'Aéroport');
    } finally {
      setEnCours(false);
    }
  };

  if (!ouvert) {
    return (
      <button type="button" onClick={() => setOuvert(true)}
        className={`text-2xs font-semibold text-indigo-600 hover:text-indigo-800 hover:underline ${className}`}
        title={`Ajouter un aéroport aux paramètres${villeNom ? ` pour ${villeNom}` : ''}`}>
        {libelle}
      </button>
    );
  }

  const villes = choixVille && paysId ? choixVille.villesDuPays(paysId) : [];
  return (
    <div data-echap-local className={`flex flex-col gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50/50 p-2 ${className}`}
      onKeyDown={(e) => {
        if (e.key === 'Enter') { e.preventDefault(); void enregistrer(); }
        if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); fermer(); }
      }}>
      <p className="text-2xs font-semibold text-indigo-800">Nouvel aéroport{villeNom ? ` · ${villeNom}` : ''}</p>
      <div className="grid grid-cols-[90px_1fr] gap-1.5">
        <input type="text" value={code} autoFocus maxLength={3} placeholder="Code (TNR)" aria-label="Code IATA" disabled={enCours}
          onChange={(e) => setCode(e.target.value.replace(/[^a-zA-Z]/g, '').toUpperCase())} className={`${miniCls} uppercase placeholder:normal-case`} />
        <input type="text" value={nom} maxLength={100} placeholder="Nom (ex. Aéroport d'Ivato)" aria-label="Nom de l'aéroport" disabled={enCours}
          onChange={(e) => setNom(e.target.value)} className={miniCls} />
      </div>
      {choixVille && !villeId && (
        <div className="grid grid-cols-2 gap-1.5">
          <select value={paysId} disabled={enCours} aria-label="Pays de l'aéroport" className={miniCls}
            onChange={(e) => { setPaysId(e.target.value); setVilleChoisie(''); if (e.target.value) choixVille.chargerVilles(e.target.value); }}>
            <option value="">— Pays —</option>
            {choixVille.pays.map((p) => <option key={p.id} value={p.id}>{p.pays}</option>)}
          </select>
          <select value={villeChoisie} disabled={enCours || !paysId} aria-label="Ville de l'aéroport" className={miniCls}
            onChange={(e) => setVilleChoisie(e.target.value)}>
            <option value="">{paysId ? '— Ville —' : "Pays d'abord"}</option>
            {villes.map((v) => <option key={v.id} value={v.id}>{v.ville}</option>)}
          </select>
        </div>
      )}
      <div className="flex items-center gap-2">
        <button type="button" onClick={() => void enregistrer()} disabled={enCours}
          className="rounded-md bg-indigo-600 px-2.5 py-1 text-2xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50">
          {enCours ? '…' : 'Enregistrer'}
        </button>
        <button type="button" onClick={fermer} disabled={enCours} className="text-2xs text-slate-500 hover:underline">Annuler</button>
      </div>
    </div>
  );
}
