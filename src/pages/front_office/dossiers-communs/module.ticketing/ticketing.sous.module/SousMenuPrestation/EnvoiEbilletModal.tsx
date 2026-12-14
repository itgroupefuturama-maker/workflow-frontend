// Envoi des e-billets d'une ligne au client par WhatsApp, en PDF (2026-12-12). Deux façons :
//  - « Envoyer le lien » : un lien de téléchargement par passager (servi sans connexion, valable jusqu'au vol),
//    écrit dans le message pré-rempli de la conversation wa.me ;
//  - « Joindre le PDF » : les PDF sont téléchargés sur l'ordinateur, la conversation s'ouvre, l'agent y glisse les
//    fichiers (wa.me ne peut pas joindre de fichier, et un PDF ne se colle pas avec Ctrl+V).
// Un e-billet enregistré en image est converti en PDF.
import { useEffect, useState, type FormEvent } from 'react';
import { useSelector } from 'react-redux';
import { Download, Link2, Paperclip, Send } from 'lucide-react';
import { ModalAdmin } from '../../../../../../components/admin';
import { toast } from '../../../../../../components/Toast/toast';
import type { RootState } from '../../../../../../app/store';
import { creerLiensEbillet, type BilletLigne, type LienEbillet } from '../../../../../../app/front_office/billetSlice';
import { urlFichier } from '../../../../../../service/env';
import { lienWhatsapp, numeroWhatsapp } from '../../../../../../utils/whatsapp';
import { fichierVersPdf, telechargerBlob } from '../../../module.pdf/pdf.generation/lib/pdf-image';

type Passager = BilletLigne['billet'][number];
type Mode = 'lien' | 'pdf';

const MODES: { id: Mode; libelle: string; aide: string; icone: typeof Link2 }[] = [
  { id: 'lien', libelle: 'Envoyer le lien', aide: 'Le client télécharge son e-billet depuis le lien (valable jusqu’au vol)', icone: Link2 },
  { id: 'pdf', libelle: 'Joindre le PDF', aide: 'PDF téléchargé sur l’ordinateur, à glisser dans la conversation', icone: Paperclip },
];

const choixCls = (actif: boolean) =>
  `flex cursor-pointer items-start gap-2 rounded-lg border px-3 py-2 text-left transition-colors ${
    actif ? 'border-emerald-300 bg-emerald-50 ring-1 ring-emerald-200' : 'border-slate-200 bg-white hover:border-slate-300'
  }`;

const nom = (b: Passager) => `${b.clientbeneficiaireInfo?.prenom ?? ''} ${b.clientbeneficiaireInfo?.nom ?? ''}`.trim() || 'Passager';
const nomPdf = (l: BilletLigne, b: Passager) =>
  `e-billet_${(b.numeroBillet || l.referenceLine || 'billet').replace(/[^\w-]+/g, '_')}_${nom(b).replace(/[^\w-]+/g, '_')}.pdf`;
const dateCourte = (iso?: string | null) => (iso ? new Date(iso).toLocaleDateString('fr-FR', { dateStyle: 'medium' }) : null);

function messageDefaut(l: BilletLigne, passagers: Passager[]) {
  const p = l.prospectionLigne;
  const depart = p?.dateHeureDepart ? new Date(p.dateHeureDepart).toLocaleString('fr-FR', { dateStyle: 'long', timeStyle: 'short' }) : null;
  const vol = [p?.itineraire, p?.numeroVol && `vol ${p.numeroVol}`, depart && `départ le ${depart}`].filter(Boolean).join(', ');
  const numeros = passagers.map((b) => `${nom(b)} : ${b.numeroBillet ?? '—'}`).join(' ; ');
  return `Bonjour, voici ${passagers.length > 1 ? 'vos e-billets' : 'votre e-billet'}${vol ? ` (${vol})` : ''}. N° de billet : ${numeros}. Bon voyage !`;
}

