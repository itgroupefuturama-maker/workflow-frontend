// Limite de crédit Odoo dans les écrans de vente (prospection, puis billet), en mots simples :
//   PastilleCredit     : en-tête de page — combien il reste au client avant sa limite ;
//   BadgeCreditLigne   : sur une ligne existante, seulement si elle est proche de la limite ou la dépasse ;
//   ApercuCreditLigne  : pendant la saisie d'une ligne — calcul détaillé, et blocage si la limite est dépassée.
// Les seuils sont dans credit.ts › projeterCredit.
import { FiAlertOctagon, FiAlertTriangle, FiCheckCircle, FiCloudOff, FiCreditCard, FiRefreshCw } from 'react-icons/fi';
import { fmtMontantCredit, ilYa, projeterCredit, type CreditClient, type CreditEtat, type ProjectionCredit } from './credit';

/** Calcul détaillé, en clair (infobulles et encadré de saisie) */
function lignesCalcul(p: ProjectionCredit, precedentes = 0) {
  const fmt = (v: number | null) => fmtMontantCredit(v, p.devise);
  return [
    precedentes > 0
      ? { label: 'Le client doit déjà (Odoo)', valeur: fmt(p.encoursActuel - precedentes) }
      : { label: 'Le client doit déjà', valeur: fmt(p.encoursActuel) },
    ...(precedentes > 0 ? [{ label: 'Lignes précédentes pas encore vendues', valeur: `+ ${fmt(precedentes)}` }] : []),
    { label: 'Cette ligne', valeur: `+ ${fmt(p.montant)}` },
    { label: 'Total après la ligne', valeur: fmt(p.encoursApres), fort: true },
    { label: 'Limite de crédit autorisée', valeur: fmt(p.limite) },
    p.disponibleApres !== null && p.disponibleApres < 0
      ? { label: 'Dépassement', valeur: fmt(-p.disponibleApres), fort: true }
      : { label: 'Il restera', valeur: fmt(p.disponibleApres) },
  ];
}
const texteCalcul = (p: ProjectionCredit) => lignesCalcul(p).map((l) => `${l.label} : ${l.valeur}`).join('\n');

/** Relit le crédit dans Odoo (sans attendre le cache de 5 min du backend) */
function BoutonActualiserCredit({ etat }: { etat: CreditEtat }) {
  return (
    <button type="button" onClick={etat.actualiser} disabled={etat.loading}
      title={etat.credit ? `Actualiser la limite de crédit (Odoo, mise à jour ${ilYa(etat.credit.dateSynchro)})` : 'Actualiser la limite de crédit (Odoo)'}
      aria-label="Actualiser la limite de crédit"
      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-500 transition-colors hover:bg-slate-50 hover:text-slate-900 disabled:cursor-wait">
      <FiRefreshCw size={12} className={etat.loading ? 'animate-spin' : ''} />
    </button>
  );
}

/** En-tête de page : ce qu'il reste au client avant sa limite, avec un bouton pour actualiser */
export function PastilleCredit({ etat }: { etat: CreditEtat }) {
  return (
    <span className="inline-flex items-center gap-1">
      <ContenuPastille etat={etat} />
      {etat.credit?.laisserPasser && <BadgeLaisserPasser />}
      {(etat.credit || etat.indisponible) && <BoutonActualiserCredit etat={etat} />}
    </span>
  );
}

/** Laisser-passer accordé par Odoo et pas encore utilisé : une ligne peut être réservée malgré le dépassement */
export function BadgeLaisserPasser({ grand = false }: { grand?: boolean }) {
  return (
    <span title="Odoo a accordé un laisser-passer à ce client : tant qu'il est actif dans Odoo, la limite de crédit ne bloque rien. La limite reste affichée."
      className={`inline-flex cursor-help items-center gap-1.5 rounded-md bg-violet-50 font-semibold text-violet-700 ring-1 ring-inset ring-violet-200 ${grand ? 'px-3 py-1.5 text-sm' : 'h-8 px-2.5 text-xs'}`}>
      🎫 Laisser-passer actif
    </span>
  );
}

