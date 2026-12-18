// Création d'un bénéficiaire chez nous, depuis la fiche passager du devis ou à la main
// (2026-12-17_BENEFICIAIRE_CREE_CHEZ_NOUS_VERS_ODOO_REPONSE) : POST /client-beneficiaires/externe.
// Formulaire prérempli avec la fiche ; la saisie l'emporte. Doublon (409 BENEFICIAIRE_EXISTANT) : on propose de
// reprendre la personne existante. La synchronisation vers Odoo viendra plus tard (syncOdoo « EN_ATTENTE »).
import { useRef, useState, type FormEvent } from 'react';
import { lirePasseport, lirePasseportDepuisUrl } from '../../app/front_office/ocrPasseport/lirePasseport';
import { urlFichier } from '../../service/env';
import { champsManquantsIdentite, datesDocumentObligatoires } from '../../utils/documentIdentite';
import { createPortal } from 'react-dom';
import { UserPlus } from 'lucide-react';
import ModalAdmin from '../admin/ModalAdmin';
import { toast } from '../Toast/toast';
import { ChampPreuve } from '../ui/Preuve';
import type { PiecePasseport } from '../../app/front_office/prospectionsLignesSlice';
import { SEXES_FICHE, ficheDePiece, nomFiche } from '../../app/front_office/fichePasseport';
import {
  createBeneficiaireExterne, ErreurBeneficiaireExterne, lierBeneficiaireAuClientFacture,
} from '../../app/front_office/parametre_ticketing/beneficiairesPackageApi';

const TYPES_CLIENT = [
  { value: 'ADULTE', label: 'Adulte' }, { value: 'JEUNE', label: 'Jeune' }, { value: 'ENFANT', label: 'Enfant' }, { value: 'BEBE', label: 'Bébé' },
];
const TYPES_DOC = [
  { value: 'PASSEPORT', label: 'Passeport' }, { value: 'LAISSE_PASSER', label: 'Laissez-passer' }, { value: 'CIN', label: 'CIN' },
];

/** Passager prêt à être ajouté à la ligne */
export interface BeneficiaireCree {
  beneficiaireId: string;
  infoId: string;
  nomComplet: string;
  clientType?: string | null;
  identite?: { referenceDoc?: string | null; nom?: string | null; prenom?: string | null; dateValiditeDoc?: string | null; dateNaissance?: string | null };
  /** Envoi vers Odoo du bénéficiaire créé chez nous */
  syncOdoo?: 'EN_ATTENTE' | 'OK' | 'ECHEC' | null;
  syncOdooMessage?: string | null;
}

const inputCls = 'h-9 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20';
const labelCls = 'mb-1 block text-2xs font-medium uppercase tracking-wide text-slate-500';
const aVerifierCls = ' border-amber-400 bg-amber-50/40';

/** Lecture automatique du scan (bande MRZ) */
type EtatLecture = { etat: 'lecture' } | { etat: 'lu'; remplis: number; aVerifier: string[] } | { etat: 'illisible'; message?: string };
const LIBELLES_CHAMPS: Record<string, string> = {
  nom: 'nom', prenom: 'prénom', referenceDoc: 'n° du document', dateNaissance: 'naissance', dateValiditeDoc: 'expiration',
  dateDelivranceDoc: 'délivrance', nationalite: 'nationalité', clientType: 'type', sexe: 'sexe',
};
/** Champ de la fiche lue (OCR) → champ du formulaire */
const VERS_FORM: Record<string, string> = {
  nom: 'nom', prenom: 'prenom', numeroPasseport: 'referenceDoc', dateNaissance: 'dateNaissance', dateExpiration: 'dateValiditeDoc',
  dateDelivrance: 'dateDelivranceDoc', nationalite: 'nationalite', typePassager: 'clientType', sexe: 'sexe',
};

