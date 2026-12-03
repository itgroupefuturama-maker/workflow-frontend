import React, { useEffect, useMemo, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { fetchEvolutionByYear } from '../../../../app/front_office/parametre_dashboard/dashboardSlice';
import type { ModuleEvolution, MoisEvolution } from '../../../../app/front_office/parametre_dashboard/dashboardSlice';
import type { AppDispatch, RootState } from '../../../../app/store';
import { FiArrowLeft, FiAlertCircle, FiRefreshCw } from 'react-icons/fi';
import { useNavigate } from 'react-router-dom';
import {
  Chart as ChartJS,
  CategoryScale, LinearScale, BarElement, LineElement,
  PointElement, ArcElement, Filler, Tooltip, Legend,
} from 'chart.js';
import { Bar, Line, Doughnut } from 'react-chartjs-2';

ChartJS.register(
  CategoryScale, LinearScale, BarElement, LineElement,
  PointElement, ArcElement, Filler, Tooltip, Legend
);

// ─── Constantes ───────────────────────────────────────────────

const MOIS_LABELS = [
  'Jan', 'Fév', 'Mar', 'Avr', 'Mai', 'Jun',
  'Jul', 'Aoû', 'Sep', 'Oct', 'Nov', 'Déc',
];

const MODULE_COLORS: Record<string, string> = {
  ticketing:   '#3B82F6',
  hotel:       '#10B981',
  visa:        '#F59E0B',
  assurance:   '#8B5CF6',
  attestation: '#EF4444',
};

const getModuleColor = (name: string) =>
  MODULE_COLORS[name.toLowerCase()] ?? '#6B7280';

// Couleur de l'année de référence + palette pour les années de comparaison (max 4)
const REFERENCE_YEAR_COLOR = '#3B82F6';
const COMPARISON_YEAR_COLORS = ['#9CA3AF', '#F59E0B', '#10B981', '#8B5CF6'];
const MAX_COMPARISON_YEARS = 4;

// Repli stable (redux-persist peut restaurer un state antérieur à l'ajout de ces champs).
const EMPTY_EVOLUTION_BY_YEAR: Record<number, MoisEvolution[]> = {};
const EMPTY_LOADING_YEARS: Record<number, boolean> = {};
const EMPTY_ERROR_YEARS: Record<number, string | null> = {};

const hexToRgba = (hex: string, alpha: number) => {
  const clean = hex.replace('#', '');
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean;
  const bigint = parseInt(full, 16);
  const r = (bigint >> 16) & 255;
  const g = (bigint >> 8) & 255;
  const b = bigint & 255;
  return `rgba(${r},${g},${b},${alpha})`;
};

const formatMoney = (value: number) =>
  new Intl.NumberFormat('fr-FR', {
    style: 'currency', currency: 'MGA', maximumFractionDigits: 0,
  }).format(value);

const TABS = [
  { id: 'dossiers',  label: 'Dossiers' },
  { id: 'financier', label: 'CA · Commission · Engagement' },
  { id: 'ca_detail', label: 'CA par prestation' },
  { id: 'fc_detail', label: 'Engagement par prestation' },
];

// ─── Options Chart.js ─────────────────────────────────────────

const baseOptions = {
  responsive: true,
  maintainAspectRatio: false,
  plugins: {
    legend: { display: false },
    tooltip: { mode: 'index' as const, intersect: false },
  },
  scales: {
    x: {
      grid: { color: '#f1f5f9' },
      ticks: { font: { size: 11 }, color: '#94a3b8', autoSkip: false, maxRotation: 0 },
    },
    y: {
      grid: { color: '#f1f5f9' },
      ticks: { font: { size: 11 }, color: '#94a3b8' },
    },
  },
};

const moneyOptions = {
  ...baseOptions,
  plugins: {
    ...baseOptions.plugins,
    tooltip: {
      mode: 'index' as const,
      intersect: false,
      callbacks: {
        label: (ctx: any) =>
          `${ctx.dataset.label}: ${formatMoney(ctx.parsed.y)}`,
      },
    },
  },
};

const financierMonthOptions = {
  ...moneyOptions,
  indexAxis: 'y' as const,
  scales: {
    x: {
      grid: { color: '#f1f5f9' },
      ticks: {
        font: { size: 11 },
        callback: (v: any) => {
          if (v >= 1_000_000) return `${(v / 1_000_000).toFixed(1)}M`;
          if (v >= 1_000)     return `${(v / 1_000).toFixed(0)}k`;
          return v;
        },
      },
    },
    y: {
      grid: { color: '#f1f5f9' },
      ticks: { font: { size: 11 }, color: '#94a3b8' },
    },
  },
};

const donutOptions = {
  responsive: true,
  maintainAspectRatio: false,
  cutout: '62%',
  plugins: {
    legend: {
      display: true,
      position: 'right' as const,
      labels: { font: { size: 11 }, color: '#475569', boxWidth: 10, padding: 10, usePointStyle: true },
    },
    tooltip: {
      callbacks: {
        label: (ctx: any) =>
          `${ctx.label}: ${ctx.parsed} dossier${ctx.parsed > 1 ? 's' : ''}`,
      },
    },
  },
};

const donutMoneyOptions = {
  responsive: true,
  maintainAspectRatio: false,
  cutout: '62%',
  plugins: {
    legend: {
      display: true,
      position: 'right' as const,
      labels: { font: { size: 11 }, color: '#475569', boxWidth: 10, padding: 10, usePointStyle: true },
    },
    tooltip: {
      callbacks: {
        label: (ctx: any) =>
          `${ctx.label}: ${formatMoney(Number(ctx.raw))}`,
      },
    },
  },
};

// ─── Sous-composants ──────────────────────────────────────────

interface KpiCardProps {
  label: string;
  value: string;
  sub: string;
  colorHex: string;
}

const KpiCard: React.FC<KpiCardProps> = ({ label, value, sub, colorHex }) => (
  <div className="rounded-lg border border-slate-200 bg-white px-3 py-2.5 shadow-sm">
    <p className="flex items-center gap-1.5 text-2xs font-medium uppercase tracking-wide text-slate-400">
      <span className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: colorHex }} />
      <span className="truncate">{label}</span>
    </p>
    <p className="mt-1 truncate text-xl font-semibold tabular-nums text-slate-900">{value}</p>
    <p className="mt-0.5 text-2xs text-slate-400">{sub}</p>
  </div>
);