function ContenuPastille({ etat }: { etat: CreditEtat }) {
  const { credit, indisponible, loading } = etat;
  if (loading && !credit && !indisponible) {
    return <span className="inline-flex h-8 items-center gap-1.5 px-2 text-xs text-slate-400"><FiCreditCard size={12} /> Limite de crédit…</span>;
  }
  if (!credit) {
    return (
      <span title={indisponible ?? undefined} className="inline-flex h-8 cursor-help items-center gap-1.5 rounded-md px-2.5 text-xs text-slate-400 ring-1 ring-inset ring-slate-200">
        <FiCloudOff size={12} /> Limite de crédit non vérifiée
      </span>
    );
  }
  const p = projeterCredit(credit, 0);
  const fmt = (v: number | null) => fmtMontantCredit(v, credit.devise);
  const opacite = loading ? 'opacity-60' : '';
  if (p.niveau === 'sansLimite') {
    return <span className={`inline-flex h-8 items-center gap-1.5 rounded-md px-2.5 text-xs text-slate-500 ring-1 ring-inset ring-slate-200 ${opacite}`}><FiCreditCard size={12} /> Pas de limite de crédit</span>;
  }
  const style = p.niveau === 'depasse' ? 'bg-red-50 text-red-700 ring-red-200'
    : p.niveau === 'bord' ? 'bg-amber-50 text-amber-800 ring-amber-200'
      : 'bg-emerald-50 text-emerald-700 ring-emerald-200';
  const titre = `Le client doit déjà : ${fmt(p.encoursActuel)}\nLimite de crédit autorisée : ${fmt(p.limite)}\nMis à jour ${ilYa(credit.dateSynchro)} (Odoo)`;
  return (
    <span title={titre} className={`inline-flex h-8 cursor-help items-center gap-1.5 rounded-md px-2.5 text-xs font-medium ring-1 ring-inset ${style} ${opacite}`}>
      <FiCreditCard size={12} />
      {p.niveau === 'depasse'
        ? <>Limite de crédit dépassée de {fmt(-(p.disponibleApres ?? 0))}</>
        : <>Reste {fmt(p.disponibleApres)} avant la limite de crédit</>}
    </span>
  );
}

/** Ligne existante : badge seulement si elle est proche de la limite ou la dépasse */
export function BadgeCreditLigne({ credit, montant, compact = false }: { credit: CreditClient | null; montant: number; compact?: boolean }) {
  const p = projeterCredit(credit, montant);
  if (p.niveau !== 'bord' && p.niveau !== 'depasse') return null;
  const depasse = p.niveau === 'depasse';
  const texte = depasse ? 'Dépasse la limite de crédit' : 'Proche de la limite de crédit';
  return (
    <span title={compact ? `${texte}\n${texteCalcul(p)}` : texteCalcul(p)}
      className={`${compact ? '' : 'mt-1 '}inline-flex cursor-help items-center gap-1 rounded-full px-1.5 py-0.5 text-2xs font-semibold ring-1 ring-inset ${depasse ? 'bg-red-50 text-red-700 ring-red-200' : 'bg-amber-50 text-amber-800 ring-amber-200'}`}>
      <FiAlertTriangle size={10} /> {compact ? 'Crédit' : texte}
    </span>
  );
}

/** Pendant la saisie d'une ligne : calcul détaillé. Une ligne qui dépasse la limite reste enregistrable ;
 *  elle est bloquée à la transformation du devis. */
