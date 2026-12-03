// Formulaire de création / modification d'une note client (titre, contenu, catégorie, épinglée, portée).
// Utilisé par ClientNotesSection (panneau, fiche complète) et le module Notes clients.
import { useState } from 'react';
import { FiLoader } from 'react-icons/fi';
import {
  CATEGORIES, CONTENU_MAX, MODULES_NOTE, TITRE_MAX,
  type ModuleNote, type NoteCategorie, type NoteInput, type NotePortee,
} from './clientNotes';

export default function NoteForm({
  initial, moduleSuggere, onSubmit, onCancel,
}: {
  initial?: NoteInput;
  /** Module du dossier ouvert : pré-coché quand l'agent passe en « Certains modules ». */
  moduleSuggere?: ModuleNote | null;
  onSubmit: (input: NoteInput) => Promise<void>;
  onCancel: () => void;
}) {
  const [titre, setTitre] = useState(initial?.titre ?? '');
  const [contenu, setContenu] = useState(initial?.contenu ?? '');
  const [cat, setCat] = useState<NoteCategorie>(initial?.categorie ?? 'AUTRE');
  const [epinglee, setEpinglee] = useState(initial?.epinglee ?? false);
  const [portee, setPortee] = useState<NotePortee>(initial?.portee ?? 'GLOBALE');
  const [modules, setModules] = useState<ModuleNote[]>(initial?.modules ?? []);
  const [saving, setSaving] = useState(false);

  const modulesManquants = portee === 'MODULES' && modules.length === 0;
  const valide = titre.trim().length > 0 && contenu.trim().length > 0 && !modulesManquants;

  const choisirPortee = (p: NotePortee) => {
    setPortee(p);
    if (p === 'MODULES' && modules.length === 0 && moduleSuggere) setModules([moduleSuggere]);
  };
  const basculerModule = (m: ModuleNote) =>
    setModules((prev) => (prev.includes(m) ? prev.filter((x) => x !== m) : [...prev, m]));

  const submit = async () => {
    if (!valide || saving) return;
    setSaving(true);
    try {
      await onSubmit({
        titre: titre.trim(), contenu: contenu.trim(), categorie: cat, epinglee,
        portee, modules: portee === 'MODULES' ? modules : [],
      });
    } finally {
      setSaving(false);
    }
  };

  const champ = 'w-full rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-sm text-slate-800 outline-none focus:ring-2 focus:ring-slate-300';

  return (
    <div className="flex flex-col gap-2 rounded-lg border border-slate-300 bg-white p-3 shadow-sm">
      <input
        autoFocus
        value={titre}
        maxLength={TITRE_MAX}
        onChange={(e) => setTitre(e.target.value)}
        placeholder="Titre (ex. Personnalité)"
        aria-label="Titre de la note"
        className={champ}
      />
      <textarea
        value={contenu}
        maxLength={CONTENU_MAX}
        onChange={(e) => setContenu(e.target.value)}
        placeholder="Contenu (ex. Cliente très exigeante, toujours confirmer par écrit)"
        aria-label="Contenu de la note"
        rows={3}
        className={`${champ} resize-y`}
      />
      <div className="flex items-center gap-2">
        <select
          value={cat}
          onChange={(e) => setCat(e.target.value as NoteCategorie)}
          aria-label="Catégorie"
          className={`${champ} w-auto flex-1`}
        >
          {CATEGORIES.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
        </select>
        <label className="flex items-center gap-1.5 text-xs text-slate-600 cursor-pointer select-none">
          <input type="checkbox" checked={epinglee} onChange={(e) => setEpinglee(e.target.checked)} />
          Épingler
        </label>
      </div>
      {/* Portée : où la note s'affiche */}
      <div className="flex flex-col gap-1.5 rounded-md border border-slate-100 bg-slate-50 p-2">
        <div className="flex items-center gap-1" role="radiogroup" aria-label="Où afficher la note">
          <span className="mr-1 text-2xs font-medium text-slate-500">Afficher</span>
          {([['GLOBALE', 'Partout'], ['MODULES', 'Certains modules']] as const).map(([v, label]) => (
            <button
              key={v}
              type="button"
              role="radio"
              aria-checked={portee === v}
              onClick={() => choisirPortee(v)}
              className={`rounded-md px-2 py-1 text-2xs font-semibold ${
                portee === v ? 'bg-slate-900 text-white' : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-100'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
        {portee === 'MODULES' && (
          <>
            <div className="flex flex-wrap gap-1">
              {MODULES_NOTE.map((m) => {
                const actif = modules.includes(m.value);
                return (
                  <button
                    key={m.value}
                    type="button"
                    aria-pressed={actif}
                    onClick={() => basculerModule(m.value)}
                    className={`rounded-full border px-2 py-0.5 text-2xs font-medium ${
                      actif ? 'border-teal-300 bg-teal-50 text-teal-700' : 'border-slate-200 bg-white text-slate-500 hover:border-slate-300'
                    }`}
                  >
                    {m.label}
                  </button>
                );
              })}
            </div>
            {modulesManquants && <p className="text-2xs text-red-500">Choisissez au moins un module.</p>}
          </>
        )}
      </div>
      <div className="flex items-center justify-between">
        <span className="text-2xs text-slate-400">{contenu.length}/{CONTENU_MAX}</span>
        <div className="flex gap-2">
          <button onClick={onCancel} disabled={saving} className="px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100 rounded-md">
            Annuler
          </button>
          <button
            onClick={submit}
            disabled={!valide || saving}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-md disabled:opacity-40"
          >
            {saving && <FiLoader className="animate-spin" size={12} />}
            Enregistrer
          </button>
        </div>
      </div>
    </div>
  );
}

