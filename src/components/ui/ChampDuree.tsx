// Durée « XhYY » (ex. « 11h30 »), même format que ProspectionLigne.dureeVol / dureeEscale.
// Vide = pas de durée (chaîne vide). Heures 0–99, minutes 0–59.

export const parseDuree = (str?: string | null) => {
  const match = String(str || '').match(/(\d+)\s*h\s*(\d*)/i);
  return { h: match ? Number(match[1]) || 0 : 0, m: match ? Number(match[2]) || 0 : 0 };
};

export const formatDuree = (h: number, m: number) =>
  `${Math.min(99, Math.max(0, Math.floor(h || 0)))}h${String(Math.min(59, Math.max(0, Math.floor(m || 0)))).padStart(2, '0')}`;

const versEntier = (raw: string, max: number) => {
  const chiffres = raw.replace(/\D/g, '').slice(0, 2);
  return chiffres === '' ? null : Math.min(max, parseInt(chiffres, 10));
};

export default function ChampDuree({ valeur, onChange, disabled, className = '' }: {
  valeur: string;
  onChange: (v: string) => void;
  disabled?: boolean;
  className?: string;
}) {
  const { h, m } = parseDuree(valeur);
  const vide = !valeur;
  const maj = (nh: number | null, nm: number | null) => {
    // 0h00 n'a pas de sens : champs effacés = pas de durée
    if (!nh && !nm) { onChange(''); return; }
    onChange(formatDuree(nh ?? 0, nm ?? 0));
  };
  const champ = 'h-10 w-14 rounded-lg border border-slate-200 bg-white px-2 text-center text-sm tabular-nums text-slate-800 outline-none focus:ring-2 focus:ring-slate-200 disabled:bg-slate-50';
  return (
    <div className={`flex items-center gap-1.5 ${className}`}>
      <input inputMode="numeric" aria-label="Heures" disabled={disabled} value={vide ? '' : String(h)} placeholder="h"
        onChange={(e) => maj(versEntier(e.target.value, 99), vide ? null : m)} className={champ} />
      <span className="text-xs text-slate-500">h</span>
      <input inputMode="numeric" aria-label="Minutes" disabled={disabled} value={vide ? '' : String(m).padStart(2, '0')} placeholder="min"
        onChange={(e) => maj(vide ? null : h, versEntier(e.target.value, 59))} className={champ} />
      <span className="text-xs text-slate-500">min</span>
    </div>
  );
}