export default function NouveauBeneficiaireModal({ fiche, clientFactureId, typePassagerLigne, jourDuVol, onFermer, onPret }: {
  /** Fiche passager du devis (prérempli + scan) ; absente = saisie libre */
  fiche?: PiecePasseport | null;
  /** Client facturé du dossier (obligatoire sans fiche) */
  clientFactureId?: string | null;
  /** Type de passager de la ligne : proposé par défaut sans fiche */
  typePassagerLigne?: string | null;
  /** Date du vol : type de passager déduit de l'âge à la lecture du scan */
  jourDuVol?: string | null;
  onFermer: () => void;
  /** Bénéficiaire créé, ou existant repris : à ajouter comme passager */
  onPret: (b: BeneficiaireCree) => void;
}) {
  const f = fiche ? ficheDePiece(fiche) : null;
  const [form, setForm] = useState(() => ({
    nom: f?.nom ?? '', prenom: f?.prenom ?? '', nationalite: f?.nationalite ?? '',
    typeDoc: fiche?.typeDocument || 'PASSEPORT', referenceDoc: f?.numeroPasseport ?? '',
    dateNaissance: f?.dateNaissance ?? '', dateDelivranceDoc: f?.dateDelivrance ?? '', dateValiditeDoc: f?.dateExpiration ?? '',
    clientType: f?.typePassager || typePassagerLigne || 'ADULTE', sexe: f?.sexe ?? '', tel: '', whatsapp: '',
  }));
  const [document, setDocument] = useState<File | null>(null);
  const [lecture, setLecture] = useState<EtatLecture | null>(null);
  const docCourant = useRef<File | null>(null);
  // Champs saisis à la main : la lecture du scan ne les écrase pas
  const touches = useRef<Set<string>>(new Set());

  /** Scan choisi : lecture automatique de la bande MRZ, qui remplit les champs (à vérifier) */
  const choisirScan = async (f: File | null) => {
    setDocument(f);
    docCourant.current = f;
    if (!f) { setLecture(null); return; }
    // Lecture automatique : bande MRZ des passeports seulement
    if (form.typeDoc !== 'PASSEPORT') { setLecture(null); return; }
    await lire(f, () => docCourant.current === f);
  };
  /** Scan déjà joint au devis : relu à la demande */
  const lireScanDevis = () => { if (fiche?.chemin) void lire(null, () => docCourant.current === null); };
  const lire = async (f: File | null, toujoursActuel: () => boolean) => {
    setLecture({ etat: 'lecture' });
    try {
      const jour = jourDuVol ? new Date(jourDuVol) : undefined;
      const opts = { jourDuVol: jour && !Number.isNaN(jour.getTime()) ? jour : undefined };
      const lu = f ? await lirePasseport(f, opts) : await lirePasseportDepuisUrl(urlFichier(fiche!.chemin), { nom: fiche!.nomOriginal, ...opts });
      if (!toujoursActuel()) return;
      if (!lu) { setLecture({ etat: 'illisible' }); return; }
      let remplis = 0;
      setForm((x) => {
        const n = { ...x } as Record<string, string>;
        Object.entries(lu.fiche).forEach(([k, v]) => {
          const champ = VERS_FORM[k];
          if (!champ || !v || touches.current.has(champ)) return;
          if (n[champ] !== v) { n[champ] = v; remplis += 1; }
        });
        return n as typeof x;
      });
      setLecture({ etat: 'lu', remplis, aVerifier: lu.aVerifier.map((k) => VERS_FORM[k] ?? k) });
    } catch {
      if (toujoursActuel()) setLecture({ etat: 'illisible', message: 'La lecture automatique a échoué : remplissez les champs.' });
    }
  };
  const champCls = (k: string) => inputCls + (lecture?.etat === 'lu' && lecture.aVerifier.includes(k) ? aVerifierCls : '');
  const [enCours, setEnCours] = useState(false);
  const [existant, setExistant] = useState<ErreurBeneficiaireExterne['existant'] | null>(null);
  const [messageExistant, setMessageExistant] = useState('');
  const set = (k: keyof typeof form) => (e: { target: { value: string } }) => {
    touches.current.add(k);
    setForm((x) => ({ ...x, [k]: e.target.value }));
  };

  const valider = async (e: FormEvent) => {
    e.preventDefault();
    if (enCours) return;
    const manquants = champsManquantsIdentite(form);
    if (manquants.length) { toast.warning(`À remplir : ${manquants.join(', ')}`); return; }
    if (!fiche && !clientFactureId) { toast.warning('Choisissez d\'abord le client facturé du dossier.'); return; }
    setEnCours(true);
    try {
      const b = await createBeneficiaireExterne({
        ...(fiche ? { passeportPieceId: fiche.id } : {}),
        ...(clientFactureId ? { clientFactureId } : {}),
        nom: form.nom.trim(), prenom: form.prenom.trim(), nationalite: form.nationalite.trim(),
        referenceDoc: form.referenceDoc.trim(), typeDoc: form.typeDoc as 'PASSEPORT' | 'LAISSE_PASSER' | 'CIN',
        dateNaissance: form.dateNaissance || undefined, dateDelivranceDoc: form.dateDelivranceDoc || undefined,
        dateValiditeDoc: form.dateValiditeDoc || undefined, clientType: form.clientType, sexe: form.sexe || undefined,
        tel: form.tel.trim() || undefined, whatsapp: form.whatsapp.trim() || undefined, document,
      });
      const info = b.clientbeneficiaireInfo?.[0];
      if (!info) throw new Error('Bénéficiaire créé sans identité');
      if (b.syncOdoo === 'ECHEC') toast.warning(`${b.libelle} créé, mais pas encore dans Odoo : ${b.syncOdooMessage ?? 'envoi refusé'}. Relancez depuis la liste des passagers.`, 'Nouveau bénéficiaire');
      else toast.success(`${b.libelle} créé${b.syncOdoo === 'OK' ? ' et envoyé à Odoo' : ''}`, 'Nouveau bénéficiaire');
      onPret({
        beneficiaireId: b.id, infoId: info.id, nomComplet: `${info.prenom ?? ''} ${info.nom ?? ''}`.trim() || b.libelle,
        clientType: info.clientType, identite: info, syncOdoo: b.syncOdoo, syncOdooMessage: b.syncOdooMessage ?? null,
      });
    } catch (err) {
      if (err instanceof ErreurBeneficiaireExterne && err.code === 'BENEFICIAIRE_EXISTANT' && err.existant) {
        setExistant(err.existant);
        setMessageExistant(err.message);
      } else {
        toast.error(err instanceof Error ? err.message : 'Création impossible', 'Nouveau bénéficiaire');
      }
    } finally {
      setEnCours(false);
    }
  };

  const reprendre = async () => {
    if (!existant) return;
    setEnCours(true);
    try {
      // Personne existante pas encore liée au client facturé : on la lie d'abord
      if (existant.lieAuClientFacture === false && clientFactureId) {
        await lierBeneficiaireAuClientFacture(clientFactureId, existant.clientbeneficiaireId);
      }
      onPret({
        beneficiaireId: existant.clientbeneficiaireId, infoId: existant.clientbeneficiaireInfoId,
        nomComplet: `${existant.prenom ?? ''} ${existant.nom ?? ''}`.trim() || 'Passager',
        clientType: existant.clientType ?? null,
        identite: { referenceDoc: existant.referenceDoc, nom: existant.nom, prenom: existant.prenom, dateNaissance: existant.dateNaissance ?? null },
      });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Reprise impossible');
    } finally {
      setEnCours(false);
    }
  };

  return createPortal(
    <ModalAdmin ouvert onFermer={onFermer} onSubmit={existant ? undefined : valider} enCours={enCours} largeur="max-w-2xl"
      titre="Nouveau bénéficiaire"
      sousTitre={fiche ? `Depuis la fiche du devis : ${nomFiche(fiche)}` : 'Créé chez nous, lié au client facturé du dossier'}
      icone={<UserPlus size={16} aria-hidden="true" />}
      libelleValider="Créer et ajouter comme passager"
      pied={existant ? (
        <>
          <button type="button" onClick={() => setExistant(null)} disabled={enCours}
            className="h-9 rounded-lg px-4 text-sm font-medium text-slate-600 hover:bg-slate-100">Revenir au formulaire</button>
          <button type="button" onClick={reprendre} disabled={enCours}
            className="h-9 rounded-lg bg-indigo-600 px-4 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50">
            Reprendre ce bénéficiaire
          </button>
        </>
      ) : undefined}>
      {existant ? (
        <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          <p className="font-semibold">Ce bénéficiaire existe déjà</p>
          <p className="mt-1 text-xs">{messageExistant}</p>
          <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-xs">
            <dt className="text-amber-700">Nom</dt><dd className="font-medium">{existant.prenom} {existant.nom}</dd>
            <dt className="text-amber-700">Document</dt><dd className="font-mono">{existant.typeDoc} {existant.referenceDoc}</dd>
            {existant.dateNaissance && (<><dt className="text-amber-700">Naissance</dt><dd>{new Date(existant.dateNaissance).toLocaleDateString('fr-FR')}</dd></>)}
            <dt className="text-amber-700">Trouvé par</dt><dd>{existant.critere === 'DOCUMENT' ? 'même n° de document' : 'même nom et date de naissance'}</dd>
            <dt className="text-amber-700">Client facturé</dt><dd>{existant.lieAuClientFacture ? 'déjà lié' : 'pas encore lié : il le sera en le reprenant'}</dd>
          </dl>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div><label className={labelCls}>Nom *</label><input value={form.nom} onChange={set('nom')} className={champCls('nom')} /></div>
            <div><label className={labelCls}>Prénom *</label><input value={form.prenom} onChange={set('prenom')} className={champCls('prenom')} /></div>
            <div><label className={labelCls}>Nationalité *</label><input value={form.nationalite} onChange={set('nationalite')} className={champCls('nationalite')} /></div>
            <div>
              <label className={labelCls}>Type de document</label>
              <select value={form.typeDoc} onChange={set('typeDoc')} className={inputCls}>
                {TYPES_DOC.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
              </select>
            </div>
            <div><label className={labelCls}>N° du document *</label><input value={form.referenceDoc} onChange={set('referenceDoc')} className={`${champCls('referenceDoc')} font-mono`} /></div>
            <div>
              <label className={labelCls}>Type de passager</label>
              <select value={form.clientType} onChange={set('clientType')} className={champCls('clientType')}>
                {TYPES_CLIENT.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
              </select>
              {!!typePassagerLigne && form.clientType !== typePassagerLigne && (
                <p className="mt-1 text-2xs text-amber-700">Différent du type de la ligne : il ne pourra pas y être ajouté</p>
              )}
            </div>
            <div><label className={labelCls}>Date de naissance *</label><input type="date" value={form.dateNaissance} onChange={set('dateNaissance')} className={champCls('dateNaissance')} /></div>
            <div><label className={labelCls}>Délivré le{datesDocumentObligatoires(form.typeDoc) ? ' *' : ' (facult.)'}</label><input type="date" value={form.dateDelivranceDoc} onChange={set('dateDelivranceDoc')} className={champCls('dateDelivranceDoc')} /></div>
            <div><label className={labelCls}>Expire le{datesDocumentObligatoires(form.typeDoc) ? ' *' : ' (facult.)'}</label><input type="date" value={form.dateValiditeDoc} onChange={set('dateValiditeDoc')} className={champCls('dateValiditeDoc')} /></div>
            <div>
              <label className={labelCls}>Sexe</label>
              <select value={form.sexe} onChange={set('sexe')} className={champCls('sexe')}>
                <option value="">—</option>
                {SEXES_FICHE.map((s) => <option key={s.code} value={s.code}>{s.libelle}</option>)}
              </select>
            </div>
            <div><label className={labelCls}>Téléphone</label><input value={form.tel} onChange={set('tel')} className={inputCls} /></div>
            <div><label className={labelCls}>WhatsApp</label><input value={form.whatsapp} onChange={set('whatsapp')} className={inputCls} /></div>
          </div>
          <div>
            <div className="flex items-center justify-between gap-2">
              <p className={labelCls}>Scan du document {fiche ? '(facultatif : celui du devis est repris)' : '(facultatif)'}</p>
              {fiche?.chemin && !document && form.typeDoc === 'PASSEPORT' && (
                <button type="button" onClick={lireScanDevis} disabled={lecture?.etat === 'lecture'}
                  className="mb-1 text-xs font-medium text-blue-600 hover:underline disabled:text-slate-400">
                  Lire le passeport du devis
                </button>
              )}
            </div>
            <ChampPreuve libelleErreur="Le scan" placeholder={form.typeDoc === 'PASSEPORT' ? 'Choisir le scan du passeport (lecture automatique)' : 'Choisir le scan du document'} file={document}
              onChange={(f) => { void choisirScan(f); }} existant={fiche?.chemin ?? null} onErreur={(m) => toast.error(m)} />
            {form.typeDoc !== 'PASSEPORT' && (
              <p className="mt-1.5 text-xs text-slate-500">Lecture automatique : passeports seulement. Pour une CIN ou un laissez-passer, remplissez les champs.</p>
            )}
            {lecture?.etat === 'lecture' && (
              <p className="mt-1.5 flex items-center gap-1.5 text-xs text-indigo-700">
                <span className="h-3 w-3 animate-spin rounded-full border-2 border-indigo-600 border-t-transparent" /> Lecture du passeport…
              </p>
            )}
            {lecture?.etat === 'lu' && (
              <p className={`mt-1.5 text-xs ${lecture.aVerifier.length ? 'text-amber-700' : 'text-emerald-700'}`}>
                Passeport lu : {lecture.remplis} champ{lecture.remplis > 1 ? 's' : ''} rempli{lecture.remplis > 1 ? 's' : ''}
                {lecture.aVerifier.length ? ` · à vérifier : ${lecture.aVerifier.map((k) => LIBELLES_CHAMPS[k] ?? k).join(', ')}` : ' · bande lisible, vérifiez quand même'}
              </p>
            )}
            {lecture?.etat === 'illisible' && (
              <p className="mt-1.5 text-xs text-amber-700">{lecture.message ?? 'Bande MRZ illisible sur ce scan : remplissez les champs.'}</p>
            )}
          </div>
          <p className="text-2xs text-slate-500">
            Le bénéficiaire est créé dans le workflow, lié au client facturé du dossier, puis envoyé à Odoo.
          </p>
        </>
      )}
    </ModalAdmin>,
    window.document.body,
  );
}
