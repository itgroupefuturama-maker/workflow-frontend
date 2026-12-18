// Passeports d'une ligne depuis l'onglet Devis (refonte §1.5) : facultatifs, rangés sur la ligne de prospection.
// Chaque passeport porte une fiche passager (2026-12-11_PASSAGERS_DEVIS_ET_PRIX_ACHAT_REPONSE §1), possible même
// sur « Client à définir » : elle sert à la confirmation pour choisir ou créer l'identité du passager.
// Sur un retour, le serveur range passeports et fiches sur l'aller. Ligne émise : 409 LIGNE_EMISE.
// Lecture automatique (OCR de la bande MRZ, dans le navigateur) : dès qu'un fichier est choisi, sa fiche se remplit ;
// seuls les champs vides sont remplis, l'agent vérifie avant l'envoi.
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { FileText, IdCard, Loader2, Pencil, ScanText, Trash2, X } from 'lucide-react';
import { lirePasseport, lirePasseportDepuisUrl } from '../../../../../app/front_office/ocrPasseport/lirePasseport';
import type { LectureMrz } from '../../../../../app/front_office/ocrPasseport/mrz';
import { ModalAdmin } from '../../../../../components/admin';
import ChampPasseports from '../../../../../components/ui/ChampPasseports';
import ChampsFichePasseport from '../../../../../components/ui/ChampsFichePasseport';
import { toast } from '../../../../../components/Toast/toast';
import { messageErreurApi } from '../../../../../components/modals/commissionEntete';
import { urlFichier } from '../../../../../service/env';
import {
  ajouterPasseports, chargerPasseports, modifierFichePasseport, retirerPasseport,
} from '../../../../../app/front_office/prospectionLigneApi';
import type { PiecePasseport } from '../../../../../app/front_office/prospectionsLignesSlice';
import {
  ficheDePiece, ficheEstVide, ficheVide, libelleTypeDocument, nomFiche, pieceAFiche, versPayloadFiche, type FichePasseportSaisie,
} from '../../../../../app/front_office/fichePasseport';

const fmtJour = (d?: string | null) => (d ? new Date(d).toLocaleDateString('fr-FR') : null);

type ChampFiche = keyof FichePasseportSaisie;
/** État de la lecture automatique d'un passeport */
type Lecture =
  | { etat: 'lecture' }
  | { etat: 'lu'; valide: boolean; aVerifier: ChampFiche[]; remplis: number }
  | { etat: 'illisible'; message?: string };

const LIBELLES: Record<ChampFiche, string> = {
  nom: 'nom', prenom: 'prénom', numeroPasseport: 'n° de passeport', dateNaissance: 'naissance',
  dateExpiration: 'expiration', nationalite: 'nationalité', typePassager: 'type', sexe: 'sexe',
  dateDelivrance: 'délivrance, déduite de l’expiration', typeDocument: 'document',
};
/** Lecture automatique : bande MRZ des passeports seulement */
const NON_LISIBLE = 'Lecture automatique : passeports seulement. Pour une CIN ou un laissez-passer, remplissez la fiche à la main.';

/** Remplit les champs vides de la fiche avec ceux lus ; renvoie aussi le nombre de champs remplis */
function completerFiche(fiche: FichePasseportSaisie, lu: LectureMrz['fiche']): [FichePasseportSaisie, number] {
  const out = { ...fiche };
  let n = 0;
  (Object.keys(lu) as ChampFiche[]).forEach((k) => {
    const v = lu[k];
    if (v && !out[k].trim()) { out[k] = v; n += 1; }
  });
  return [out, n];
}

/** Champs modifiés par l'agent : ils ne sont plus « à vérifier » */
const sansChampsTouches = (avant: FichePasseportSaisie, apres: FichePasseportSaisie, aVerifier: ChampFiche[]) =>
  aVerifier.filter((k) => avant[k] === apres[k]);

