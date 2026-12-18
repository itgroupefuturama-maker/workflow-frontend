import type { DevisListItem } from '../types/devis.types';
import type { PdfAudience } from '../types/pdf-design.types';
import type { VarianteDevisPdf } from '../generators/devis.generator';
import { useDevisPdf } from '../hooks/usePdfGenerator';
import { FiDownload, FiChevronDown, FiUsers, FiBarChart2, FiEye, FiImage, FiCopy } from 'react-icons/fi';
import { useState, useRef, useLayoutEffect } from 'react';
import { createPortal } from 'react-dom';

interface Props {
  data: DevisListItem;
  filename?: string;
}

const MENU_WIDTH = 288; // w-72

const SECTIONS: { audience: PdfAudience; titre: string; Icone: typeof FiUsers }[] = [
  { audience: 'client', titre: 'Version client', Icone: FiUsers },
  { audience: 'direction', titre: 'Version direction', Icone: FiBarChart2 },
];

const VARIANTES: { id: VarianteDevisPdf; libelle: string; aide: string }[] = [
  { id: 'simple', libelle: 'Simple', aide: 'Trajet, services et prix par compagnie' },
  { id: 'detaillee', libelle: 'Détaillée', aide: 'Itinéraire complet, tableaux et conditions' },
  { id: 'moderne', libelle: 'Moderne', aide: 'Détaillée en style facture : tableau Qté / désignation / prix' },
];