interface LegendItemProps { color: string; label: string; dashed?: boolean; }
const LegendItem: React.FC<LegendItemProps> = ({ color, label, dashed }) => (
  <span className="flex items-center gap-1.5 text-2xs text-slate-500">
    <span
      className="inline-block w-2.5 h-2.5 rounded-sm"
      style={{
        background: color,
        border: dashed ? `1px dashed ${color}` : undefined,
      }}
    />
    {label}
  </span>
);

interface ChartCardProps {
  title: string;
  subtitle?: string;
  legend?: React.ReactNode;
  children: React.ReactNode;
  height?: number;
}
const ChartCard: React.FC<ChartCardProps> = ({
  title, subtitle, legend, children, height = 260,
}) => (
  <div className="rounded-lg border border-slate-200 bg-white p-4 shadow-sm">
    <div className="mb-2 flex flex-wrap items-start justify-between gap-x-4 gap-y-1">
      <div>
        <p className="text-tableau font-semibold text-slate-800">{title}</p>
        {subtitle && <p className="mt-0.5 text-xs text-slate-400">{subtitle}</p>}
      </div>
      {legend && <div className="flex flex-wrap gap-3">{legend}</div>}
    </div>
    <div style={{ position: 'relative', height }}>
      {children}
    </div>
  </div>
);

// ─── COMPOSANT FILTRAGE : ANNÉES + PLAGE DE MOIS ───────────────

interface YearFilterProps {
  referenceYear: number;
  referenceYearOptions: number[];
  onReferenceYearChange: (year: number) => void;
  comparisonYears: number[];
  comparisonYearOptions: number[];
  onToggleComparisonYear: (year: number) => void;
  customStart: number;
  customEnd: number;
  onCustomRangeChange: (start: number, end: number) => void;
  colorOf: (year: number) => string;
}

const YearFilter: React.FC<YearFilterProps> = ({
  referenceYear,
  referenceYearOptions,
  onReferenceYearChange,
  comparisonYears,
  comparisonYearOptions,
  onToggleComparisonYear,
  customStart,
  customEnd,
  onCustomRangeChange,
  colorOf,
}) => {
  const comparisonLimitReached = comparisonYears.length >= MAX_COMPARISON_YEARS;
  const selectCls = 'h-8 cursor-pointer rounded-md border border-slate-200 bg-white px-2 text-xs text-slate-700 focus:outline-none focus:ring-2 focus:ring-slate-200';

  // Le mois de début prend toujours le 1er jour, le mois de fin son dernier jour
  // (28/29/30/31 selon le mois et l'année de référence, pour gérer les années bissextiles).
  const getLastDayOfMonth = (monthIndex: number) => new Date(referenceYear, monthIndex + 1, 0).getDate();
  const lastDayEnd = getLastDayOfMonth(customEnd);

  return (
    <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
      {/* Année de référence */}
      <label className="flex items-center gap-2 text-2xs font-medium text-slate-500">
        Année
        <select value={referenceYear} onChange={(e) => onReferenceYearChange(parseInt(e.target.value, 10))} className={`${selectCls} font-semibold`}>
          {referenceYearOptions.map((y) => <option key={y} value={y}>{y}</option>)}
        </select>
      </label>

      {/* Années de comparaison */}
      <div className="flex flex-wrap items-center gap-1.5" title={`Jusqu'à ${MAX_COMPARISON_YEARS} années antérieures à ${referenceYear}`}>
        <span className="mr-0.5 text-2xs font-medium text-slate-500">Comparer avec</span>
        {comparisonYearOptions.slice(0, 6).map((y) => {
          const active = comparisonYears.includes(y);
          const disabled = !active && comparisonLimitReached;
          return (
            <button key={y} type="button" disabled={disabled} onClick={() => onToggleComparisonYear(y)}
              className={[
                'flex h-7 items-center gap-1.5 rounded-full border px-2.5 text-xs font-medium transition-colors',
                active ? 'border-slate-900 bg-slate-900 text-white'
                  : disabled ? 'cursor-not-allowed border-slate-100 text-slate-300'
                    : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:text-slate-900',
              ].join(' ')}>
              {active && <span className="h-1.5 w-1.5 rounded-full" style={{ background: colorOf(y) }} />}
              {y}
            </button>
          );
        })}
      </div>

      {/* Plage de mois */}
      <div className="flex items-center gap-2 text-2xs font-medium text-slate-500">
        Du
        <select value={customStart} onChange={(e) => onCustomRangeChange(parseInt(e.target.value, 10), customEnd)} className={selectCls}>
          {MOIS_LABELS.map((label, index) => <option key={index} value={index}>1 {label}</option>)}
        </select>
        au
        <select value={customEnd} onChange={(e) => onCustomRangeChange(customStart, parseInt(e.target.value, 10))} className={selectCls}>
          {MOIS_LABELS.map((label, index) => <option key={index} value={index}>{getLastDayOfMonth(index)} {label}</option>)}
        </select>
      </div>

      <p className="ml-auto text-xs text-slate-400">
        Période : <span className="font-medium text-slate-700">1 {MOIS_LABELS[customStart]} – {lastDayEnd} {MOIS_LABELS[customEnd]} {referenceYear}</span>
      </p>
    </div>
  );
};

