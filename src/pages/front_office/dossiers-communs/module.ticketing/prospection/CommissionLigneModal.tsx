// Commission d'une ligne de prospection (refonte §1.3) : modification avec motif obligatoire si un devis ou une
// réservation utilise déjà la ligne, et historique des changements (le plus récent d'abord).
import { useEffect, useState, type FormEvent } from 'react';
import { Coins } from 'lucide-react';
import { ModalAdmin, ChampAdmin, inputAdmin, textareaAdmin } from '../../../../../components/admin';
import { toast } from '../../../../../components/Toast/toast';
import { MOTIF_MIN, messageErreurApi } from '../../../../../components/modals/commissionEntete';
import type { ProspectionLigne } from '../../../../../app/front_office/prospectionsLignesSlice';
import {
  chargerHistoriqueCommissionLigne, chargerImpactCommissionLigne, modifierCommissionLigne,
  type HistoriqueCommissionLigne, type ImpactCommissionLigne,
} from '../../../../../app/front_office/prospectionLigneApi';
import { fmtNombre } from '../../../../../utils/format';

const pct = (v: number | null | undefined) => (v === null || v === undefined ? '—' : `${fmtNombre(v)} %`);
const texte = (v: number | null | undefined) => (v === null || v === undefined ? '' : String(v));
const nombre = (s: string): number | null => {
  const t = s.trim().replace(',', '.');
  if (t === '') return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : NaN;
};

const changement = (avant: number | null, apres: number | null) => {
  if (avant === null || avant === undefined || avant === apres) return <span className="font-medium text-slate-800">{pct(apres)}</span>;
  return (
    <span className="whitespace-nowrap">
      <span className="text-slate-400 line-through">{pct(avant)}</span>
      <span className="mx-1 text-slate-400">→</span>
      <span className="font-medium text-slate-800">{pct(apres)}</span>
    </span>
  );
};

