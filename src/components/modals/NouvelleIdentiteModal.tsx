// Nouvelle identité (clientbeneficiaireInfo) d'un bénéficiaire existant, depuis la confirmation d'une ligne.
// Le bénéficiaire lui-même ne se crée pas ici (géré ailleurs) : seules ses identités se créent de notre côté.
// Pièce jointe : un passeport déjà déposé au devis (même fichier, renvoyé au serveur) ou un nouveau fichier.
import { useState, type FormEvent } from 'react';
import { useDispatch } from 'react-redux';
import { FiUserPlus } from 'react-icons/fi';
import type { AppDispatch } from '../../app/store';
import {
  createClientBeneficiaireInfos,
  fetchClientBeneficiaireInfos,
  LIBELLE_TYPE_DOC,
  type TypeDocIdentite,
} from '../../app/portail_client/clientBeneficiaireInfosSlice';
import type { PiecePasseport } from '../../app/front_office/prospectionsLignesSlice';
import { nomFiche, pieceAFiche, SEXES_FICHE } from '../../app/front_office/fichePasseport';
import { ModalAdmin, ChampAdmin, inputAdmin } from '../admin';
import { ChampPreuve } from '../ui/Preuve';
import { champsManquantsIdentite, datesDocumentObligatoires } from '../../utils/documentIdentite';
import { toast } from '../Toast/toast';
import { urlFichier } from '../../service/env';

type ClientType = 'ADULTE' | 'ENFANT' | 'BEBE' | 'JEUNE';
const CLIENT_TYPES: ClientType[] = ['ADULTE', 'ENFANT', 'BEBE', 'JEUNE'];
// OCI exclu : pas valable pour voyager
const TYPES_DOC: TypeDocIdentite[] = ['PASSEPORT', 'LAISSE_PASSER', 'CIN'];

/** Identité créée, prête à être ajoutée comme passager */
export interface IdentiteCreee {
  infoId: string;
  nomComplet: string;
  /** Passeport du devis utilisé comme pièce jointe (à rattacher au passager) */
  passeportPieceId: string | null;
  /** Identité saisie (comparée à la fiche du devis) */
  identite?: { referenceDoc: string; nom: string; prenom: string; dateValiditeDoc: string; dateNaissance?: string | null };
  /** Type de passager de l'identité créée (contrôlé contre celui de la ligne) */
  clientType?: string;
}

const jour = (d?: string | null) => (d ? d.slice(0, 10) : '');
/** Champs du formulaire repris de la fiche passager du passeport (saisie au devis) */
const depuisFiche = (p?: PiecePasseport | null) => ({
  prenom: p?.prenom ?? '',
  nom: p?.nom ?? '',
  nationalite: p?.nationalite ?? '',
  referenceDoc: p?.numeroPasseport ?? '',
  dateValiditeDoc: jour(p?.dateExpiration),
  dateDelivranceDoc: jour(p?.dateDelivrance),
  dateNaissance: jour(p?.dateNaissance),
  sexe: p?.sexe ?? '',
  ...(p?.typePassager && (CLIENT_TYPES as string[]).includes(p.typePassager) ? { clientType: p.typePassager as ClientType } : {}),
  ...(p?.typeDocument && p.typeDocument !== 'PASSEPORT' ? { typeDoc: p.typeDocument as TypeDocIdentite } : {}),
});

/** Récupère le fichier d'un passeport du devis pour le renvoyer comme pièce jointe de l'identité */
async function fichierDuPasseport(p: PiecePasseport): Promise<File> {
  const res = await fetch(urlFichier(p.chemin), { credentials: 'include' });
  if (!res.ok) throw new Error(`Passeport du devis illisible (${res.status})`);
  const blob = await res.blob();
  // Type tiré de l'extension : le serveur peut livrer le fichier en application/octet-stream, refusé à l'envoi
  const ext = (p.nomOriginal || p.chemin).toLowerCase().match(/\.(png|jpe?g|webp|pdf)$/)?.[1];
  const type = ext === 'pdf' ? 'application/pdf' : ext === 'png' ? 'image/png' : ext === 'webp' ? 'image/webp'
    : ext ? 'image/jpeg' : blob.type && blob.type !== 'application/octet-stream' ? blob.type : 'application/octet-stream';
  return new File([blob], p.nomOriginal || 'passeport', { type });
}

