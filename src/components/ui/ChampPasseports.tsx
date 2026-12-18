// Passeports d'une ligne (refonte ticketing §1.5 / §4.1) : facultatifs, PNG, JPG, WEBP ou PDF, 5 Mo, 10 au plus.
// Les fichiers sont rangés sur la ligne de prospection : ce sont les mêmes dans les devis et les réservations.
// Les passeports déjà joints s'affichent avec un bouton Retirer (gardé en historique côté serveur).
import { useRef, useState } from 'react';
import { FileText, Trash2, Upload, X } from 'lucide-react';
import { urlFichier } from '../../service/env';
import { toast } from '../Toast/toast';
import { retirerPasseport } from '../../app/front_office/prospectionLigneApi';
import type { PiecePasseport } from '../../app/front_office/prospectionsLignesSlice';
import { messageErreurApi } from '../modals/commissionEntete';

const TYPES = ['image/png', 'image/jpeg', 'image/webp', 'application/pdf'];
const TAILLE_MAX = 5 * 1024 * 1024;
const MAX = 10;

export default function ChampPasseports({ prospectionLigneId, existants, fichiers, onChange, onExistantsChange, disabled, sansListe }: {
  /** Ligne de prospection (retrait d'un passeport existant) ; absent = pas de retrait possible */
  prospectionLigneId?: string | null;
  existants?: PiecePasseport[];
  /** Nouveaux fichiers à envoyer avec le formulaire */
  fichiers: File[];
  onChange: (f: File[]) => void;
  onExistantsChange?: (p: PiecePasseport[]) => void;
  disabled?: boolean;
  /** Seulement le bouton d'ajout : la fenêtre affiche elle-même les fichiers (avec leur fiche) */
  sansListe?: boolean;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [retrait, setRetrait] = useState<string | null>(null);
  const liste = existants ?? [];

  const ajouter = (choisis: FileList | null) => {
    if (!choisis) return;
    const ok: File[] = [];
    for (const f of Array.from(choisis)) {
      if (!TYPES.includes(f.type)) { toast.error(`${f.name} : PNG, JPG, WEBP ou PDF seulement`); continue; }
      if (f.size > TAILLE_MAX) { toast.error(`${f.name} : 5 Mo maximum`); continue; }
      ok.push(f);
    }
    const tous = [...fichiers, ...ok];
    if (tous.length > MAX) toast.error(`${MAX} documents au plus par envoi`);
    onChange(tous.slice(0, MAX));
    if (input.current) input.current.value = '';
  };

  const retirer = async (p: PiecePasseport) => {
    if (!prospectionLigneId || retrait) return;
    setRetrait(p.id);
    try {
      onExistantsChange?.(await retirerPasseport(prospectionLigneId, p.id));
      toast.success(`Passeport ${p.nomOriginal} retiré`);
    } catch (err) {
      toast.error(messageErreurApi(err, 'Le passeport n’a pas pu être retiré'));
    } finally {
      setRetrait(null);
    }
  };

  return (
    <div className="space-y-2">
      {!sansListe && liste.length > 0 && (
        <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200">
          {liste.map((p) => (
            <li key={p.id} className="flex items-center gap-2 px-3 py-1.5 text-xs">
              <FileText size={13} className="shrink-0 text-slate-400" aria-hidden="true" />
              <a href={urlFichier(p.chemin)} target="_blank" rel="noopener noreferrer" className="min-w-0 flex-1 truncate text-indigo-700 hover:underline">{p.nomOriginal}</a>
              {prospectionLigneId && onExistantsChange && (
                <button type="button" onClick={() => void retirer(p)} disabled={disabled || retrait === p.id}
                  aria-label={`Retirer ${p.nomOriginal}`} title="Retirer (gardé en historique)"
                  className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600 disabled:opacity-40">
                  <Trash2 size={13} aria-hidden="true" />
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      {!sansListe && fichiers.length > 0 && (
        <ul className="flex flex-wrap gap-1.5">
          {fichiers.map((f, i) => (
            <li key={`${f.name}-${i}`} className="inline-flex items-center gap-1 rounded-md bg-indigo-50 px-2 py-1 text-xs text-indigo-800">
              {f.name}
              <button type="button" onClick={() => onChange(fichiers.filter((_, j) => j !== i))} disabled={disabled}
                aria-label={`Enlever ${f.name}`} className="rounded p-0.5 hover:bg-indigo-100"><X size={11} aria-hidden="true" /></button>
            </li>
          ))}
        </ul>
      )}
      <button type="button" onClick={() => input.current?.click()} disabled={disabled}
        className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-dashed border-slate-300 bg-white px-3 text-sm text-slate-600 hover:border-slate-400 hover:bg-slate-50 disabled:opacity-50">
        <Upload size={14} aria-hidden="true" /> Ajouter des documents (passeport, CIN, laissez-passer)
      </button>
      <input ref={input} type="file" multiple accept=".png,.jpg,.jpeg,.webp,.pdf" className="hidden" onChange={(e) => ajouter(e.target.files)} />
    </div>
  );
}