export default function CommissionLigneModal({ ligne, onFermer, onModifiee }: {
  ligne: ProspectionLigne | null;
  onFermer: () => void;
  /** Après enregistrement : recharger les lignes (prix recalculés) */
  onModifiee: () => void;
}) {
  const [impact, setImpact] = useState<ImpactCommissionLigne | null>(null);
  const [historique, setHistorique] = useState<HistoriqueCommissionLigne[]>([]);
  const [chargement, setChargement] = useState(false);
  const [appliquer, setAppliquer] = useState('');
  const [motif, setMotif] = useState('');
  const [enCours, setEnCours] = useState(false);

  useEffect(() => {
    if (!ligne) return;
    setAppliquer(texte(ligne.commissionAppliquer));
    setMotif('');
    setImpact(null);
    setHistorique([]);
    setChargement(true);
    let annule = false;
    Promise.allSettled([chargerImpactCommissionLigne(ligne.id), chargerHistoriqueCommissionLigne(ligne.id)]).then(([i, h]) => {
      if (annule) return;
      if (i.status === 'fulfilled') setImpact(i.value);
      if (h.status === 'fulfilled') setHistorique(h.value);
      setChargement(false);
    });
    return () => { annule = true; };
  }, [ligne]);

  if (!ligne) return null;
  const motifObligatoire = !!impact?.motifObligatoire;

  const valider = async (e: FormEvent) => {
    e.preventDefault();
    if (enCours) return;
    const a = nombre(appliquer);
    if (Number.isNaN(a)) { toast.error('Commission : nombre attendu'); return; }
    if (a === null) { toast.error('Saisissez la commission appliquée'); return; }
    if (a === (ligne.commissionAppliquer ?? null)) { onFermer(); return; }
    if (motifObligatoire && motif.trim().length < MOTIF_MIN) {
      toast.error(`Motif obligatoire (${MOTIF_MIN} caractères minimum) : la ligne est déjà dans un devis ou une réservation`);
      return;
    }
    setEnCours(true);
    try {
      await modifierCommissionLigne(ligne.id, {
        commissionAppliquer: a,
        ...(motif.trim() ? { motif: motif.trim() } : {}),
      });
      toast.success(`Commission de ${ligne.numeroDosRef} : ${pct(a)}`);
      onModifiee();
      onFermer();
    } catch (err) {
      toast.error(messageErreurApi(err, 'La commission n’a pas pu être modifiée'), 'Commission');
    } finally {
      setEnCours(false);
    }
  };

  return (
    <ModalAdmin ouvert onFermer={onFermer} onSubmit={valider} enCours={enCours}
      titre={`Commission de ${ligne.numeroDosRef}`}
      sousTitre={`${ligne.fournisseur?.libelle ?? 'Compagnie'} · ${ligne.numeroVol || '—'} · les prix de la ligne seront recalculés`}
      icone={<Coins size={16} aria-hidden="true" />} largeur="max-w-xl">
      <div className="grid grid-cols-2 gap-4">
        <ChampAdmin libelle="Commission proposée" aide={ligne.commissionProposeMotif ?? 'Calculée par la grille de commission'}>
          <div className={`${inputAdmin} flex items-center justify-end bg-slate-50 tabular-nums ${ligne.commissionPropose == null ? 'text-amber-700' : 'font-semibold text-slate-900'}`}>
            {pct(ligne.commissionPropose)}
          </div>
        </ChampAdmin>
        <ChampAdmin libelle="Commission appliquée" requis
          aide={ligne.commissionPropose != null ? `Remettre ${fmtNombre(ligne.commissionPropose)} % : l'appliquée suit de nouveau la grille` : undefined}>
          <input type="text" inputMode="decimal" value={appliquer} onChange={(e) => setAppliquer(e.target.value)} className={`${inputAdmin} text-right`} autoFocus />
        </ChampAdmin>
      </div>

      {chargement && <p className="text-xs text-slate-400">Vérification des devis et réservations…</p>}
      {impact && (impact.devis.length > 0 || impact.billets.length > 0) && (
        <div className="rounded-lg border border-amber-200 bg-amber-50/60 px-4 py-3 text-xs text-amber-900">
          <p className="font-medium">Cette ligne est déjà utilisée : ils gardent leur commission.</p>
          {impact.devis.length > 0 && <p className="mt-1">Devis : {impact.devis.map((d) => d.reference).join(', ')}</p>}
          {impact.billets.length > 0 && <p>Réservations : {impact.billets.map((b) => b.numeroBillet).join(', ')}</p>}
        </div>
      )}

      {motifObligatoire && (
        <ChampAdmin libelle="Motif" requis aide={`${MOTIF_MIN} caractères minimum ; les administrateurs sont prévenus`}>
          <textarea value={motif} onChange={(e) => setMotif(e.target.value)} className={textareaAdmin} placeholder="Ex. négociation client validée par la direction" />
        </ChampAdmin>
      )}

      <div>
        <p className="mb-1.5 text-2xs font-medium uppercase tracking-wide text-slate-500">Historique</p>
        {historique.length === 0 ? (
          <p className="text-xs text-slate-400">{chargement ? 'Chargement…' : 'Aucun changement enregistré.'}</p>
        ) : (
          <ol className="divide-y divide-slate-100 rounded-lg border border-slate-200">
            {historique.map((h) => {
              const qui = [h.user?.prenom, h.user?.nom].filter(Boolean).join(' ');
              return (
                <li key={h.id} className="px-3 py-2 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-medium text-slate-800">{h.origine === 'CREATION_LIGNE' ? 'Création de la ligne' : h.origine === 'GRILLE_COMMISSION' ? 'Recalcul par la grille'
                      : h.origine === 'PRIX_ACHAT_EMISSION' ? "Prix d'achat à l'émission" : 'Modification'}</span>
                    <span className="text-slate-500">
                      {new Date(h.createdAt).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' })}{qui && <> · {qui}</>}
                    </span>
                  </div>
                  <p className="mt-0.5 text-slate-600">
                    Appliquée {changement(h.ancienneCommissionAppliquer, h.nouvelleCommissionAppliquer)}
                    {h.ancienneCommissionPropose !== h.nouvelleCommissionPropose && <> · proposée {changement(h.ancienneCommissionPropose, h.nouvelleCommissionPropose)}</>}
                  </p>
                  {h.motif && <p className="mt-1 rounded bg-slate-50 px-2 py-1 text-slate-700">« {h.motif} »</p>}
                </li>
              );
            })}
          </ol>
        )}
      </div>
    </ModalAdmin>
  );
}