export default function NouvelleIdentiteModal({ beneficiaireId, beneficiaireLibelle, passeportsDevis, pieceInitialeId, typePassagerLigne, onFermer, onCreee }: {
  beneficiaireId: string;
  beneficiaireLibelle: string;
  /** Passeports déposés sur la ligne au devis */
  passeportsDevis: PiecePasseport[];
  /** Passeport du devis dont la fiche préremplit le formulaire */
  pieceInitialeId?: string | null;
  onFermer: () => void;
  /** Type de passager de la ligne : type proposé par défaut (sans fiche du devis) */
  typePassagerLigne?: string | null;
  onCreee: (identite: IdentiteCreee) => void;
}) {
  const dispatch = useDispatch<AppDispatch>();
  // Préremplissage seulement depuis la fiche choisie ; sans elle, le 1er passeport reste la pièce jointe par défaut
  const pieceFiche = passeportsDevis.find((p) => p.id === pieceInitialeId) ?? null;
  const pieceInitiale = pieceFiche ?? passeportsDevis[0] ?? null;
  const [form, setForm] = useState(() => ({
    clientType: (typePassagerLigne && (CLIENT_TYPES as string[]).includes(typePassagerLigne) ? typePassagerLigne : 'ADULTE') as ClientType,
    typeDoc: 'PASSEPORT' as TypeDocIdentite,
    tel: '', whatsapp: '',
    ...depuisFiche(pieceFiche),
  }));
  // Pièce jointe : id d'un passeport du devis, ou '' pour un nouveau fichier
  const [pieceDevisId, setPieceDevisId] = useState<string>(pieceInitiale?.id ?? '');
  // Autre passeport choisi : sa fiche complète les champs encore vides
  const choisirPiece = (id: string) => {
    setPieceDevisId(id);
    const fiche = depuisFiche(passeportsDevis.find((p) => p.id === id));
    setForm((f) => {
      const n = { ...f };
      (Object.keys(fiche) as (keyof typeof fiche)[]).forEach((k) => {
        if (fiche[k] && !f[k]) (n as Record<string, string>)[k] = fiche[k] as string;
      });
      return n;
    });
  };
  const [fichier, setFichier] = useState<File | null>(null);
  const [enCours, setEnCours] = useState(false);

  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    setForm((f) => ({ ...f, [k]: e.target.value }));

  const valider = async (e: FormEvent) => {
    e.preventDefault();
    if (enCours) return;
    const manquants = champsManquantsIdentite(form);
    if (manquants.length) {
      toast.warning(`À remplir : ${manquants.join(', ')}`);
      return;
    }
    if (form.dateValiditeDoc && form.dateValiditeDoc < new Date().toISOString().slice(0, 10)) {
      toast.warning('Le document est expiré : il ne peut pas servir pour voyager.');
      return;
    }
    setEnCours(true);
    try {
      const piece = passeportsDevis.find((p) => p.id === pieceDevisId) ?? null;
      const document = piece ? await fichierDuPasseport(piece) : fichier ?? undefined;
      const res = await dispatch(createClientBeneficiaireInfos({
        clientbeneficiaireId: beneficiaireId,
        prenom: form.prenom.trim(),
        nom: form.nom.trim(),
        nationalite: form.nationalite.trim(),
        clientType: form.clientType,
        typeDoc: form.typeDoc,
        referenceDoc: form.referenceDoc.trim(),
        dateDelivranceDoc: form.dateDelivranceDoc,
        dateValiditeDoc: form.dateValiditeDoc,
        dateNaissance: form.dateNaissance || undefined,
        sexe: form.sexe || undefined,
        tel: form.tel.trim() || undefined,
        whatsapp: form.whatsapp.trim() || undefined,
        document,
      }));
      if (createClientBeneficiaireInfos.rejected.match(res)) {
        toast.error(String(res.payload ?? "L'identité n'a pas été créée"));
        return;
      }
      const info = res.payload.data;
      dispatch(fetchClientBeneficiaireInfos(beneficiaireId));
      toast.success(`Identité de ${form.prenom.trim()} ${form.nom.trim()} créée et ajoutée.`);
      onCreee({
        infoId: info.id,
        nomComplet: `${info.prenom ?? form.prenom} ${info.nom ?? form.nom}`.trim(),
        passeportPieceId: piece?.id ?? null,
        clientType: form.clientType,
        identite: {
          referenceDoc: form.referenceDoc.trim(), nom: form.nom.trim(), prenom: form.prenom.trim(),
          dateValiditeDoc: form.dateValiditeDoc, dateNaissance: form.dateNaissance || null,
        },
      });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "L'identité n'a pas été créée");
    } finally {
      setEnCours(false);
    }
  };

  return (
    <ModalAdmin ouvert onFermer={onFermer} onSubmit={valider} enCours={enCours} largeur="max-w-2xl"
      titre="Nouvelle identité" sousTitre={`Pour le bénéficiaire ${beneficiaireLibelle}`}
      icone={<FiUserPlus size={16} aria-hidden="true" />} libelleValider="Créer et ajouter le passager">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <ChampAdmin libelle="Prénom" requis><input className={inputAdmin} value={form.prenom} onChange={set('prenom')} autoFocus /></ChampAdmin>
        <ChampAdmin libelle="Nom" requis><input className={inputAdmin} value={form.nom} onChange={set('nom')} /></ChampAdmin>
        <ChampAdmin libelle="Nationalité" requis><input className={inputAdmin} value={form.nationalite} onChange={set('nationalite')} placeholder="Malagasy" /></ChampAdmin>
        <ChampAdmin libelle="Type de passager" requis>
          <select className={inputAdmin} value={form.clientType} onChange={set('clientType')}>
            {CLIENT_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
          </select>
        </ChampAdmin>
        <ChampAdmin libelle="Type de document" requis>
          <select className={inputAdmin} value={form.typeDoc} onChange={set('typeDoc')}>
            {TYPES_DOC.map((t) => <option key={t} value={t}>{LIBELLE_TYPE_DOC[t]}</option>)}
          </select>
        </ChampAdmin>
        <ChampAdmin libelle="N° du document" requis><input className={inputAdmin} value={form.referenceDoc} onChange={set('referenceDoc')} /></ChampAdmin>
        <ChampAdmin libelle="Délivré le" requis={datesDocumentObligatoires(form.typeDoc)}><input type="date" className={inputAdmin} value={form.dateDelivranceDoc} onChange={set('dateDelivranceDoc')} /></ChampAdmin>
        <ChampAdmin libelle="Valide jusqu'au" requis={datesDocumentObligatoires(form.typeDoc)}><input type="date" className={inputAdmin} value={form.dateValiditeDoc} onChange={set('dateValiditeDoc')} /></ChampAdmin>
        <ChampAdmin libelle="Date de naissance" requis><input type="date" className={inputAdmin} value={form.dateNaissance} onChange={set('dateNaissance')} /></ChampAdmin>
        <ChampAdmin libelle="Sexe">
          <select className={inputAdmin} value={form.sexe} onChange={set('sexe')}>
            <option value="">—</option>
            {SEXES_FICHE.map((s) => <option key={s.code} value={s.code}>{s.libelle}</option>)}
          </select>
        </ChampAdmin>
        <ChampAdmin libelle="Téléphone"><input className={inputAdmin} value={form.tel} onChange={set('tel')} /></ChampAdmin>
      </div>

      <fieldset>
        <legend className="mb-1.5 text-2xs font-medium uppercase tracking-wide text-slate-500">Pièce jointe</legend>
        <div className="flex flex-col gap-1.5">
          {passeportsDevis.map((p) => (
            <label key={p.id} className="flex cursor-pointer items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm hover:bg-slate-50">
              <input type="radio" name="piece" checked={pieceDevisId === p.id} onChange={() => choisirPiece(p.id)} />
              <span className="min-w-0 flex-1 truncate text-slate-800">{pieceAFiche(p) ? `${nomFiche(p)} · ${p.nomOriginal}` : p.nomOriginal}</span>
              <span className="text-2xs text-slate-400">passeport du devis</span>
              <a href={urlFichier(p.chemin)} target="_blank" rel="noopener noreferrer"
                className="text-xs font-medium text-blue-600 hover:underline" onClick={(e) => e.stopPropagation()}>Ouvrir</a>
            </label>
          ))}
          <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm hover:bg-slate-50">
            <input type="radio" name="piece" checked={pieceDevisId === ''} onChange={() => setPieceDevisId('')} />
            <span className="text-slate-800">{passeportsDevis.length ? 'Un autre fichier' : 'Fichier du document'}</span>
            <span className="text-2xs text-slate-400">(facultatif)</span>
          </label>
          {pieceDevisId === '' && (
            <ChampPreuve libelleErreur="Le document" placeholder="Choisir le scan du document"
              file={fichier} onChange={setFichier} onErreur={(m) => toast.error(m)} />
          )}
        </div>
      </fieldset>
    </ModalAdmin>
  );
}