// ─── Composant principal ──────────────────────────────────────

const PageTableauBord: React.FC = () => {
  const dispatch = useDispatch<AppDispatch>();
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState('dossiers');

  const currentYearActual  = new Date().getFullYear();
  const currentMonthActual = new Date().getMonth();

  const [referenceYear, setReferenceYear] = useState<number>(currentYearActual);
  const [comparisonYears, setComparisonYears] = useState<number[]>([currentYearActual - 1]);
  const [customStart, setCustomStart] = useState<number>(0);
  const [customEnd, setCustomEnd] = useState<number>(
    currentYearActual === referenceYear ? currentMonthActual : 11
  );

  const referenceYearOptions = useMemo(
    () => Array.from({ length: 11 }, (_, i) => currentYearActual - i),
    [currentYearActual]
  );
  const comparisonYearOptions = useMemo(
    () => Array.from({ length: 15 }, (_, i) => referenceYear - 1 - i),
    [referenceYear]
  );

  // Empêche qu'une année de comparaison devienne >= à l'année de référence
  const handleReferenceYearChange = (year: number) => {
    setReferenceYear(year);
    setComparisonYears((prev) => prev.filter((y) => y < year));
  };

  const handleToggleComparisonYear = (year: number) => {
    setComparisonYears((prev) => {
      if (prev.includes(year)) return prev.filter((y) => y !== year);
      if (prev.length >= MAX_COMPARISON_YEARS) return prev;
      return [...prev, year];
    });
  };

  const {
    evolutionByYear: evolutionByYearRaw,
    loadingYears: loadingYearsRaw,
    errorYears: errorYearsRaw,
  } = useSelector((state: RootState) => state.dashboard);
  const evolutionByYear = evolutionByYearRaw ?? EMPTY_EVOLUTION_BY_YEAR;
  const loadingYears = loadingYearsRaw ?? EMPTY_LOADING_YEARS;
  const errorYears = errorYearsRaw ?? EMPTY_ERROR_YEARS;

  // Années effectivement affichées : référence en tête, puis comparaisons triées (plus récente d'abord)
  const sortedYears = useMemo(() => {
    const comps = [...comparisonYears].sort((a, b) => b - a);
    return [referenceYear, ...comps];
  }, [referenceYear, comparisonYears]);

  useEffect(() => {
    sortedYears.forEach((y) => {
      if (!evolutionByYear[y] && !loadingYears[y]) {
        dispatch(fetchEvolutionByYear(y));
      }
    });
  }, [dispatch, sortedYears, evolutionByYear, loadingYears]);

  const getYearColor = (year: number) => {
    if (year === referenceYear) return REFERENCE_YEAR_COLOR;
    const idx = comparisonYears.slice().sort((a, b) => b - a).indexOf(year);
    return COMPARISON_YEAR_COLORS[idx % COMPARISON_YEAR_COLORS.length];
  };

  const isLoading = sortedYears.some((y) => loadingYears[y] || (!evolutionByYear[y] && !errorYears[y]));
  const hasError  = sortedYears.some((y) => errorYears[y]);
  const errorMessage = sortedYears.map((y) => errorYears[y]).find(Boolean) ?? null;

  const filteredLabels = MOIS_LABELS.slice(customStart, customEnd + 1);
  const moisLabel = MOIS_LABELS[customEnd];

  const getFilteredForYear = (y: number) =>
    (evolutionByYear[y] ?? []).slice(customStart, customEnd + 1);
  const getMonthDataForYear = (y: number) => (evolutionByYear[y] ?? [])[customEnd];

  const cumul = (arr: number[]) => {
    let s = 0;
    return arr.map((v) => (s += v));
  };

  // ── Section Dossiers ──
  const dossiersByYear = sortedYears.map((y) => {
    const monthly = getFilteredForYear(y).map((m) => m.dossiers);
    return {
      year: y,
      color: getYearColor(y),
      monthly,
      cumulative: cumul(monthly),
      total: monthly.reduce((a, b) => a + b, 0),
      month: getMonthDataForYear(y)?.dossiers ?? 0,
    };
  });

  const dossierBarData = {
    labels: filteredLabels,
    datasets: dossiersByYear.map((d) => ({
      label: `${d.year}`,
      data: d.monthly,
      backgroundColor: d.color,
      borderRadius: 4,
      borderSkipped: false as const,
    })),
  };

  const dossierLineData = {
    labels: filteredLabels,
    datasets: dossiersByYear.map((d) => ({
      label: `${d.year}`,
      data: d.cumulative,
      borderColor: d.color,
      backgroundColor: hexToRgba(d.color, d.year === referenceYear ? 0.08 : 0),
      fill: d.year === referenceYear,
      tension: 0.4,
      pointRadius: d.year === referenceYear ? 3 : 2,
      pointBackgroundColor: d.color,
      borderDash: d.year === referenceYear ? undefined : [5, 4] as [number, number],
    })),
  };

  // ── Modules du mois sélectionné, par année ──
  const modulesByYearMonth: Record<number, ModuleEvolution[]> = {};
  sortedYears.forEach((y) => {
    modulesByYearMonth[y] = getMonthDataForYear(y)?.modules ?? [];
  });

  const moduleNamesMonth = Array.from(
    new Set(sortedYears.flatMap((y) => modulesByYearMonth[y].map((m) => m.moduleName)))
  );

  const buildDonutDataForYear = (y: number, field: 'nombreDossiers' | 'chiffreAffaire' | 'engagementFournisseur') => ({
    labels: moduleNamesMonth,
    datasets: [{
      data: moduleNamesMonth.map((name) =>
        modulesByYearMonth[y].find((m) => m.moduleName === name)?.[field] ?? 0
      ),
      backgroundColor: moduleNamesMonth.map(getModuleColor),
      borderWidth: 2,
      borderColor: '#fff',
      hoverOffset: 6,
    }],
  });

  // ── Section Financier ──
  const financierByYear = sortedYears.map((y) => {
    const data = getFilteredForYear(y);
    const ca   = data.map((m) => m.ca);
    const fc   = data.map((m) => m.fc);
    const comm = data.map((m) => m.commission);
    return {
      year: y,
      color: getYearColor(y),
      ca, fc, comm,
      totalCA:   ca.reduce((a, b) => a + b, 0),
      totalFC:   fc.reduce((a, b) => a + b, 0),
      totalComm: comm.reduce((a, b) => a + b, 0),
      monthCA:   getMonthDataForYear(y)?.ca ?? 0,
      monthFC:   getMonthDataForYear(y)?.fc ?? 0,
      monthComm: getMonthDataForYear(y)?.commission ?? 0,
    };
  });

  const referenceFinancier = financierByYear.find((f) => f.year === referenceYear)!;

  // Barres groupées : composition CA/Engagement/Commission de l'année de référence
  const financierBarData = {
    labels: filteredLabels,
    datasets: [
      { label: 'CA',         data: referenceFinancier.ca,   backgroundColor: '#3B82F6', borderRadius: 3, borderSkipped: false as const },
      { label: 'Engagement', data: referenceFinancier.fc,   backgroundColor: '#F97316', borderRadius: 3, borderSkipped: false as const },
      { label: 'Commission', data: referenceFinancier.comm, backgroundColor: '#10B981', borderRadius: 3, borderSkipped: false as const },
    ],
  };

  // Courbe CA superposée sur toutes les années sélectionnées
  const caLineData = {
    labels: filteredLabels,
    datasets: financierByYear.map((f) => ({
      label: `CA ${f.year}`,
      data: f.ca,
      borderColor: f.color,
      backgroundColor: hexToRgba(f.color, f.year === referenceYear ? 0.1 : 0.07),
      fill: true,
      tension: 0.4,
      pointRadius: f.year === referenceYear ? 4 : 3,
      pointBackgroundColor: f.color,
      borderDash: f.year === referenceYear ? undefined : [6, 4] as [number, number],
    })),
  };

  const buildMonthlyMetricBarData = (field: 'chiffreAffaire' | 'engagementFournisseur' | 'commission') => ({
    labels: moduleNamesMonth,
    datasets: sortedYears.map((y) => ({
      label: `${y}`,
      data: moduleNamesMonth.map((name) =>
        modulesByYearMonth[y].find((m) => m.moduleName === name)?.[field] ?? 0
      ),
      backgroundColor: getYearColor(y),
      borderRadius: 4,
      borderSkipped: false as const,
    })),
  });

  // ── Sections CA / Engagement par module (annuel, empilé) ──
  const allModuleNames = Array.from(
    new Set(sortedYears.flatMap((y) => getFilteredForYear(y).flatMap((m) => m.modules.map((mod) => mod.moduleName))))
  );

  const buildStackedDataForYear = (
    y: number,
    field: 'chiffreAffaire' | 'engagementFournisseur',
  ) => ({
    labels: filteredLabels,
    datasets: allModuleNames.map((name) => ({
      label: name,
      data: getFilteredForYear(y).map((m) => {
        const mod = m.modules.find((mod) => mod.moduleName === name);
        return mod ? mod[field] : 0;
      }),
      backgroundColor: getModuleColor(name),
      stack: 'a',
      borderSkipped: false as const,
    })),
  });

  const caModuleTotalsByYear = sortedYears.map((y) => ({
    year: y,
    color: getYearColor(y),
    total: getFilteredForYear(y).reduce((s, m) => s + m.ca, 0),
    month: getMonthDataForYear(y)?.ca ?? 0,
  }));

  const fcModuleTotalsByYear = sortedYears.map((y) => ({
    year: y,
    color: getYearColor(y),
    total: getFilteredForYear(y).reduce((s, m) => s + m.fc, 0),
    month: getMonthDataForYear(y)?.fc ?? 0,
  }));

  // Évolution vs référence uniquement pertinente quand une seule année de comparaison est active
  const singleComparisonYear = comparisonYears.length === 1 ? comparisonYears[0] : null;

  // ─────────────────────────────────────────────────────────────

  return (
    <div className="flex h-full flex-col overflow-hidden bg-slate-50 font-sans text-sm text-slate-900">

      {/* ── En-tête : retour, titre et onglets sur une seule ligne ── */}
      <header className="shrink-0 border-b border-slate-200 bg-white px-4">
        <div className="flex h-12 items-center gap-3">
          <button type="button" onClick={() => navigate(-1)} title="Retour"
            className="rounded-lg p-1.5 text-slate-400 transition-all hover:bg-slate-100 hover:text-slate-900">
            <FiArrowLeft size={16} />
          </button>
          <h1 className="whitespace-nowrap text-base font-semibold tracking-tight text-slate-900">Tableau de bord</h1>
          <p className="hidden truncate text-xs text-slate-400 xl:block">Vue d'ensemble des performances</p>
          <div className="h-5 w-px shrink-0 bg-slate-200" />
          <nav className="flex h-full items-stretch gap-5">
            {TABS.map((tab) => (
              <button key={tab.id} type="button" onClick={() => setActiveTab(tab.id)}
                className={`relative whitespace-nowrap text-tableau font-medium transition-colors ${activeTab === tab.id ? 'text-slate-900' : 'text-slate-400 hover:text-slate-700'}`}>
                {tab.label}
                <span className={`absolute inset-x-0 -bottom-px h-0.5 rounded-full ${activeTab === tab.id ? 'bg-slate-900' : 'bg-transparent'}`} />
              </button>
            ))}
          </nav>
        </div>
      </header>

      {/* ── Filtres : années et plage de mois ── */}
      <div className="shrink-0 border-b border-slate-200 bg-white px-4 py-2">
        <YearFilter
          referenceYear={referenceYear}
          referenceYearOptions={referenceYearOptions}
          onReferenceYearChange={handleReferenceYearChange}
          comparisonYears={comparisonYears}
          comparisonYearOptions={comparisonYearOptions}
          onToggleComparisonYear={handleToggleComparisonYear}
          customStart={customStart}
          customEnd={customEnd}
          onCustomRangeChange={(start, end) => {
            setCustomStart(start);
            setCustomEnd(end);
          }}
          colorOf={getYearColor}
        />
      </div>

      <main className="min-h-0 flex-1 overflow-y-auto px-4 py-4">
      {isLoading && (
        <div className="flex items-center justify-center py-20 text-slate-400">
          <FiRefreshCw size={18} className="mr-3 animate-spin text-slate-500" /> Chargement des données…
        </div>
      )}
      {!isLoading && hasError && (
        <div className="flex items-center gap-3 rounded-lg border border-red-100 bg-red-50 px-3 py-2.5 text-tableau text-red-700">
          <FiAlertCircle size={18} /> <span>{errorMessage}</span>
        </div>
      )}

      {!isLoading && !hasError && (
        <div className="space-y-4">

          {/* ══ DOSSIERS ══ */}
          {activeTab === 'dossiers' && (
            <>
              {/* KPI */}
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
                {dossiersByYear.map((d) => (
                  <KpiCard
                    key={d.year}
                    label={`Total ${d.year}`}
                    value={d.total.toString()}
                    sub="dossiers"
                    colorHex={d.color}
                  />
                ))}
                <KpiCard
                  label={`${moisLabel} ${referenceYear}`}
                  value={(dossiersByYear.find((d) => d.year === referenceYear)?.month ?? 0).toString()}
                  sub="dossiers ce mois"
                  colorHex={REFERENCE_YEAR_COLOR}
                />
              </div>

              {/* Graphes annuels */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <ChartCard
                  title="Dossiers mensuels — comparaison par année"
                  legend={dossiersByYear.map((d) => (
                    <LegendItem key={d.year} color={d.color} label={`${d.year}`} />
                  ))}
                >
                  <Bar data={dossierBarData} options={baseOptions} />
                </ChartCard>

                <ChartCard
                  title="Cumul dossiers — tendance"
                  legend={dossiersByYear.map((d) => (
                    <LegendItem key={d.year} color={d.color} label={`${d.year}`} dashed={d.year !== referenceYear} />
                  ))}
                >
                  <Line data={dossierLineData} options={baseOptions} />
                </ChartCard>
              </div>

              {/* ─── Détail mois sélectionné par module ─── */}
              <div className="border-t border-slate-200 pt-4">
                <p className="mb-2 text-2xs font-semibold uppercase tracking-wide text-slate-400">
                  Détail par prestation — {moisLabel}
                </p>

                <div className="grid grid-cols-1 lg:grid-cols-2 xl:grid-cols-3 gap-4">
                  {sortedYears.map((y) => (
                    <ChartCard
                      key={y}
                      title={`Dossiers par module — ${moisLabel} ${y}`}
                      subtitle={`${modulesByYearMonth[y].reduce((s, m) => s + m.nombreDossiers, 0)} dossiers au total ce mois`}
                      legend={moduleNamesMonth.map((name) => (
                        <LegendItem key={name} color={getModuleColor(name)} label={name} />
                      ))}
                      height={240}
                    >
                      <Doughnut data={buildDonutDataForYear(y, 'nombreDossiers')} options={donutOptions} />
                    </ChartCard>
                  ))}
                </div>

                {/* Tableau récap par module */}
                <div className="mt-4 overflow-x-auto rounded-lg border border-slate-200 bg-white shadow-sm">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="bg-slate-50 text-2xs font-semibold text-slate-500">
                        <th className="text-left px-3 py-2.5 font-medium">Module</th>
                        {sortedYears.map((y) => (
                          <th key={y} className="text-right px-3 py-2.5 font-medium whitespace-nowrap">Dossiers {y}</th>
                        ))}
                        {singleComparisonYear !== null && (
                          <th className="text-right px-3 py-2.5 font-medium">Évolution</th>
                        )}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {moduleNamesMonth.map((name) => {
                        const curr = modulesByYearMonth[referenceYear]?.find((m) => m.moduleName === name)?.nombreDossiers ?? 0;
                        const prev = singleComparisonYear !== null
                          ? modulesByYearMonth[singleComparisonYear]?.find((m) => m.moduleName === name)?.nombreDossiers ?? 0
                          : 0;
                        const diff = curr - prev;
                        const pct  = prev > 0 ? ((diff / prev) * 100).toFixed(1) : '—';
                        return (
                          <tr key={name} className="transition-colors hover:bg-slate-50">
                            <td className="px-3 py-2.5 flex items-center gap-2">
                              <span
                                className="inline-block w-2.5 h-2.5 rounded-sm"
                                style={{ background: getModuleColor(name) }}
                              />
                              <span className="font-medium text-slate-700">{name}</span>
                            </td>
                            {sortedYears.map((y) => (
                              <td key={y} className="px-3 py-2.5 text-right tabular-nums text-slate-700">
                                {modulesByYearMonth[y]?.find((m) => m.moduleName === name)?.nombreDossiers ?? 0}
                              </td>
                            ))}
                            {singleComparisonYear !== null && (
                              <td className="px-3 py-2.5 text-right">
                                {prev > 0 ? (
                                  <span className={`text-xs font-semibold px-2 py-0.5 rounded-full ${
                                    diff >= 0
                                      ? 'bg-emerald-50 text-emerald-600'
                                      : 'bg-red-50 text-red-600'
                                  }`}>
                                    {diff >= 0 ? '+' : ''}{pct}%
                                  </span>
                                ) : (
                                  <span className="text-slate-300 text-xs">—</span>
                                )}
                              </td>
                            )}
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}

          {/* ══ FINANCIER ══ */}
          {activeTab === 'financier' && (
            <>
              {financierByYear.map((f) => (
                <div key={f.year}>
                  <p className="mb-2 text-2xs font-semibold uppercase tracking-wide text-slate-400">{f.year}</p>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <KpiCard label="CA total"          value={formatMoney(f.totalCA)}   sub={`période ${f.year}`} colorHex={f.color} />
                    <KpiCard label="Engagement total"  value={formatMoney(f.totalFC)}   sub={`période ${f.year}`} colorHex={f.color} />
                    <KpiCard label="Commission totale" value={formatMoney(f.totalComm)} sub={`période ${f.year}`} colorHex={f.color} />
                  </div>
                </div>
              ))}

              <div>
                <p className="mb-2 mt-1 text-2xs font-semibold uppercase tracking-wide text-slate-400">
                  {moisLabel} {referenceYear}
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <KpiCard label="CA du mois"          value={formatMoney(referenceFinancier.monthCA)}   sub="mois sélectionné" colorHex={REFERENCE_YEAR_COLOR} />
                  <KpiCard label="Engagement du mois"  value={formatMoney(referenceFinancier.monthFC)}   sub="mois sélectionné" colorHex="#F97316" />
                  <KpiCard label="Commission du mois"  value={formatMoney(referenceFinancier.monthComm)} sub="mois sélectionné" colorHex="#10B981" />
                </div>
              </div>

              {/* Graphes annuels */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <ChartCard
                  title={`CA / Engagement / Commission — ${referenceYear}`}
                  legend={
                    <>
                      <LegendItem color="#3B82F6" label="CA" />
                      <LegendItem color="#F97316" label="Engagement" />
                      <LegendItem color="#10B981" label="Commission" />
                    </>
                  }
                >
                  <Bar data={financierBarData} options={moneyOptions} />
                </ChartCard>

                <ChartCard
                  title="Évolution CA — comparaison par année"
                  legend={financierByYear.map((f) => (
                    <LegendItem key={f.year} color={f.color} label={`${f.year}`} dashed={f.year !== referenceYear} />
                  ))}
                >
                  <Line data={caLineData} options={moneyOptions} />
                </ChartCard>
              </div>

              {/* ─── Détail mois sélectionné par module ─── */}
              <div className="border-t border-slate-200 pt-4">
                <p className="mb-2 text-2xs font-semibold uppercase tracking-wide text-slate-400">
                  Détail par prestation — {moisLabel}
                </p>

                <div className="space-y-4">
                  <ChartCard
                    title={`CA par module — ${moisLabel}`}
                    legend={sortedYears.map((y) => (
                      <LegendItem key={y} color={getYearColor(y)} label={`${y}`} />
                    ))}
                    height={moduleNamesMonth.length * 40 + 60}
                  >
                    <Bar data={buildMonthlyMetricBarData('chiffreAffaire')} options={financierMonthOptions} />
                  </ChartCard>

                  <ChartCard
                    title={`Engagement par module — ${moisLabel}`}
                    legend={sortedYears.map((y) => (
                      <LegendItem key={y} color={getYearColor(y)} label={`${y}`} />
                    ))}
                    height={moduleNamesMonth.length * 40 + 60}
                  >
                    <Bar data={buildMonthlyMetricBarData('engagementFournisseur')} options={financierMonthOptions} />
                  </ChartCard>

                  <ChartCard
                    title={`Commission par module — ${moisLabel}`}
                    legend={sortedYears.map((y) => (
                      <LegendItem key={y} color={getYearColor(y)} label={`${y}`} />
                    ))}
                    height={moduleNamesMonth.length * 40 + 60}
                  >
                    <Bar data={buildMonthlyMetricBarData('commission')} options={financierMonthOptions} />
                  </ChartCard>
                </div>

                {/* Tableau récap */}
                <div className="mt-4 overflow-x-auto rounded-lg border border-slate-200 bg-white shadow-sm">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="bg-slate-50 text-2xs font-semibold text-slate-500">
                        <th rowSpan={2} className="text-left px-3 py-2.5 font-medium align-bottom">Module</th>
                        {sortedYears.map((y) => (
                          <th key={y} colSpan={3} className="text-center px-4 py-2 font-medium border-l border-slate-100">{y}</th>
                        ))}
                      </tr>
                      <tr className="bg-slate-50 text-2xs font-semibold text-slate-500">
                        {sortedYears.map((y) => (
                          <React.Fragment key={y}>
                            <th className="text-right px-4 py-2 font-medium border-l border-slate-100">CA</th>
                            <th className="text-right px-4 py-2 font-medium">Eng.</th>
                            <th className="text-right px-4 py-2 font-medium">Comm.</th>
                          </React.Fragment>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {moduleNamesMonth.map((name) => (
                        <tr key={name} className="transition-colors hover:bg-slate-50">
                          <td className="px-3 py-2.5 flex items-center gap-2 whitespace-nowrap">
                            <span className="inline-block w-2.5 h-2.5 rounded-sm" style={{ background: getModuleColor(name) }} />
                            <span className="font-medium text-slate-700">{name}</span>
                          </td>
                          {sortedYears.map((y) => {
                            const mod = modulesByYearMonth[y]?.find((m) => m.moduleName === name);
                            return (
                              <React.Fragment key={y}>
                                <td className="px-3 py-2.5 text-right tabular-nums text-blue-600 font-semibold border-l border-slate-100 whitespace-nowrap">{formatMoney(mod?.chiffreAffaire ?? 0)}</td>
                                <td className="px-3 py-2.5 text-right tabular-nums text-orange-500 font-semibold whitespace-nowrap">{formatMoney(mod?.engagementFournisseur ?? 0)}</td>
                                <td className="px-3 py-2.5 text-right tabular-nums text-emerald-600 font-semibold whitespace-nowrap">{formatMoney(mod?.commission ?? 0)}</td>
                              </React.Fragment>
                            );
                          })}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}

          {/* ══ CA PAR MODULE ══ */}
          {activeTab === 'ca_detail' && (
            <>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
                {caModuleTotalsByYear.map((c) => (
                  <KpiCard key={c.year} label={`CA total ${c.year}`} value={formatMoney(c.total)} sub="période sélectionnée" colorHex={c.color} />
                ))}
                <KpiCard
                  label={`CA ${moisLabel}`}
                  value={formatMoney(caModuleTotalsByYear.find((c) => c.year === referenceYear)?.month ?? 0)}
                  sub="mois sélectionné"
                  colorHex={REFERENCE_YEAR_COLOR}
                />
              </div>

              {/* Graphes annuels empilés */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {sortedYears.map((y) => (
                  <ChartCard
                    key={y}
                    title={`CA par module — ${y}`}
                    legend={allModuleNames.map((name) => (
                      <LegendItem key={name} color={getModuleColor(name)} label={name} />
                    ))}
                  >
                    <Bar data={buildStackedDataForYear(y, 'chiffreAffaire')} options={moneyOptions} />
                  </ChartCard>
                ))}
              </div>

              {/* ─── Détail mois sélectionné ─── */}
              <div className="border-t border-slate-200 pt-4">
                <p className="mb-2 text-2xs font-semibold uppercase tracking-wide text-slate-400">
                  Détail CA par prestation — {moisLabel}
                </p>

                <div className="grid grid-cols-1 lg:grid-cols-2 xl:grid-cols-3 gap-4">
                  {sortedYears.map((y) => (
                    <ChartCard
                      key={y}
                      title={`CA par module — ${moisLabel} ${y}`}
                      subtitle={`Total : ${formatMoney(modulesByYearMonth[y].reduce((s, m) => s + m.chiffreAffaire, 0))}`}
                      legend={moduleNamesMonth.map((name) => (
                        <LegendItem key={name} color={getModuleColor(name)} label={name} />
                      ))}
                      height={240}
                    >
                      <Doughnut data={buildDonutDataForYear(y, 'chiffreAffaire')} options={donutMoneyOptions} />
                    </ChartCard>
                  ))}
                </div>

                {/* Tableau récap CA */}
                <div className="mt-4 overflow-x-auto rounded-lg border border-slate-200 bg-white shadow-sm">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="bg-slate-50 text-2xs font-semibold text-slate-500">
                        <th className="text-left px-3 py-2.5 font-medium">Module</th>
                        {sortedYears.map((y) => (
                          <th key={y} className="text-right px-3 py-2.5 font-medium whitespace-nowrap">CA {y}</th>
                        ))}
                        {singleComparisonYear !== null && (
                          <th className="text-right px-3 py-2.5 font-medium">Évolution</th>
                        )}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {moduleNamesMonth.map((name) => {
                        const curr = modulesByYearMonth[referenceYear]?.find((m) => m.moduleName === name)?.chiffreAffaire ?? 0;
                        const prev = singleComparisonYear !== null
                          ? modulesByYearMonth[singleComparisonYear]?.find((m) => m.moduleName === name)?.chiffreAffaire ?? 0
                          : 0;
                        const diff = curr - prev;
                        const pct  = prev > 0 ? ((diff / prev) * 100).toFixed(1) : '—';
                        return (
                          <tr key={name} className="transition-colors hover:bg-slate-50">
                            <td className="px-3 py-2.5 flex items-center gap-2">
                              <span className="inline-block w-2.5 h-2.5 rounded-sm" style={{ background: getModuleColor(name) }} />
                              <span className="font-medium text-slate-700">{name}</span>
                            </td>
                            {sortedYears.map((y) => (
                              <td key={y} className="px-3 py-2.5 text-right tabular-nums text-slate-700 whitespace-nowrap">
                                {formatMoney(modulesByYearMonth[y]?.find((m) => m.moduleName === name)?.chiffreAffaire ?? 0)}
                              </td>
                            ))}
                            {singleComparisonYear !== null && (
                              <td className="px-3 py-2.5 text-right">
                                {prev > 0 ? (
                                  <span className={`text-xs font-semibold px-2 py-0.5 rounded-full ${
                                    diff >= 0 ? 'bg-emerald-50 text-emerald-600' : 'bg-red-50 text-red-600'
                                  }`}>
                                    {diff >= 0 ? '+' : ''}{pct}%
                                  </span>
                                ) : <span className="text-slate-300 text-xs">—</span>}
                              </td>
                            )}
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}

          {/* ══ ENGAGEMENT PAR MODULE ══ */}
          {activeTab === 'fc_detail' && (
            <>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
                {fcModuleTotalsByYear.map((c) => (
                  <KpiCard key={c.year} label={`Engagement total ${c.year}`} value={formatMoney(c.total)} sub="période sélectionnée" colorHex={c.color} />
                ))}
                <KpiCard
                  label={`Engagement ${moisLabel}`}
                  value={formatMoney(fcModuleTotalsByYear.find((c) => c.year === referenceYear)?.month ?? 0)}
                  sub="mois sélectionné"
                  colorHex={REFERENCE_YEAR_COLOR}
                />
              </div>

              {/* Graphes annuels empilés */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {sortedYears.map((y) => (
                  <ChartCard
                    key={y}
                    title={`Engagement par module — ${y}`}
                    legend={allModuleNames.map((name) => (
                      <LegendItem key={name} color={getModuleColor(name)} label={name} />
                    ))}
                  >
                    <Bar data={buildStackedDataForYear(y, 'engagementFournisseur')} options={moneyOptions} />
                  </ChartCard>
                ))}
              </div>

              {/* ─── Détail mois sélectionné ─── */}
              <div className="border-t border-slate-200 pt-4">
                <p className="mb-2 text-2xs font-semibold uppercase tracking-wide text-slate-400">
                  Détail engagement par prestation — {moisLabel}
                </p>

                <div className="grid grid-cols-1 lg:grid-cols-2 xl:grid-cols-3 gap-4">
                  {sortedYears.map((y) => (
                    <ChartCard
                      key={y}
                      title={`Engagement par module — ${moisLabel} ${y}`}
                      subtitle={`Total : ${formatMoney(modulesByYearMonth[y].reduce((s, m) => s + m.engagementFournisseur, 0))}`}
                      legend={moduleNamesMonth.map((name) => (
                        <LegendItem key={name} color={getModuleColor(name)} label={name} />
                      ))}
                      height={240}
                    >
                      <Doughnut data={buildDonutDataForYear(y, 'engagementFournisseur')} options={donutMoneyOptions} />
                    </ChartCard>
                  ))}
                </div>

                {/* Tableau récap Engagement */}
                <div className="mt-4 overflow-x-auto rounded-lg border border-slate-200 bg-white shadow-sm">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="bg-slate-50 text-2xs font-semibold text-slate-500">
                        <th className="text-left px-3 py-2.5 font-medium">Module</th>
                        {sortedYears.map((y) => (
                          <th key={y} className="text-right px-3 py-2.5 font-medium whitespace-nowrap">Engagement {y}</th>
                        ))}
                        {singleComparisonYear !== null && (
                          <th className="text-right px-3 py-2.5 font-medium">Évolution</th>
                        )}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {moduleNamesMonth.map((name) => {
                        const curr = modulesByYearMonth[referenceYear]?.find((m) => m.moduleName === name)?.engagementFournisseur ?? 0;
                        const prev = singleComparisonYear !== null
                          ? modulesByYearMonth[singleComparisonYear]?.find((m) => m.moduleName === name)?.engagementFournisseur ?? 0
                          : 0;
                        const diff = curr - prev;
                        const pct  = prev > 0 ? ((diff / prev) * 100).toFixed(1) : '—';
                        return (
                          <tr key={name} className="transition-colors hover:bg-slate-50">
                            <td className="px-3 py-2.5 flex items-center gap-2">
                              <span className="inline-block w-2.5 h-2.5 rounded-sm" style={{ background: getModuleColor(name) }} />
                              <span className="font-medium text-slate-700">{name}</span>
                            </td>
                            {sortedYears.map((y) => (
                              <td key={y} className="px-3 py-2.5 text-right tabular-nums text-slate-700 whitespace-nowrap">
                                {formatMoney(modulesByYearMonth[y]?.find((m) => m.moduleName === name)?.engagementFournisseur ?? 0)}
                              </td>
                            ))}
                            {singleComparisonYear !== null && (
                              <td className="px-3 py-2.5 text-right">
                                {prev > 0 ? (
                                  <span className={`text-xs font-semibold px-2 py-0.5 rounded-full ${
                                    diff >= 0 ? 'bg-emerald-50 text-emerald-600' : 'bg-red-50 text-red-600'
                                  }`}>
                                    {diff >= 0 ? '+' : ''}{pct}%
                                  </span>
                                ) : <span className="text-slate-300 text-xs">—</span>}
                              </td>
                            )}
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}

        </div>
      )}
      </main>
    </div>
  );
};

export default PageTableauBord;