function BandeauLecture({ lecture, onRelire }: { lecture?: Lecture; onRelire?: () => void }) {
  if (!lecture) return null;
  if (lecture.etat === 'lecture') {
    return (
      <p className="flex items-center gap-1.5 text-2xs text-indigo-700">
        <Loader2 size={12} className="animate-spin" aria-hidden="true" /> Lecture du passeport… (quelques secondes la première fois)
      </p>
    );
  }
  if (lecture.etat === 'illisible') {
    return (
      <p className="flex flex-wrap items-center gap-1.5 text-2xs text-slate-600">
        <ScanText size={12} aria-hidden="true" />
        {lecture.message ?? 'Bande du passeport illisible (photo floue, coupée ou de travers). Si ce n’est pas un passeport, choisissez « CIN » ou « Laissez-passer » et remplissez la fiche.'}
        {onRelire && <button type="button" onClick={onRelire} className="font-medium text-indigo-700 hover:underline">Relire</button>}
      </p>
    );
  }
  const aVoir = lecture.aVerifier.map((k) => LIBELLES[k]).join(', ');
  return (
    <p className={`flex items-center gap-1.5 text-2xs ${lecture.aVerifier.length ? 'text-amber-800' : 'text-emerald-700'}`}>
      <ScanText size={12} aria-hidden="true" />
      {lecture.remplis === 0
        ? 'Passeport lu : la fiche était déjà remplie, rien n’a été changé.'
        : lecture.aVerifier.length
          ? `Lu automatiquement : vérifiez les champs en orange (${aVoir}).`
          : 'Lu automatiquement depuis le passeport : vérifiez avant d’envoyer.'}
    </p>
  );
}