export const PdfDownloadButton: React.FC<Props> = ({ data, filename }) => {
  const { generate, preview, image, loading } = useDevisPdf();
  const [open, setOpen] = useState(false);
  const [menuStyle, setMenuStyle] = useState<{ top: number; left: number; visibility: 'visible' | 'hidden' }>({
    top: 0,
    left: 0,
    visibility: 'hidden',
  });
  const toggleRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  const handleGenerate = (audience: PdfAudience, variante: VarianteDevisPdf) => {
    generate(data, audience, variante, filename);
    setOpen(false);
  };

  const handleImage = (audience: PdfAudience, variante: VarianteDevisPdf, action: 'telecharger' | 'copier') => {
    void image(data, audience, variante, action, filename);
    setOpen(false);
  };

  const handlePreview = (audience: PdfAudience, variante: VarianteDevisPdf) => {
    preview(data, audience, variante);
    setOpen(false);
  };

  // Positionne le menu en `fixed` (calculé depuis le bouton) pour qu'il ne soit
  // jamais coupé par le conteneur `overflow-hidden`/`overflow-y-auto` du tableau,
  // et le fait s'ouvrir vers le haut si la ligne est proche du bas de l'écran.
  useLayoutEffect(() => {
    if (!open) {
      setMenuStyle((s) => ({ ...s, visibility: 'hidden' }));
      return;
    }
    const toggleRect = toggleRef.current?.getBoundingClientRect();
    if (!toggleRect) return;

    const menuHeight = menuRef.current?.offsetHeight ?? 0;
    const openUpward = toggleRect.bottom + menuHeight + 8 > window.innerHeight;
    setMenuStyle({
      top: openUpward ? Math.max(8, toggleRect.top - menuHeight - 4) : toggleRect.bottom + 4,
      left: Math.max(8, toggleRect.right - MENU_WIDTH),
      visibility: 'visible',
    });

    const close = () => setOpen(false);
    window.addEventListener('scroll', close, true);
    window.addEventListener('resize', close);
    return () => {
      window.removeEventListener('scroll', close, true);
      window.removeEventListener('resize', close);
    };
  }, [open]);

  return (
    <div className="relative">
      <div className="flex items-stretch rounded-lg overflow-hidden border border-slate-200 shadow-sm">

        {/* Action principale : client, design par défaut */}
        <button
          onClick={() => handleGenerate('client', 'simple')}
          title="PDF client, version simple (trajet, services, prix par compagnie)"
          disabled={loading}
          className="flex items-center gap-2 px-4 py-2 bg-white text-slate-700
            text-xs font-medium hover:bg-slate-50 disabled:opacity-50 transition-colors"
        >
          <FiDownload size={13} />
          {loading ? 'Génération…' : 'PDF Client'}
        </button>

        <div className="w-px bg-slate-200" />

        {/* Bouton direction rapide */}
        <button
          onClick={() => handleGenerate('direction', 'detaillee')}
          disabled={loading}
          className="flex items-center gap-1.5 px-3 py-2 bg-slate-50 text-slate-500
            text-xs font-medium hover:bg-slate-100 disabled:opacity-50 transition-colors"
          title="PDF direction, version détaillée (usage interne)"
        >
          <FiBarChart2 size={12} />
          Direction
        </button>

        <div className="w-px bg-slate-200" />

        {/* Dropdown */}
        <button
          ref={toggleRef}
          onClick={() => setOpen(o => !o)}
          className="flex items-center px-2 bg-white text-slate-400
            hover:bg-slate-50 hover:text-slate-600 transition-colors"
        >
          <FiChevronDown size={13} className={`transition-transform ${open ? 'rotate-180' : ''}`} />
        </button>
      </div>

      {open && createPortal(
        <>
          <div className="fixed inset-0 z-40" onClick={() => setOpen(false)} />
          <div
            ref={menuRef}
            style={{ position: 'fixed', top: menuStyle.top, left: menuStyle.left, visibility: menuStyle.visibility }}
            className="z-50 bg-white border border-slate-200
            rounded-xl shadow-lg overflow-hidden w-72">

            {SECTIONS.map((sec, i) => (
              <div key={sec.audience}>
                {i > 0 && <div className="mx-3 my-1 border-t border-slate-100" />}
                <div className="px-3 pt-3 pb-1 flex items-center gap-2">
                  <sec.Icone size={11} className="text-slate-400" />
                  <span className="text-xs font-medium text-slate-400 uppercase tracking-wider">{sec.titre}</span>
                </div>
                {VARIANTES.map((v) => (
                  <div key={`${sec.audience}-${v.id}`} className="flex items-center gap-2 px-3 py-2 hover:bg-slate-50 transition-colors">
                    <span className="flex-1 min-w-0">
                      <span className="block text-xs text-slate-700">{v.libelle}</span>
                      <span className="block truncate text-2xs text-slate-400">{v.aide}</span>
                    </span>
                    <button onClick={() => handlePreview(sec.audience, v.id)} disabled={loading}
                      title="Aperçu dans un nouvel onglet" aria-label={`Aperçu ${sec.titre} ${v.libelle}`}
                      className="p-1 rounded hover:bg-slate-200 text-slate-400 hover:text-slate-600 disabled:opacity-50 transition-colors">
                      <FiEye size={13} />
                    </button>
                    <button onClick={() => handleGenerate(sec.audience, v.id)} disabled={loading}
                      title="Télécharger le PDF" aria-label={`Télécharger ${sec.titre} ${v.libelle} en PDF`}
                      className="p-1 rounded hover:bg-slate-200 text-slate-400 hover:text-slate-600 disabled:opacity-50 transition-colors">
                      <FiDownload size={13} />
                    </button>
                    <button onClick={() => handleImage(sec.audience, v.id, 'telecharger')} disabled={loading}
                      title="Télécharger en image (PNG)" aria-label={`Télécharger ${sec.titre} ${v.libelle} en image`}
                      className="p-1 rounded hover:bg-slate-200 text-slate-400 hover:text-slate-600 disabled:opacity-50 transition-colors">
                      <FiImage size={13} />
                    </button>
                    <button onClick={() => handleImage(sec.audience, v.id, 'copier')} disabled={loading}
                      title="Copier l'image (à coller dans WhatsApp ou un e-mail)" aria-label={`Copier ${sec.titre} ${v.libelle} en image`}
                      className="p-1 rounded hover:bg-slate-200 text-slate-400 hover:text-slate-600 disabled:opacity-50 transition-colors">
                      <FiCopy size={13} />
                    </button>
                  </div>
                ))}
              </div>
            ))}

            <p className="px-3 pb-2 text-2xs text-slate-400">
              <FiEye size={10} className="inline" /> aperçu · <FiDownload size={10} className="inline" /> PDF · <FiImage size={10} className="inline" /> image · <FiCopy size={10} className="inline" /> copier l'image
            </p>
            <div className="px-3 py-2 bg-amber-50 border-t border-amber-100">
              <p className="text-xs text-amber-700">
                La version direction inclut les commissions et marges.
              </p>
            </div>
          </div>
        </>,
        document.body
      )}
    </div>
  );
};