export function ApercuCreditLigne({ etat, montant, compact = false, precedentes = 0, contexte = 'devis' }: {
  etat: CreditEtat;
  montant: number;
  compact?: boolean;
  /** Confirmation d'une ligne de réservation : lignes précédentes pas encore vendues, ajoutées à l'encours */
  precedentes?: number;
  /** 'confirmation' : la ligne ne peut pas être confirmée si la limite est dépassée */
  contexte?: 'devis' | 'confirmation';
}) {
  const { credit, indisponible, loading } = etat;
  if (!credit) {
    if (loading) return <p className="text-2xs text-slate-400">Vérification de la limite de crédit…</p>;
    return indisponible ? <p className="cursor-help text-2xs text-slate-400" title={indisponible}>Limite de crédit non vérifiée</p> : null;
  }
  const p = projeterCredit(precedentes > 0 ? { ...credit, encours: credit.encours + precedentes } : credit, montant);
  if (p.niveau === 'sansLimite') return null;

  // Saisie dans le tableau : message court, calcul complet au survol
  if (compact) {
    if (p.niveau === 'ok') return null;
    const depasse = p.niveau === 'depasse';
    return (
      <span title={texteCalcul(p)}
        className={`inline-flex max-w-[180px] cursor-help items-start gap-1 rounded-md px-2 py-1 text-2xs font-semibold leading-tight ring-1 ring-inset ${depasse ? 'bg-red-50 text-red-700 ring-red-200' : 'bg-amber-50 text-amber-800 ring-amber-200'}`}>
        {depasse ? <FiAlertOctagon size={11} className="shrink-0" /> : <FiAlertTriangle size={11} className="shrink-0" />}
        {depasse ? 'Limite de crédit dépassée' : 'Proche de la limite de crédit'}
      </span>
    );
  }

  const config = {
    ok: { cls: 'border-emerald-200 bg-emerald-50 text-emerald-800', icone: <FiCheckCircle size={14} />, titre: 'Le client reste dans sa limite de crédit.' },
    bord: { cls: 'border-amber-200 bg-amber-50 text-amber-900', icone: <FiAlertTriangle size={14} />, titre: 'Attention : avec cette ligne, le client sera proche de sa limite de crédit.' },
    depasse: { cls: 'border-red-200 bg-red-50 text-red-800', icone: <FiAlertOctagon size={14} />, titre: 'Limite de crédit dépassée : avec cette ligne, le client dépasserait sa limite de crédit.' },
  }[p.niveau as 'ok' | 'bord' | 'depasse'];

  return (
    <div role={p.niveau === 'depasse' ? 'alert' : undefined} className={`rounded-lg border px-3 py-2 text-xs ${config.cls}`}>
      <p className="flex items-center gap-1.5 font-semibold">{config.icone}{config.titre}</p>
      <dl className="mt-1.5 grid grid-cols-[auto_auto] justify-start gap-x-6 gap-y-0.5">
        {lignesCalcul(p, precedentes).map((l) => (
          <div key={l.label} className="contents">
            <dt className={l.fort ? 'font-semibold' : 'opacity-80'}>{l.label}</dt>
            <dd className={`text-right tabular-nums ${l.fort ? 'font-semibold' : ''}`}>{l.valeur}</dd>
          </div>
        ))}
      </dl>
      {p.niveau === 'depasse' && credit.laisserPasser && (
        <p className="mt-1.5 font-semibold text-violet-800">
          🎫 Odoo a accordé un laisser-passer à ce client : {contexte === 'confirmation' ? 'la ligne peut être confirmée' : 'le devis pourra être transformé en billet'} malgré le dépassement.
        </p>
      )}
      {p.niveau === 'depasse' && !credit.laisserPasser && (
        <p className="mt-1.5 opacity-80">
          {contexte === 'confirmation'
            ? "La ligne ne peut pas être confirmée tant que le client n'a pas réglé ses factures ou que sa limite n'est pas relevée dans Odoo. Baisser le prix peut suffire."
            : "La ligne peut être enregistrée, mais le devis ne pourra pas être transformé en billet tant que le client n'a pas réglé ses factures ou que sa limite n'est pas relevée dans Odoo."}
        </p>
      )}
    </div>
  );
}
