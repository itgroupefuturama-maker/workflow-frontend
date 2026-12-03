import React, { useEffect, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import type { AppDispatch, RootState } from '../../../../app/store';
import {
  fetchKnowledgeItems,
  fetchThemes,
  setSelectedSubTheme,
  setSelectedTheme,
  createKnowledgeItem,
  updateKnowledgeItem,
  type SubTheme,
  type Theme,
  type KnowledgeItem,
} from '../../../../app/front_office/parametre_base_connaissance/knowledgeBaseSlice';
import { useNavigate } from 'react-router-dom';

// ── Couleurs par thème ────────────────────────────────────────────────────

const DOTS = [
  '#6366f1', '#0d9488', '#f59e0b', '#ef4444',
  '#8b5cf6', '#ec4899', '#10b981', '#f97316',
  '#3b82f6', '#14b8a6',
];

// ── Markdown renderer ─────────────────────────────────────────────────────

function renderMarkdown(text: string): React.ReactNode[] {
  const lines = text.split('\n');
  const result: React.ReactNode[] = [];
  let listBuffer: string[] = [];
  let key = 0;

  const flushList = () => {
    if (!listBuffer.length) return;
    result.push(
      <ul key={key++} className="list-disc list-inside space-y-0.5 my-1">
        {listBuffer.map((item, i) => (
          <li key={i} className="text-tableau text-slate-700 leading-relaxed">{item}</li>
        ))}
      </ul>
    );
    listBuffer = [];
  };

  for (const line of lines) {
    if (line.startsWith('### ')) {
      flushList();
      result.push(<p key={key++} className="text-tableau font-semibold text-slate-800 mt-2">{line.slice(4)}</p>);
    } else if (line.startsWith('## ')) {
      flushList();
      result.push(<p key={key++} className="text-sm font-semibold text-slate-900 mt-3">{line.slice(3)}</p>);
    } else if (line.startsWith('# ')) {
      flushList();
      result.push(<p key={key++} className="text-base font-semibold text-slate-900 mt-3">{line.slice(2)}</p>);
    } else if (line.startsWith('- ') || line.startsWith('* ')) {
      listBuffer.push(line.slice(2));
    } else if (line.trim() === '') {
      flushList();
      result.push(<div key={key++} className="h-1" />);
    } else {
      flushList();
      result.push(<p key={key++} className="text-tableau text-slate-700 leading-relaxed">{line}</p>);
    }
  }
  flushList();
  return result;
}

// Extrait lisible (sans #, -, *) pour l'aperçu d'un article
const extrait = (text: string) =>
  text.split('\n').map((l) => l.replace(/^#{1,3}\s+|^[-*]\s+/, '').trim()).filter(Boolean).join(' · ');

// ── Éditeur Markdown ──────────────────────────────────────────────────────

interface MarkdownEditorProps {
  value: string;
  onChange: (val: string) => void;
  rows?: number;
}

const MarkdownEditor: React.FC<MarkdownEditorProps> = ({ value, onChange, rows = 5 }) => {
  const [preview, setPreview] = useState(false);

  const insertSyntax = (syntax: string) => {
    const textarea = document.activeElement as HTMLTextAreaElement;
    if (!textarea || textarea.tagName !== 'TEXTAREA') { onChange(value + syntax); return; }
    const start = textarea.selectionStart;
    const end = textarea.selectionEnd;
    onChange(value.slice(0, start) + syntax + value.slice(end));
    requestAnimationFrame(() => {
      textarea.selectionStart = textarea.selectionEnd = start + syntax.length;
      textarea.focus();
    });
  };

  return (
    <div className="flex flex-col border border-slate-200 rounded-lg overflow-hidden focus-within:border-slate-400 transition-colors">
      <div className="flex items-center gap-0.5 px-2 pt-1.5 pb-1 border-b border-slate-100 bg-slate-50">
        {(['H1', 'H2', 'H3'] as const).map((h) => (
          <button key={h} type="button"
            onClick={() => insertSyntax(`\n${'#'.repeat(parseInt(h[1]))} `)}
            className="px-2 py-0.5 text-2xs font-bold text-slate-600 rounded hover:bg-slate-200 transition-colors"
          >{h}</button>
        ))}
        <span className="w-px h-3 bg-slate-200 mx-1" />
        <button type="button" onClick={() => insertSyntax('\n- ')}
          className="px-2 py-0.5 text-2xs text-slate-500 rounded hover:bg-slate-200 transition-colors">
          • Liste
        </button>
        <div className="flex items-center gap-0.5 ml-auto">
          {(['Éditer', 'Aperçu'] as const).map((label) => (
            <button key={label} type="button" onClick={() => setPreview(label === 'Aperçu')}
              className={`px-2 py-0.5 text-2xs rounded transition-colors
                ${(label === 'Aperçu') === preview
                  ? 'bg-white border border-slate-200 text-slate-700'
                  : 'text-slate-400 hover:text-slate-600'}`}>
              {label}
            </button>
          ))}
        </div>
      </div>
      {preview ? (
        <div className="px-3 py-2 min-h-[80px]">
          {value.trim() ? renderMarkdown(value) : <p className="text-xs text-slate-300 italic">Aucun contenu.</p>}
        </div>
      ) : (
        <textarea
          value={value} onChange={(e) => onChange(e.target.value)} rows={rows}
          placeholder="Contenu..."
          className="w-full px-3 py-2 text-xs bg-transparent focus:outline-none placeholder:text-slate-300 resize-none font-mono leading-relaxed"
        />
      )}
      <div className="flex gap-3 px-3 py-1 border-t border-slate-100 bg-slate-50/50">
        <span className="text-2xs text-slate-300"># Titre</span>
        <span className="text-2xs text-slate-300">## Sous-titre</span>
        <span className="text-2xs text-slate-300">- liste</span>
      </div>
    </div>
  );
};

// ── Carte article (mode édition inline) ──────────────────────────────────

interface ArticleCardProps {
  item: KnowledgeItem;
  accent: string;
  subThemeName: string;
  themes: Theme[];
  onEditSubmit: (data: { theme: string; sousTheme: string; titre: string; contenu: string }) => Promise<void>;
  loadingItems: boolean;
}

const ArticleCard: React.FC<ArticleCardProps> = ({
  item, accent, subThemeName, themes, onEditSubmit, loadingItems,
}) => {
  const [isEditing, setIsEditing] = useState(false);
  const [editTheme, setEditTheme] = useState(item.subTheme.theme.nom);
  const [editThemeLibre, setEditThemeLibre] = useState('');
  const [editSousTheme, setEditSousTheme] = useState(item.subTheme.nom);
  const [editSousThemeLibre, setEditSousThemeLibre] = useState('');
  const [editTitre, setEditTitre] = useState(item.titre);
  const [editContenu, setEditContenu] = useState(item.contenu);
  const [ouvert, setOuvert] = useState(false);

  const themeObj = themes.find((t) => t.nom === editTheme);
  const subThemes = themeObj?.subThemes ?? [];
  const finalTheme = editThemeLibre.trim() || editTheme;
  const finalSousTheme = editSousThemeLibre.trim() || editSousTheme;
  const canSubmit = !!finalTheme && !!finalSousTheme && !!editTitre.trim();

  const handleCancel = () => {
    setIsEditing(false);
    setEditTheme(item.subTheme.theme.nom);
    setEditThemeLibre('');
    setEditSousTheme(item.subTheme.nom);
    setEditSousThemeLibre('');
    setEditTitre(item.titre);
    setEditContenu(item.contenu);
  };

  const handleSubmit = async () => {
    if (!canSubmit) return;
    await onEditSubmit({ theme: finalTheme, sousTheme: finalSousTheme, titre: editTitre.trim(), contenu: editContenu.trim() });
    setIsEditing(false);
  };

  if (isEditing) {
    return (
      <div className="mb-3 flex flex-col gap-3 rounded-lg border border-slate-300 bg-white p-4 shadow-sm">
        {/* Thème */}
        <div className="flex flex-col gap-1.5">
          <label className="text-2xs text-slate-400 uppercase tracking-wider font-medium">Thème</label>
          <div className="flex flex-wrap gap-1.5 mb-1">
            {themes.map((t) => (
              <button key={t.id} type="button"
                onClick={() => { setEditTheme(t.nom); setEditThemeLibre(''); setEditSousTheme(''); setEditSousThemeLibre(''); }}
                className={`px-2.5 py-0.5 rounded-full border text-2xs transition-colors
                  ${editTheme === t.nom && !editThemeLibre
                    ? 'border-slate-400 bg-slate-100 text-slate-700'
                    : 'border-slate-200 text-slate-400 bg-white hover:bg-slate-50'}`}>
                {t.nom}
              </button>
            ))}
          </div>
          <input type="text" placeholder="Ou nouveau thème..."
            value={editThemeLibre}
            onChange={(e) => { setEditThemeLibre(e.target.value); setEditTheme(''); setEditSousTheme(''); setEditSousThemeLibre(''); }}
            className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg focus:outline-none focus:border-slate-400 placeholder:text-slate-300 text-slate-800"
          />
        </div>
        {/* Sous-thème */}
        <div className="flex flex-col gap-1.5">
          <label className="text-2xs text-slate-400 uppercase tracking-wider font-medium">Sous-thème</label>
          {subThemes.length > 0 && !editThemeLibre && (
            <div className="flex flex-wrap gap-1.5 mb-1">
              {subThemes.map((s) => (
                <button key={s.id} type="button"
                  onClick={() => { setEditSousTheme(s.nom); setEditSousThemeLibre(''); }}
                  className={`px-2.5 py-0.5 rounded-full border text-2xs transition-colors
                    ${editSousTheme === s.nom && !editSousThemeLibre
                      ? 'border-slate-400 bg-slate-100 text-slate-700'
                      : 'border-slate-200 text-slate-400 bg-white hover:bg-slate-50'}`}>
                  {s.nom}
                </button>
              ))}
            </div>
          )}
          <input type="text" placeholder="Ou nouveau sous-thème..."
            value={editSousThemeLibre}
            onChange={(e) => { setEditSousThemeLibre(e.target.value); setEditSousTheme(''); }}
            className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg focus:outline-none focus:border-slate-400 placeholder:text-slate-300 text-slate-800"
          />
        </div>
        {/* Titre */}
        <div className="flex flex-col gap-1">
          <label className="text-2xs text-slate-400 uppercase tracking-wider font-medium">Titre</label>
          <input type="text" placeholder="Titre de l'article..."
            value={editTitre} onChange={(e) => setEditTitre(e.target.value)}
            className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg focus:outline-none focus:border-slate-400 placeholder:text-slate-300 text-slate-800"
          />
        </div>
        {/* Contenu */}
        <div className="flex flex-col gap-1 flex-1">
          <label className="text-2xs text-slate-400 uppercase tracking-wider font-medium">Contenu</label>
          <MarkdownEditor value={editContenu} onChange={setEditContenu} rows={5} />
        </div>
        {/* Actions */}
        <div className="flex justify-end gap-2 pt-1">
          <button type="button" onClick={handleCancel}
            className="px-3 py-1.5 text-xs border border-slate-200 rounded-lg text-slate-500 hover:bg-slate-50 transition-colors">
            Annuler
          </button>
          <button type="button" onClick={handleSubmit} disabled={!canSubmit || loadingItems}
            className={`px-3 py-1.5 text-xs rounded-lg transition-colors
              ${canSubmit && !loadingItems
                ? 'bg-slate-900 text-white hover:bg-slate-700'
                : 'bg-slate-100 text-slate-400 cursor-not-allowed'}`}>
            {loadingItems ? 'Enregistrement...' : 'Modifier'}
          </button>
        </div>
      </div>
    );
  }

  const date = new Date(item.updatedAt ?? item.createdAt);
  return (
    <article className="group relative mb-3 overflow-hidden rounded-lg border border-slate-200 bg-white shadow-sm transition-shadow hover:shadow-md">
      <span className="absolute inset-y-0 left-0 w-1" style={{ background: accent }} aria-hidden="true" />
      <div className="py-3.5 pl-5 pr-4">
        <div className="flex items-start gap-3">
          <button type="button" onClick={() => setOuvert((o) => !o)} aria-expanded={ouvert} className="min-w-0 flex-1 text-left">
            <h3 className="text-sm font-semibold text-slate-900 group-hover:text-slate-950">{item.titre}</h3>
            {!ouvert && (
              <p className="mt-1 line-clamp-2 text-tableau leading-relaxed text-slate-500">
                {extrait(item.contenu) || <span className="italic text-slate-400">Aucun contenu</span>}
              </p>
            )}
          </button>
          <div className="flex shrink-0 items-center gap-1">
            <button type="button" onClick={() => setOuvert((o) => !o)}
              className="h-8 rounded-md px-2.5 text-xs font-medium text-slate-600 hover:bg-slate-100">
              {ouvert ? 'Réduire' : 'Lire'}
            </button>
            <button type="button" onClick={(e) => { e.stopPropagation(); setIsEditing(true); }} title="Modifier l'article"
              className="h-8 rounded-md border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-600 hover:border-slate-300 hover:bg-slate-50">
              Modifier
            </button>
          </div>
        </div>

        {ouvert && (
          <div className="mt-3 border-t border-slate-100 pt-3">
            {item.contenu.trim() ? renderMarkdown(item.contenu) : <p className="text-tableau italic text-slate-400">Aucun contenu.</p>}
          </div>
        )}

        <div className="mt-3 flex items-center gap-2 text-2xs text-slate-500">
          <span className="rounded-full bg-slate-100 px-2 py-0.5 font-medium text-slate-600">{subThemeName}</span>
          <span className="text-slate-300">·</span>
          <span>Mis à jour le {date.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' })}</span>
        </div>
      </div>
    </article>
  );
};

// ── Hook auto-sélection ───────────────────────────────────────────────────

function useAutoSelectFirstSubTheme(
  themes: Theme[],
  selectedTheme: string | null,
  selectedSubTheme: string | null,
  dispatch: AppDispatch,
) {
  // `selectedSubTheme` est volontairement absent des deps : ce n'est pas un oubli, mais ça repose
  // sur le fait que `setSelectedTheme` (knowledgeBaseSlice) remet toujours `selectedSubTheme` à
  // `null` en même temps, et que `handleSelectSubTheme` ne le fixe qu'à un sous-thème du thème
  // courant. Le seul cas à revalider (changement de thème) est donc déjà couvert par
  // `selectedTheme`. Si ce couplage change dans le reducer, cet effet peut se retrouver avec une
  // valeur de `selectedSubTheme` obsolète sans le savoir — à revérifier si `knowledgeBaseSlice`
  // est modifié.
  useEffect(() => {
    if (!selectedTheme) return;
    const themeObj = themes.find((t) => t.nom === selectedTheme);
    if (!themeObj || !themeObj.subThemes.length) return;
    const belongs = themeObj.subThemes.some((s) => s.nom === selectedSubTheme);
    if (!belongs) dispatch(setSelectedSubTheme(themeObj.subThemes[0].nom));
  }, [selectedTheme, themes]); // eslint-disable-line react-hooks/exhaustive-deps
}

// ── Page principale ───────────────────────────────────────────────────────

const PageBaseConnaissance = () => {
  const dispatch = useDispatch<AppDispatch>();
  const navigate = useNavigate();

  const {
    themes, items, selectedTheme, selectedSubTheme,
    loadingThemes, loadingItems, error,
  } = useSelector((state: RootState) => state.knowledgeBase);

  const [showInlineForm, setShowInlineForm] = useState(false);
  const [formSubTheme, setFormSubTheme] = useState('');
  const [formSubThemeLibre, setFormSubThemeLibre] = useState('');
  const [formTitre, setFormTitre] = useState('');
  const [formContenu, setFormContenu] = useState('');

  const [showNewThemeInput, setShowNewThemeInput] = useState(false);
  const [newThemeValue, setNewThemeValue] = useState('');
  const [savingTheme, setSavingTheme] = useState(false);
  const [recherche, setRecherche] = useState('');

  useEffect(() => { dispatch(fetchThemes()); }, [dispatch]);

  // `selectedTheme` absent des deps volontairement : `selectedTheme` démarre à `null` et n'est
  // jamais remis à `null`/`''` ailleurs dans `knowledgeBaseSlice` une fois fixé, donc
  // `!selectedTheme` ne peut être vrai qu'avant la toute première sélection — un cas déjà couvert
  // par `themes` qui se peuple. Comme ci-dessus, à revérifier si le reducer change.
  useEffect(() => {
    if (themes.length > 0 && !selectedTheme) dispatch(setSelectedTheme(themes[0].nom));
  }, [themes]); // eslint-disable-line react-hooks/exhaustive-deps

  useAutoSelectFirstSubTheme(themes, selectedTheme, selectedSubTheme, dispatch);

  useEffect(() => {
    if (selectedTheme && selectedSubTheme)
      dispatch(fetchKnowledgeItems({ theme: selectedTheme, sousTheme: selectedSubTheme }));
  }, [dispatch, selectedTheme, selectedSubTheme]);

  useEffect(() => {
    setShowInlineForm(false);
    setFormSubTheme(''); setFormSubThemeLibre(''); setFormTitre(''); setFormContenu('');
  }, [selectedSubTheme, selectedTheme]);

  const handleSelectTheme = (name: string) => dispatch(setSelectedTheme(name));

  const handleSelectSubTheme = (sub: SubTheme, parent: Theme) => {
    if (selectedTheme !== parent.nom) dispatch(setSelectedTheme(parent.nom));
    dispatch(setSelectedSubTheme(sub.nom));
  };

  const handleInlineSubmit = async () => {
    const finalSousTheme = formSubThemeLibre.trim() || formSubTheme;
    if (!selectedTheme || !finalSousTheme || !formTitre.trim()) return;
    const result = await dispatch(createKnowledgeItem({
      theme: selectedTheme, sousTheme: finalSousTheme,
      titre: formTitre.trim(), contenu: formContenu.trim(),
    }));
    if (createKnowledgeItem.fulfilled.match(result)) {
      setShowInlineForm(false);
      setFormSubTheme(''); setFormSubThemeLibre(''); setFormTitre(''); setFormContenu('');
      dispatch(fetchThemes());
      if (selectedTheme && selectedSubTheme)
        dispatch(fetchKnowledgeItems({ theme: selectedTheme, sousTheme: selectedSubTheme }));
    }
  };

  const handleEditSubmit = async (
    data: { theme: string; sousTheme: string; titre: string; contenu: string },
    itemId: string,
  ) => {
    const result = await dispatch(updateKnowledgeItem({ id: itemId, ...data }));
    if (updateKnowledgeItem.fulfilled.match(result)) {
      dispatch(fetchThemes());
      if (selectedTheme && selectedSubTheme)
        dispatch(fetchKnowledgeItems({ theme: selectedTheme, sousTheme: selectedSubTheme }));
    }
  };

  const handleNewThemeKeyDown = async (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Escape') { setShowNewThemeInput(false); setNewThemeValue(''); return; }
    if (e.key !== 'Enter') return;
    const nom = newThemeValue.trim();
    if (!nom) return;
    setSavingTheme(true);
    try {
      await dispatch(createKnowledgeItem({ theme: nom, sousTheme: 'Général', titre: 'Premier article', contenu: '' }));
      await dispatch(fetchThemes());
      dispatch(setSelectedTheme(nom));
    } finally {
      setSavingTheme(false);
      setShowNewThemeInput(false);
      setNewThemeValue('');
    }
  };

  const activeTabTheme = themes.find((t) => t.nom === selectedTheme);
  const themeIdx = themes.findIndex((t) => t.nom === selectedTheme);
  const accent = DOTS[themeIdx % DOTS.length];
  const inlineFormCanSubmit = !!selectedTheme && !!(formSubThemeLibre.trim() || formSubTheme) && !!formTitre.trim();
  // Recherche dans les articles du sous-thème affiché (titre + contenu)
  const q = recherche.trim().toLowerCase();
  const articles = q ? items.filter((i) => i.titre.toLowerCase().includes(q) || i.contenu.toLowerCase().includes(q)) : items;
  const champCls = 'w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-tableau text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-slate-200';

  return (
    <div className="flex h-full flex-col overflow-hidden bg-slate-50 font-sans text-sm text-slate-900">

      {/* ── En-tête ── */}
      <header className="z-10 shrink-0 border-b border-slate-200 bg-white px-6 py-4">
        <div className="mx-auto flex max-w-[1600px] flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <button type="button" onClick={() => navigate(-1)} title="Retour"
              className="rounded-lg p-2 text-slate-400 transition-all hover:bg-slate-100 hover:text-slate-900">
              <span aria-hidden="true" className="text-lg leading-none">←</span>
            </button>
            <div>
              <h1 className="text-lg font-semibold tracking-tight text-slate-900">Base de connaissance</h1>
              <p className="text-xs text-slate-500">Procédures et articles de référence, organisés par thèmes.</p>
            </div>
          </div>
          <div className="relative min-w-[240px] max-w-md flex-1">
            <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" aria-hidden="true">⌕</span>
            <input type="text" value={recherche} onChange={(e) => setRecherche(e.target.value)}
              placeholder={selectedSubTheme ? `Rechercher dans « ${selectedSubTheme} »…` : 'Rechercher un article…'}
              className="h-10 w-full rounded-lg border border-slate-200 bg-slate-50 pl-9 pr-9 text-sm outline-none transition-all focus:bg-white focus:ring-2 focus:ring-slate-200" />
            {recherche && (
              <button type="button" onClick={() => setRecherche('')} title="Effacer"
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700">✕</button>
            )}
          </div>
          <button type="button" onClick={() => setShowInlineForm(true)} disabled={!selectedTheme}
            className="h-10 rounded-lg bg-slate-900 px-4 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-40">
            + Nouvel article
          </button>
        </div>
      </header>

      <div className="mx-auto flex w-full max-w-[1600px] flex-1 overflow-hidden">

        {/* ── Colonne des thèmes ── */}
        <aside className="flex w-64 shrink-0 flex-col overflow-y-auto border-r border-slate-200 bg-white py-4">
          <p className="mb-2 px-5 text-2xs font-semibold uppercase tracking-wide text-slate-400">Thèmes</p>
          {loadingThemes && <p className="px-5 text-xs text-slate-400">Chargement…</p>}
          <nav className="flex flex-col gap-0.5 px-2">
            {themes.map((theme, idx) => {
              const actif = selectedTheme === theme.nom;
              return (
                <div key={theme.id}>
                  <button type="button" onClick={() => handleSelectTheme(theme.nom)}
                    className={`flex w-full items-center gap-2.5 rounded-md px-3 py-2 text-left text-tableau transition-colors ${
                      actif ? 'bg-slate-100 font-semibold text-slate-900' : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'}`}>
                    <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: DOTS[idx % DOTS.length] }} />
                    <span className="flex-1 truncate" title={theme.nom}>{theme.nom}</span>
                    <span className="text-2xs font-normal text-slate-400">{theme.subThemes.length}</span>
                  </button>
                  {actif && theme.subThemes.length > 0 && (
                    <div className="mb-1 ml-[22px] mt-0.5 flex flex-col border-l border-slate-200 pl-2">
                      {theme.subThemes.map((sub) => {
                        const subActif = selectedSubTheme === sub.nom;
                        return (
                          <button key={sub.id} type="button" onClick={() => handleSelectSubTheme(sub, theme)}
                            className={`truncate rounded-md px-2.5 py-1.5 text-left text-xs transition-colors ${
                              subActif ? 'bg-slate-900 font-medium text-white' : 'text-slate-500 hover:bg-slate-50 hover:text-slate-800'}`}
                            title={sub.nom}>
                            {sub.nom}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </nav>

          <div className="mt-3 px-2">
            {showNewThemeInput ? (
              <div className="flex items-center gap-1 rounded-md border border-dashed border-slate-300 bg-slate-50 px-3 py-2">
                <input
                  autoFocus type="text" value={newThemeValue} disabled={savingTheme}
                  onChange={(e) => setNewThemeValue(e.target.value)}
                  onKeyDown={handleNewThemeKeyDown}
                  onBlur={() => { setShowNewThemeInput(false); setNewThemeValue(''); }}
                  placeholder="Nom du thème, puis Entrée"
                  className="flex-1 bg-transparent text-tableau text-slate-800 placeholder:text-slate-400 focus:outline-none"
                />
              </div>
            ) : (
              <button type="button" onClick={() => setShowNewThemeInput(true)}
                className="w-full rounded-md border border-dashed border-slate-200 px-3 py-2 text-left text-tableau text-slate-400 transition-colors hover:border-slate-300 hover:text-slate-600">
                + Nouveau thème
              </button>
            )}
          </div>
        </aside>

        {/* ── Articles ── */}
        <main className="min-h-0 flex-1 overflow-y-auto px-6 py-5">
        {error && (
          <div className="mb-4 rounded-lg border border-red-100 bg-red-50 px-4 py-3 text-tableau text-red-600">{error}</div>
        )}

        {selectedSubTheme && (
          <div className="mb-4 flex items-center justify-between gap-3">
            <div>
              <p className="text-xs text-slate-400">{selectedTheme}</p>
              <h2 className="text-base font-semibold text-slate-900">
                {selectedSubTheme}
                <span className="ml-2 text-sm font-normal text-slate-400">
                  {loadingItems ? 'Chargement…' : `${articles.length} article${articles.length !== 1 ? 's' : ''}${q ? ` sur ${items.length}` : ''}`}
                </span>
              </h2>
            </div>
          </div>
        )}

        {/* Formulaire inline */}
        {showInlineForm && (
          <div className="mb-4 flex flex-col gap-3 rounded-lg border border-slate-300 bg-white p-4 shadow-sm">
            <p className="text-sm font-semibold text-slate-900">Nouvel article · {selectedTheme}</p>
            <div className="flex flex-col gap-1.5">
              <label className="text-2xs text-slate-400 uppercase tracking-wider font-medium">Sous-thème</label>
              {activeTabTheme && activeTabTheme.subThemes.length > 0 && (
                <div className="flex flex-wrap gap-1.5 mb-1">
                  {activeTabTheme.subThemes.map((s) => (
                    <button key={s.id} type="button"
                      onClick={() => { setFormSubTheme(s.nom); setFormSubThemeLibre(''); }}
                      className={`px-2.5 py-0.5 rounded-full border text-2xs transition-colors
                        ${formSubTheme === s.nom && !formSubThemeLibre
                          ? 'border-slate-400 bg-white text-slate-700'
                          : 'border-slate-200 text-slate-400 bg-white hover:bg-slate-50'}`}>
                      {s.nom}
                    </button>
                  ))}
                </div>
              )}
              <input type="text" placeholder="Ou nouveau sous-thème..."
                value={formSubThemeLibre}
                onChange={(e) => { setFormSubThemeLibre(e.target.value); setFormSubTheme(''); }}
                className={champCls}
              />
            </div>
            <div className="flex flex-col gap-1">
              <label className="text-2xs text-slate-400 uppercase tracking-wider font-medium">Titre</label>
              <input type="text" placeholder="Titre de l'article..."
                value={formTitre} onChange={(e) => setFormTitre(e.target.value)}
                className={champCls}
              />
            </div>
            <div className="flex flex-col gap-1 flex-1">
              <label className="text-2xs text-slate-400 uppercase tracking-wider font-medium">Contenu</label>
              <MarkdownEditor value={formContenu} onChange={setFormContenu} rows={5} />
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setShowInlineForm(false)}
                className="px-3 py-1.5 text-xs border border-slate-200 rounded-lg text-slate-500 hover:bg-white transition-colors">
                Annuler
              </button>
              <button type="button" onClick={handleInlineSubmit}
                disabled={!inlineFormCanSubmit || loadingItems}
                className={`px-3 py-1.5 text-xs rounded-lg transition-colors
                  ${inlineFormCanSubmit && !loadingItems
                    ? 'bg-slate-900 text-white hover:bg-slate-700'
                    : 'bg-slate-100 text-slate-400 cursor-not-allowed'}`}>
                {loadingItems ? 'Enregistrement...' : 'Ajouter'}
              </button>
            </div>
          </div>
        )}

        {/* Liste articles */}
        {loadingItems && (
          <div className="flex flex-col gap-3">
            {[1, 2, 3].map((n) => (
              <div key={n} className="h-16 rounded-lg bg-slate-100 animate-pulse" />
            ))}
          </div>
        )}

        {!loadingItems && articles.map((item) => (
          <ArticleCard
            key={item.id}
            item={item}
            accent={accent}
            subThemeName={selectedSubTheme ?? ''}
            themes={themes}
            onEditSubmit={(data) => handleEditSubmit(data, item.id)}
            loadingItems={loadingItems}
          />
        ))}

        {!loadingItems && !showInlineForm && selectedSubTheme && articles.length === 0 && !error && (
          <div className="flex flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-slate-300 bg-white py-14 text-slate-400">
            <p className="text-tableau">{q ? `Aucun article ne correspond à « ${recherche} ».` : 'Aucun article dans ce sous-thème.'}</p>
            {!q && (
              <button type="button" onClick={() => setShowInlineForm(true)}
                className="rounded-md border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50">
                + Écrire le premier article
              </button>
            )}
          </div>
        )}

        {!selectedSubTheme && !loadingItems && (
          <div className="flex flex-col items-center justify-center py-16 text-slate-400">
            <p className="text-tableau">Choisissez un thème puis un sous-thème dans la colonne de gauche.</p>
          </div>
        )}
        </main>
      </div>
    </div>
  );
};

export default PageBaseConnaissance;