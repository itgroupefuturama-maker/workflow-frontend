// src/components/ui/Preuve.tsx
//
// Pièces jointes « preuve » (images ou PDF) : champ de saisie avec aperçu + miniature cliquable.
// Règles backend (FRONTEND_PROMPT_DEUX_PREUVES_RESERVATION.md) : PNG, JPG, WEBP ou PDF, 5 Mo max par fichier.

import { useEffect, useMemo } from 'react';
import { FiFileText, FiUploadCloud, FiX } from 'react-icons/fi';
import { urlFichier } from '../../service/env';

import { PREUVE_ACCEPT, estPdf, validerFichierPreuve } from './preuveFichier';

// ─── Champ de saisie ────────────────────────────────────────

interface ChampPreuveProps {
  /** Libellé utilisé dans les messages d'erreur, ex. « La preuve d'acceptation du client » */
  libelleErreur: string;
  /** Texte du bouton quand aucun fichier n'est choisi */
  placeholder: string;
  file: File | null;
  onChange: (file: File | null) => void;
  /** Chemin d'une preuve déjà enregistrée (mise à jour d'une réservation) */
  existant?: string | null;
  /** Appelé quand le fichier choisi est refusé (format / taille) */
  onErreur: (message: string) => void;
  /** Mise en évidence quand le champ obligatoire est vide */
  enErreur?: boolean;
}

export function ChampPreuve({ libelleErreur, placeholder, file, onChange, existant, onErreur, enErreur }: ChampPreuveProps) {
  const apercu = useMemo(() => (file && !estPdf(file.type || file.name) ? URL.createObjectURL(file) : null), [file]);
  useEffect(() => () => { if (apercu) URL.revokeObjectURL(apercu); }, [apercu]);

  const choisir = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0] || null;
    e.target.value = ''; // permet de re-choisir le même fichier
    if (!f) return;
    const erreur = validerFichierPreuve(f, libelleErreur);
    if (erreur) { onErreur(erreur); return; }
    onChange(f);
  };

  if (file) {
    return (
      <div className="flex items-center gap-3 rounded-md border border-slate-200 bg-white p-2.5">
        {apercu ? (
          <img src={apercu} alt="Aperçu" className="h-14 w-14 shrink-0 rounded border border-slate-200 object-cover" />
        ) : (
          <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded border border-slate-200 bg-red-50 text-red-600">
            <FiFileText size={22} />
          </div>
        )}
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium text-slate-900">{file.name}</p>
          <p className="text-xs text-slate-500">{Math.round(file.size / 1024)} Ko</p>
        </div>
        <label className="cursor-pointer rounded-md px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900">
          Remplacer
          <input type="file" accept={PREUVE_ACCEPT} className="hidden" onChange={choisir} />
        </label>
        <button
          type="button"
          onClick={() => onChange(null)}
          aria-label="Retirer le fichier"
          className="rounded-md p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"
        >
          <FiX size={15} />
        </button>
      </div>
    );
  }

  return (
    <div>
      {existant && (
        <div className="mb-2 flex items-center gap-2 text-xs text-slate-500">
          <MiniaturePreuve chemin={existant} libelle="Preuve enregistrée" taille="sm" />
          <span>Une preuve est déjà enregistrée. Ajoutez un fichier uniquement pour la remplacer.</span>
        </div>
      )}
      <label
        className={`flex cursor-pointer items-center gap-3 rounded-md border border-dashed bg-white px-4 py-3 transition-colors hover:bg-slate-50 ${
          enErreur ? 'border-red-400 bg-red-50/40' : 'border-slate-300 hover:border-slate-400'
        }`}
      >
        <FiUploadCloud className={`shrink-0 ${enErreur ? 'text-red-400' : 'text-slate-400'}`} size={20} />
        <span className="text-sm text-slate-700">{placeholder}</span>
        <span className="ml-auto hidden text-xs text-slate-400 sm:inline">PNG, JPG, WEBP, PDF – 5 Mo max</span>
        <input type="file" accept={PREUVE_ACCEPT} className="hidden" onChange={choisir} />
      </label>
    </div>
  );
}

// ─── Miniature (lecture) ─────────────────────────────────────

export function MiniaturePreuve({
  chemin, libelle, taille = 'md',
}: { chemin?: string | null; libelle: string; taille?: 'sm' | 'md' }) {
  if (!chemin) return <span className="text-sm italic text-slate-400">—</span>;
  const url = urlFichier(chemin);
  const dims = taille === 'sm' ? 'h-8 w-10' : 'h-10 w-16';
  return (
    <a href={url} target="_blank" rel="noopener noreferrer" title={libelle} className="inline-block">
      {estPdf(chemin) ? (
        <span className={`${dims} flex items-center justify-center gap-1 rounded border border-slate-200 bg-red-50 text-2xs font-bold text-red-600 hover:opacity-80`}>
          <FiFileText size={14} /> PDF
        </span>
      ) : (
        <img src={url} alt={libelle} className={`${dims} cursor-pointer rounded border border-slate-200 object-cover transition-opacity hover:opacity-80`} />
      )}
    </a>
  );
}

// ─── Champ de saisie : plusieurs fichiers (2026-12-17_PREUVES_MULTIPLES_REPONSE) ───

const MAX_PREUVES = 10;