export default function PasseportsLigneModal({ ligne, onFermer, onModifie }: {
  /** `nombre` : passagers de la ligne (compteur des fiches renseignées) ; `dateDepart` : type de passager selon l'âge */
  ligne: { id: string; numeroDosRef: string; nombre?: number | null; dateDepart?: string | null } | null;
  onFermer: () => void;
  /** Liste à jour des passeports (avec leurs fiches) après chaque changement */
  onModifie?: (passeports: PiecePasseport[]) => void;
}) {
  const [existants, setExistants] = useState<PiecePasseport[]>([]);
  const [fichiers, setFichiers] = useState<File[]>([]);
  const [fiches, setFiches] = useState<FichePasseportSaisie[]>([]);
  const [chargement, setChargement] = useState(false);
  const [enCours, setEnCours] = useState(false);
  // Fiche d'une pièce existante en cours de modification
  const [edition, setEdition] = useState<{ id: string; fiche: FichePasseportSaisie } | null>(null);
  const [action, setAction] = useState<string | null>(null);
  // Lecture automatique : par fichier à envoyer, et pour la pièce en cours de modification
  const [lectures, setLectures] = useState<Map<File, Lecture>>(new Map());
  const [lectureEdition, setLectureEdition] = useState<Lecture | undefined>();
  const fichiersRef = useRef<File[]>([]);
  fichiersRef.current = fichiers;
  const fichesRef = useRef<FichePasseportSaisie[]>([]);
  fichesRef.current = fiches;
  const editionRef = useRef(edition);
  editionRef.current = edition;
  const jourDuVol = ligne?.dateDepart ? new Date(ligne.dateDepart) : undefined;

  useEffect(() => {
    if (!ligne) return;
    setFichiers([]);
    setFiches([]);
    setEdition(null);
    setLectures(new Map());
    setLectureEdition(undefined);
    setChargement(true);
    let annule = false;
    chargerPasseports(ligne.id).then(
      (p) => { if (!annule) { setExistants(p); setChargement(false); onModifie?.(p); } },
      () => { if (!annule) { setExistants([]); setChargement(false); } },
    );
    return () => { annule = true; };
  }, [ligne]);

  if (!ligne) return null;

  const majExistants = (p: PiecePasseport[]) => { setExistants(p); onModifie?.(p); };

  const majLecture = (f: File, l: Lecture) => setLectures((m) => new Map(m).set(f, l));

  /** Lit un fichier à envoyer et complète sa fiche (le fichier peut avoir été enlevé entre-temps) */
  const lireFichier = async (f: File) => {
    majLecture(f, { etat: 'lecture' });
    try {
      const lu = await lirePasseport(f, { jourDuVol });
      if (!fichiersRef.current.includes(f)) return;
      if (!lu) { majLecture(f, { etat: 'illisible' }); return; }
      const i = fichiersRef.current.indexOf(f);
      const [fiche, remplis] = completerFiche(fichesRef.current[i] ?? ficheVide(), lu.fiche);
      fichesRef.current = fichesRef.current.map((x, j) => (j === i ? fiche : x));
      setFiches((prev) => { const n = [...prev]; n[i] = fiche; return n; });
      majLecture(f, { etat: 'lu', valide: lu.valide, aVerifier: lu.aVerifier, remplis });
    } catch {
      majLecture(f, { etat: 'illisible', message: 'La lecture automatique a échoué : remplissez la fiche.' });
    }
  };

  /** Lit le passeport déjà enregistré en cours de modification et complète sa fiche */
  const lirePiece = async (p: PiecePasseport) => {
    setLectureEdition({ etat: 'lecture' });
    try {
      const lu = await lirePasseportDepuisUrl(urlFichier(p.chemin), { nom: p.nomOriginal, jourDuVol });
      const ed = editionRef.current;
      if (!ed || ed.id !== p.id) return;
      if (!lu) { setLectureEdition({ etat: 'illisible' }); return; }
      const [fiche, remplis] = completerFiche(ed.fiche, lu.fiche);
      setEdition({ id: p.id, fiche });
      setLectureEdition({ etat: 'lu', valide: lu.valide, aVerifier: lu.aVerifier, remplis });
    } catch {
      setLectureEdition({ etat: 'illisible', message: 'La lecture automatique a échoué : remplissez la fiche.' });
    }
  };

  const ouvrirEdition = (p: PiecePasseport) => {
    if (edition?.id === p.id) { setEdition(null); setLectureEdition(undefined); return; }
    const fiche = ficheDePiece(p);
    setEdition({ id: p.id, fiche });
    setLectureEdition(undefined);
    editionRef.current = { id: p.id, fiche };
    // Fiche vide : lecture automatique tout de suite
    if (ficheEstVide(fiche)) void lirePiece(p);
  };

  // Fichiers choisis : une fiche par fichier, gardée pour les fichiers déjà présents
  const changerFichiers = (nouveaux: File[]) => {
    setFiches((prev) => nouveaux.map((f) => {
      const i = fichiers.indexOf(f);
      return i >= 0 ? prev[i] ?? ficheVide() : ficheVide();
    }));
    setFichiers(nouveaux);
    fichiersRef.current = nouveaux;
    // Nouveaux fichiers : lecture automatique, l'un après l'autre (un seul moteur)
    const aLire = nouveaux.filter((f) => !fichiers.includes(f));
    void (async () => { for (const f of aLire) await lireFichier(f); })();
  };
  const enleverFichier = (i: number) => {
    setFichiers((prev) => prev.filter((_, j) => j !== i));
    setFiches((prev) => prev.filter((_, j) => j !== i));
  };
  const lectureEnCours = fichiers.some((f) => lectures.get(f)?.etat === 'lecture');

  const valider = async (e: FormEvent) => {
    e.preventDefault();
    if (enCours) return; // double clic ou Entrée pendant l'envoi : un seul envoi
    if (fichiers.length === 0) { toast.info('Choisissez d’abord un ou plusieurs fichiers'); return; }
    if (lectureEnCours) { toast.info('Lecture du passeport en cours : patientez un instant avant d’envoyer.'); return; }
    setEnCours(true);
    try {
      // Fiches dans l'ordre des fichiers ; les fiches vides en fin de liste ne sont pas envoyées
      let n = fiches.length;
      while (n > 0 && ficheEstVide(fiches[n - 1])) n--;
      majExistants(await ajouterPasseports(ligne.id, fichiers, fiches.slice(0, n).map(versPayloadFiche)));
      toast.success(`${fichiers.length} passeport${fichiers.length > 1 ? 's' : ''} ajouté${fichiers.length > 1 ? 's' : ''}`);
      // La fenêtre reste ouverte : l'agent voit la liste des pièces jointes
      setFichiers([]);
      setFiches([]);
      setLectures(new Map());
    } catch (err) {
      toast.error(messageErreurApi(err, 'Les passeports n’ont pas pu être ajoutés'), 'Passeports');
    } finally {
      setEnCours(false);
    }
  };

  const enregistrerFiche = async () => {
    if (!edition || action) return;
    setAction(edition.id);
    try {
      majExistants(await modifierFichePasseport(ligne.id, edition.id, versPayloadFiche(edition.fiche)));
      toast.success('Fiche passager enregistrée');
      setEdition(null);
      setLectureEdition(undefined);
    } catch (err) {
      toast.error(messageErreurApi(err, 'La fiche n’a pas été enregistrée'), 'Passeports');
    } finally {
      setAction(null);
    }
  };

  const retirer = async (p: PiecePasseport) => {
    if (action) return;
    setAction(p.id);
    try {
      majExistants(await retirerPasseport(ligne.id, p.id));
      toast.success(`Passeport ${p.nomOriginal} retiré`);
      if (edition?.id === p.id) setEdition(null);
    } catch (err) {
      toast.error(messageErreurApi(err, 'Le passeport n’a pas pu être retiré'));
    } finally {
      setAction(null);
    }
  };

  const renseignes = existants.filter(pieceAFiche).length;
  const nombre = Number(ligne.nombre) || 0;

  return (
    <ModalAdmin ouvert onFermer={onFermer} onSubmit={valider} enCours={enCours} largeur="max-w-3xl"
      libelleValider={lectureEnCours ? 'Lecture en cours…' : fichiers.length ? `Envoyer ${fichiers.length} document${fichiers.length > 1 ? 's' : ''}` : 'Envoyer les fichiers'}
      titre={`Passagers de ${ligne.numeroDosRef}`}
      sousTitre="Document d'identité (passeport, CIN ou laissez-passer) et fiche de chaque passager, repris à la confirmation"
      icone={<IdCard size={16} aria-hidden="true" />}>
      <div className="flex items-center justify-between gap-2">
        <p className="text-2xs font-medium uppercase tracking-wide text-slate-500">Pièces jointes ({existants.length})</p>
        {nombre > 0 && (
          <span className={`rounded-full px-2 py-0.5 text-2xs font-semibold tabular-nums ${
            renseignes >= nombre ? 'bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-200' : 'bg-slate-100 text-slate-600'}`}>
            {renseignes} / {nombre} passager{nombre > 1 ? 's' : ''} renseigné{renseignes > 1 ? 's' : ''}
          </span>
        )}
      </div>

      {chargement ? <p className="text-xs text-slate-400">Chargement…</p> : existants.length === 0 ? (
        <p className="text-xs text-slate-400">Aucun document joint pour l’instant.</p>
      ) : (
        <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200">
          {existants.map((p) => {
            const enEdition = edition?.id === p.id;
            const details = [
              libelleTypeDocument(p.typeDocument), p.numeroPasseport && `N° ${p.numeroPasseport}`, p.typePassager, p.sexe, p.nationalite,
              fmtJour(p.dateNaissance) && `né(e) le ${fmtJour(p.dateNaissance)}`,
              fmtJour(p.dateDelivrance) && `délivré le ${fmtJour(p.dateDelivrance)}`,
              fmtJour(p.dateExpiration) && `exp. ${fmtJour(p.dateExpiration)}`,
            ].filter(Boolean);
            return (
              <li key={p.id} className="px-3 py-2">
                <div className="flex items-center gap-2 text-xs">
                  <FileText size={13} className="shrink-0 text-slate-400" aria-hidden="true" />
                  <div className="min-w-0 flex-1">
                    {pieceAFiche(p) ? (
                      <p className="truncate text-sm font-medium text-slate-900">{nomFiche(p)}</p>
                    ) : (
                      <p className="text-xs font-medium text-amber-700">Fiche passager à remplir</p>
                    )}
                    <p className="truncate text-2xs text-slate-500">
                      <a href={urlFichier(p.chemin)} target="_blank" rel="noopener noreferrer" className="text-indigo-700 hover:underline">{p.nomOriginal}</a>
                      {details.length > 0 && <> · {details.join(' · ')}</>}
                    </p>
                  </div>
                  {p.utilisee && (
                    <span className="shrink-0 rounded bg-emerald-50 px-1.5 py-0.5 text-2xs font-medium text-emerald-700" title="Lié à un passager confirmé">
                      Passager lié
                    </span>
                  )}
                  <button type="button" onClick={() => ouvrirEdition(p)}
                    disabled={enCours || !!action} aria-label={`Fiche de ${p.nomOriginal}`} title="Fiche passager"
                    className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 disabled:opacity-40">
                    <Pencil size={13} aria-hidden="true" />
                  </button>
                  <button type="button" onClick={() => void retirer(p)} disabled={enCours || !!action}
                    aria-label={`Retirer ${p.nomOriginal}`} title="Retirer (gardé en historique)"
                    className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600 disabled:opacity-40">
                    <Trash2 size={13} aria-hidden="true" />
                  </button>
                </div>
                {enEdition && (
                  <div className="mt-2 space-y-2 rounded-lg bg-slate-50 p-2.5">
                    {edition.fiche.typeDocument === 'PASSEPORT'
                      ? <BandeauLecture lecture={lectureEdition} onRelire={() => void lirePiece(p)} />
                      : <p className="text-2xs text-slate-500">{NON_LISIBLE}</p>}
                    <ChampsFichePasseport fiche={edition.fiche} disabled={!!action || lectureEdition?.etat === 'lecture'}
                      aVerifier={lectureEdition?.etat === 'lu' ? lectureEdition.aVerifier : []}
                      onChange={(f) => {
                        if (lectureEdition?.etat === 'lu') setLectureEdition({ ...lectureEdition, aVerifier: sansChampsTouches(edition.fiche, f, lectureEdition.aVerifier) });
                        setEdition({ id: p.id, fiche: f });
                      }} />
                    <div className="flex justify-end gap-2">
                      {lectureEdition?.etat !== 'lecture' && edition.fiche.typeDocument === 'PASSEPORT' && (
                        <button type="button" onClick={() => void lirePiece(p)} disabled={!!action}
                          className="mr-auto inline-flex h-8 items-center gap-1 rounded-lg px-2 text-xs font-medium text-indigo-700 hover:bg-indigo-50">
                          <ScanText size={13} aria-hidden="true" /> Lire le passeport
                        </button>
                      )}
                      <button type="button" onClick={() => setEdition(null)} className="h-8 rounded-lg px-3 text-xs font-medium text-slate-600 hover:bg-slate-100">Annuler</button>
                      <button type="button" onClick={() => void enregistrerFiche()} disabled={!!action}
                        className="h-8 rounded-lg bg-slate-900 px-3 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-50">
                        {action === p.id ? 'Enregistrement…' : 'Enregistrer la fiche'}
                      </button>
                    </div>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {fichiers.length > 0 && (
        <div className="space-y-2">
          <p className="text-2xs font-medium uppercase tracking-wide text-slate-500">À envoyer ({fichiers.length})</p>
          {fichiers.map((f, i) => (
            <div key={`${f.name}-${i}`} className="space-y-2 rounded-lg border border-indigo-100 bg-indigo-50/40 p-2.5">
              <div className="flex items-center gap-2">
                <FileText size={13} className="shrink-0 text-indigo-500" aria-hidden="true" />
                <span className="min-w-0 flex-1 truncate text-xs font-medium text-indigo-900">{f.name}</span>
                <button type="button" onClick={() => enleverFichier(i)} disabled={enCours} aria-label={`Enlever ${f.name}`}
                  className="rounded p-0.5 text-indigo-700 hover:bg-indigo-100"><X size={12} aria-hidden="true" /></button>
              </div>
              {(fiches[i]?.typeDocument ?? 'PASSEPORT') === 'PASSEPORT'
                ? <BandeauLecture lecture={lectures.get(f)} onRelire={() => void lireFichier(f)} />
                : <p className="text-2xs text-slate-500">{NON_LISIBLE}</p>}
              {(() => {
                const lecture = lectures.get(f);
                return (
                  <ChampsFichePasseport fiche={fiches[i] ?? ficheVide()} disabled={enCours}
                    aVerifier={lecture?.etat === 'lu' ? lecture.aVerifier : []}
                    onChange={(fi) => {
                      if (lecture?.etat === 'lu') majLecture(f, { ...lecture, aVerifier: sansChampsTouches(fiches[i] ?? ficheVide(), fi, lecture.aVerifier) });
                      setFiches((prev) => { const n = [...prev]; n[i] = fi; return n; });
                    }} />
                );
              })()}
            </div>
          ))}
        </div>
      )}

      <ChampPasseports fichiers={fichiers} onChange={changerFichiers} disabled={enCours} sansListe />
    </ModalAdmin>
  );
}