/** Message final du mode lien : le texte de l'agent, puis un lien par passager */
function messageAvecLiens(message: string, passagers: Passager[], liens: LienEbillet[]) {
  const lignes = passagers
    .map((b) => ({ b, url: liens.find((l) => l.billetId === b.id)?.url }))
    .filter((x): x is { b: Passager; url: string } => !!x.url)
    .map(({ b, url }) => (passagers.length > 1 ? `${nom(b)} : ${url}` : url));
  if (!lignes.length) return message.trim();
  return `${message.trim()}\n\n${lignes.length > 1 ? 'Téléchargez vos e-billets :' : 'Téléchargez votre e-billet :'}\n${lignes.join('\n')}`;
}

export default function EnvoiEbilletModal({ ligne, onFermer }: { ligne: BilletLigne; onFermer: () => void }) {
  const whatsappDossier = useSelector((s: RootState) => s.dossierCommun.currentClientFactureId?.whatsapp ?? '');
  const passagers = (ligne.billet ?? []).filter((b) => b.statut !== 'ANNULER');
  const avecEbillet = passagers.filter((b) => b.pjBillet);
  // Numéros proposés : celui du dossier, puis ceux des passagers
  const suggestions = [
    whatsappDossier && { libelle: 'Dossier', numero: whatsappDossier },
    ...passagers.map((b) => b.clientbeneficiaireInfo?.whatsapp && { libelle: nom(b), numero: b.clientbeneficiaireInfo.whatsapp }),
  ].filter((x, i, t): x is { libelle: string; numero: string } =>
    !!x && t.findIndex((y) => y && numeroWhatsapp(y.numero) === numeroWhatsapp(x.numero)) === i);
  const [mode, setMode] = useState<Mode>('lien');
  const [numero, setNumero] = useState(suggestions[0]?.numero ?? '');
  const [message, setMessage] = useState(() => messageDefaut(ligne, passagers));
  const [enCours, setEnCours] = useState<string | null>(null);
  const [telecharges, setTelecharges] = useState<Set<string>>(new Set());
  const [lienBloque, setLienBloque] = useState<string | null>(null);
  // Liens publics : demandés au serveur dès que le mode « lien » est choisi
  const [liens, setLiens] = useState<LienEbillet[] | null>(null);
  const [erreurLiens, setErreurLiens] = useState<string | null>(null);
  const numeroWa = numeroWhatsapp(numero);

  useEffect(() => {
    if (mode !== 'lien' || liens || erreurLiens || avecEbillet.length === 0) return;
    let annule = false;
    creerLiensEbillet(ligne.id)
      .then((l) => { if (!annule) setLiens(l); })
      .catch((err) => {
        if (annule) return;
        // 409 LIGNE_ANNULEE (ligne annulée, reprogrammée, dossier annulé), 404 ligne inconnue : message du serveur
        setErreurLiens(`${err?.response?.data?.message ?? (err instanceof Error ? err.message : 'Les liens n’ont pas pu être créés')} Vous pouvez utiliser « Joindre le PDF ».`);
      });
    return () => { annule = true; };
  }, [mode, liens, erreurLiens, avecEbillet.length, ligne.id]);

  const telecharger = async (b: Passager, silencieux = false): Promise<boolean> => {
    if (!b.pjBillet) return false;
    try {
      telechargerBlob(await fichierVersPdf(urlFichier(b.pjBillet)), nomPdf(ligne, b));
      setTelecharges((s) => new Set(s).add(b.id));
      return true;
    } catch (err) {
      if (!silencieux) toast.error(err instanceof Error ? err.message : 'L’e-billet n’a pas pu être téléchargé', nom(b));
      return false;
    }
  };

  /** Ouvre la conversation pendant le clic (sinon le navigateur bloque la fenêtre) */
  const ouvrirConversation = (texte: string) => {
    const lien = lienWhatsapp(numeroWa!, texte || undefined);
    const fenetre = window.open(lien, '_blank');
    if (fenetre) fenetre.opener = null;
    else setLienBloque(lien);
    return !!fenetre;
  };

  const valider = async (e: FormEvent) => {
    e.preventDefault();
    if (enCours) return;
    if (!numeroWa) { toast.warning('Saisissez le numéro WhatsApp du client (ex. 034 12 345 67 ou +261 34 12 345 67).'); return; }
    if (avecEbillet.length === 0) { toast.warning('Aucun e-billet joint sur cette ligne.'); return; }

    if (mode === 'lien') {
      if (!liens) { toast.warning(erreurLiens ?? 'Les liens sont en cours de création, réessayez dans un instant.'); return; }
      const manquants = avecEbillet.filter((b) => !liens.some((l) => l.billetId === b.id && l.url));
      if (manquants.length === avecEbillet.length) { toast.error('Le serveur n’a renvoyé aucun lien.'); return; }
      const ouverte = ouvrirConversation(messageAvecLiens(message, passagers, liens));
      if (manquants.length) toast.warning(`Pas de lien pour ${manquants.map(nom).join(', ')} : joignez son PDF.`);
      else toast.success('Conversation ouverte avec les liens : vérifiez puis envoyez.', 'WhatsApp');
      if (ouverte && !manquants.length) onFermer();
      return;
    }

    // Mode PDF : conversation ouverte d'abord (pendant le clic), puis téléchargement des PDF
    const ouverte = ouvrirConversation(message.trim());
    setEnCours('tous');
    try {
      let ok = 0;
      for (const b of avecEbillet) if (await telecharger(b, true)) ok += 1;
      if (ok === avecEbillet.length) {
        toast.success(`${ok > 1 ? `${ok} PDF téléchargés` : 'PDF téléchargé'} : glissez-${ok > 1 ? 'les' : 'le'} dans la conversation WhatsApp, puis envoyez.`, 'WhatsApp');
        if (ouverte) onFermer();
      } else {
        toast.error(`${avecEbillet.length - ok} e-billet(s) n'ont pas pu être téléchargés : réessayez avec le bouton de chaque passager.`);
      }
    } finally {
      setEnCours(null);
    }
  };

  const libelleValider = mode === 'lien' ? 'Ouvrir WhatsApp avec les liens' : 'Télécharger et ouvrir WhatsApp';
  const lienDe = (b: Passager) => liens?.find((l) => l.billetId === b.id);

  return (
    <ModalAdmin ouvert onFermer={onFermer} onSubmit={valider} enCours={enCours === 'tous'} largeur="max-w-xl"
      titre="Envoyer l'e-billet au client" sousTitre={[ligne.referenceLine, ligne.prospectionLigne?.numeroVol && `vol ${ligne.prospectionLigne.numeroVol}`, ligne.prospectionLigne?.itineraire].filter(Boolean).join(' · ')}
      icone={<Send size={16} aria-hidden="true" />} libelleValider={libelleValider}>
      {lienBloque && (
        <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
          Le navigateur a bloqué l'ouverture de WhatsApp :{' '}
          <a href={lienBloque} target="_blank" rel="noopener noreferrer" className="font-semibold underline">ouvrir la conversation</a>.
        </p>
      )}

      <fieldset>
        <legend className="mb-1.5 text-2xs font-medium uppercase tracking-wide text-slate-500">Envoi</legend>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {MODES.map((m) => (
            <label key={m.id} className={choixCls(mode === m.id)}>
              <input type="radio" name="mode-ebillet" className="sr-only" checked={mode === m.id} onChange={() => setMode(m.id)} />
              <m.icone size={14} className="mt-0.5 shrink-0 text-emerald-700" aria-hidden="true" />
              <span className="flex flex-col">
                <span className="text-xs font-semibold text-slate-800">{m.libelle}</span>
                <span className="text-2xs text-slate-500">{m.aide}</span>
              </span>
            </label>
          ))}
        </div>
      </fieldset>

      <div>
        <p className="mb-1.5 text-2xs font-medium uppercase tracking-wide text-slate-500">E-billets ({avecEbillet.length}/{passagers.length})</p>
        <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200">
          {passagers.map((b) => {
            const lien = lienDe(b);
            return (
              <li key={b.id} className="flex items-center gap-2 px-3 py-2 text-sm">
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium text-slate-900">{nom(b)}</p>
                  <p className="font-mono text-2xs text-slate-500">{b.numeroBillet || 'n° non saisi'}</p>
                  {mode === 'lien' && b.pjBillet && (
                    <p className="truncate text-2xs text-slate-500">
                      {lien?.url
                        ? <>Lien prêt{lien.expireLe ? ` · expire le ${dateCourte(lien.expireLe)}` : ''}</>
                        : liens ? <span className="text-amber-700">Pas de lien renvoyé</span>
                        : erreurLiens ? null : 'Création du lien…'}
                    </p>
                  )}
                </div>
                {b.pjBillet ? (
                  <>
                    {telecharges.has(b.id) && <span className="text-2xs font-medium text-emerald-700">Téléchargé</span>}
                    <button type="button" disabled={!!enCours}
                      onClick={async () => { setEnCours(b.id); await telecharger(b); setEnCours(null); }}
                      className="inline-flex h-7 items-center gap-1 rounded-md border border-slate-200 bg-white px-2 text-2xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50">
                      <Download size={12} aria-hidden="true" /> {enCours === b.id ? '…' : 'PDF'}
                    </button>
                  </>
                ) : (
                  <span className="text-2xs font-medium text-amber-700">E-billet non joint</span>
                )}
              </li>
            );
          })}
        </ul>
        {mode === 'lien' && erreurLiens && (
          <p className="mt-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">{erreurLiens}</p>
        )}
      </div>

      <div className="grid grid-cols-1 gap-3 rounded-lg border border-emerald-200 bg-emerald-50/50 p-3">
        <label className="flex flex-col gap-1">
          <span className="text-2xs font-medium uppercase tracking-wide text-slate-500">Numéro WhatsApp du client</span>
          <input type="tel" value={numero} onChange={(e) => setNumero(e.target.value)} placeholder="034 12 345 67"
            className="h-9 rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-800 outline-none focus:ring-2 focus:ring-emerald-200" />
          {suggestions.length > 1 && (
            <span className="flex flex-wrap gap-1">
              {suggestions.map((s) => (
                <button key={s.numero} type="button" onClick={() => setNumero(s.numero)}
                  className={`rounded-full px-2 py-0.5 text-2xs ${numeroWhatsapp(s.numero) === numeroWa ? 'bg-emerald-600 text-white' : 'bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50'}`}>
                  {s.libelle} · {s.numero}
                </button>
              ))}
            </span>
          )}
          <span className={`text-2xs ${numero && !numeroWa ? 'text-red-600' : 'text-slate-500'}`}>
            {!numero ? 'Aucun numéro WhatsApp sur le dossier ni les passagers : saisissez-le.'
              : numeroWa ? `Conversation : +${numeroWa}` : 'Numéro non reconnu'}
          </span>
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-2xs font-medium uppercase tracking-wide text-slate-500">Message</span>
          <textarea value={message} onChange={(e) => setMessage(e.target.value)} rows={3}
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 outline-none focus:ring-2 focus:ring-emerald-200" />
          <span className="text-2xs text-slate-500">
            {mode === 'lien'
              ? 'Écrit d’office dans la conversation ; les liens de téléchargement sont ajoutés à la fin.'
              : 'Écrit d’office dans la conversation ; glissez ensuite les PDF téléchargés dans WhatsApp.'}
          </span>
        </label>
      </div>
    </ModalAdmin>
  );
}