function VignetteFichier({ file, onRetirer }: { file: File; onRetirer: () => void }) {
  const apercu = useMemo(() => (!estPdf(file.type || file.name) ? URL.createObjectURL(file) : null), [file]);
  useEffect(() => () => { if (apercu) URL.revokeObjectURL(apercu); }, [apercu]);
  return (
    <div className="group relative" title={`${file.name} · ${Math.round(file.size / 1024)} Ko`}>
      {apercu ? (
        <img src={apercu} alt={file.name} className="h-16 w-16 rounded-md border border-slate-200 object-cover" />
      ) : (
        <div className="flex h-16 w-16 flex-col items-center justify-center gap-0.5 rounded-md border border-slate-200 bg-red-50 text-red-600">
          <FiFileText size={18} />
          <span className="max-w-[56px] truncate text-2xs font-medium">{file.name}</span>
        </div>
      )}
      <span className="absolute bottom-0.5 left-0.5 rounded bg-emerald-600 px-1 text-2xs font-semibold text-white">Nouveau</span>
      <button type="button" onClick={onRetirer} aria-label={`Retirer ${file.name}`}
        className="absolute -right-1.5 -top-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-white text-slate-500 shadow ring-1 ring-slate-200 hover:bg-red-50 hover:text-red-600">
        <FiX size={12} />
      </button>
    </div>
  );
}

interface ChampPreuvesProps {
  libelleErreur: string;
  placeholder: string;
  /** Nouveaux fichiers choisis */
  files: File[];
  onChange: (files: File[]) => void;
  /** Fichiers déjà enregistrés (chemins) */
  existants?: string[];
  /** Existants à retirer (seulement si onRetirerExistant est donné) */
  retires?: string[];
  onRetirerExistant?: (chemin: string, retirer: boolean) => void;
  /** Texte sous les fichiers existants (ex. « remplacés par les nouveaux ») */
  aideExistants?: string;
  onErreur: (message: string) => void;
  enErreur?: boolean;
}

/** Plusieurs preuves (images ou PDF) : sélection multiple ou glisser-déposer, vignettes, retrait avant envoi. */
export function ChampPreuves({
  libelleErreur, placeholder, files, onChange, existants = [], retires = [], onRetirerExistant, aideExistants, onErreur, enErreur,
}: ChampPreuvesProps) {
  const ajouter = (liste: FileList | File[] | null) => {
    const choisis = Array.from(liste ?? []);
    if (!choisis.length) return;
    const acceptes: File[] = [];
    for (const f of choisis) {
      const erreur = validerFichierPreuve(f, libelleErreur);
      if (erreur) { onErreur(erreur); continue; }
      if (files.some((x) => x.name === f.name && x.size === f.size)) continue;
      acceptes.push(f);
    }
    const total = [...files, ...acceptes];
    if (total.length > MAX_PREUVES) onErreur(`${libelleErreur} : ${MAX_PREUVES} fichiers au plus`);
    onChange(total.slice(0, MAX_PREUVES));
  };

  return (
    <div className="space-y-2">
      {existants.length > 0 && (
        <div>
          <div className="flex flex-wrap gap-2">
            {existants.map((c) => {
              const retire = retires.includes(c);
              return (
                <div key={c} className={`relative ${retire ? 'opacity-40' : ''}`}>
                  <MiniaturePreuve chemin={c} libelle="Preuve enregistrée" />
                  {onRetirerExistant && (
                    <button type="button" onClick={() => onRetirerExistant(c, !retire)}
                      aria-label={retire ? 'Garder ce fichier' : 'Retirer ce fichier'} title={retire ? 'Garder ce fichier' : 'Retirer ce fichier'}
                      className="absolute -right-1.5 -top-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-white text-slate-500 shadow ring-1 ring-slate-200 hover:bg-red-50 hover:text-red-600">
                      {retire ? <FiUploadCloud size={11} /> : <FiX size={12} />}
                    </button>
                  )}
                </div>
              );
            })}
          </div>
          {aideExistants && <p className="mt-1 text-2xs text-slate-500">{aideExistants}</p>}
        </div>
      )}
      {files.length > 0 && (
        <div className="flex flex-wrap gap-3 pt-1">
          {files.map((f, i) => (
            <VignetteFichier key={`${f.name}-${f.size}-${i}`} file={f} onRetirer={() => onChange(files.filter((_, k) => k !== i))} />
          ))}
        </div>
      )}
      {files.length < MAX_PREUVES && (
        <label
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => { e.preventDefault(); ajouter(e.dataTransfer.files); }}
          className={`flex cursor-pointer items-center gap-3 rounded-md border border-dashed bg-white px-4 py-3 transition-colors hover:bg-slate-50 ${
            enErreur ? 'border-red-400 bg-red-50/40' : 'border-slate-300 hover:border-slate-400'
          }`}
        >
          <FiUploadCloud className={`shrink-0 ${enErreur ? 'text-red-400' : 'text-slate-400'}`} size={20} />
          <span className="text-sm text-slate-700">{files.length ? 'Ajouter d’autres fichiers' : placeholder}</span>
          <span className="ml-auto hidden text-xs text-slate-400 sm:inline">Plusieurs fichiers · PNG, JPG, WEBP, PDF – 5 Mo chacun</span>
          <input type="file" multiple accept={PREUVE_ACCEPT} className="hidden"
            onChange={(e) => { ajouter(e.target.files); e.target.value = ''; }} />
        </label>
      )}
    </div>
  );
}
