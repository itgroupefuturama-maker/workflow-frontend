// Champs de la fiche passager d'un document d'identité (saisie au devis) : passeport, CIN ou laissez-passer. Tous facultatifs.
import { ChampAdmin, inputAdmin } from '../admin';
import { SEXES_FICHE, TYPES_DOCUMENT_FICHE, TYPES_PASSAGER_FICHE, type FichePasseportSaisie } from '../../app/front_office/fichePasseport';

export default function ChampsFichePasseport({ fiche, onChange, disabled, aVerifier = [] }: {
  fiche: FichePasseportSaisie;
  onChange: (f: FichePasseportSaisie) => void;
  disabled?: boolean;
  /** Champs lus par l'OCR dont le contrôle a échoué : bordure orange jusqu'à ce que l'agent les touche */
  aVerifier?: (keyof FichePasseportSaisie)[];
}) {
  const set = (k: keyof FichePasseportSaisie) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    onChange({ ...fiche, [k]: e.target.value });
  const cls = (k: keyof FichePasseportSaisie) =>
    aVerifier.includes(k) ? `${inputAdmin} border-amber-400 bg-amber-50 ring-1 ring-amber-300` : inputAdmin;
  return (
    <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
      <ChampAdmin libelle="Document">
        <select className={cls('typeDocument')} value={fiche.typeDocument || 'PASSEPORT'} onChange={set('typeDocument')} disabled={disabled}>
          {TYPES_DOCUMENT_FICHE.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
        </select>
      </ChampAdmin>
      <ChampAdmin libelle="Nom"><input className={cls('nom')} value={fiche.nom} onChange={set('nom')} disabled={disabled} /></ChampAdmin>
      <ChampAdmin libelle="Prénom"><input className={cls('prenom')} value={fiche.prenom} onChange={set('prenom')} disabled={disabled} /></ChampAdmin>
      <ChampAdmin libelle={fiche.typeDocument === 'CIN' ? 'N° CIN' : 'N° document'}><input className={cls('numeroPasseport')} value={fiche.numeroPasseport} onChange={set('numeroPasseport')} disabled={disabled} /></ChampAdmin>
      <ChampAdmin libelle="Type">
        <select className={cls('typePassager')} value={fiche.typePassager} onChange={set('typePassager')} disabled={disabled}>
          <option value="">—</option>
          {TYPES_PASSAGER_FICHE.map((t) => <option key={t} value={t}>{t}</option>)}
        </select>
      </ChampAdmin>
      <ChampAdmin libelle="Sexe">
        <select className={cls('sexe')} value={fiche.sexe} onChange={set('sexe')} disabled={disabled}>
          <option value="">—</option>
          {SEXES_FICHE.map((s) => <option key={s.code} value={s.code}>{s.libelle}</option>)}
        </select>
      </ChampAdmin>
      <ChampAdmin libelle="Naissance"><input type="date" className={cls('dateNaissance')} value={fiche.dateNaissance} onChange={set('dateNaissance')} disabled={disabled} /></ChampAdmin>
      <ChampAdmin libelle="Nationalité"><input className={cls('nationalite')} value={fiche.nationalite} onChange={set('nationalite')} placeholder="Malagasy" disabled={disabled} /></ChampAdmin>
      <ChampAdmin libelle={fiche.typeDocument === 'CIN' ? 'Délivrance (facult.)' : 'Délivrance'}><input type="date" className={cls('dateDelivrance')} value={fiche.dateDelivrance} onChange={set('dateDelivrance')} disabled={disabled} /></ChampAdmin>
      <ChampAdmin libelle={fiche.typeDocument === 'CIN' ? 'Expiration (facult.)' : 'Expiration'}><input type="date" className={cls('dateExpiration')} value={fiche.dateExpiration} onChange={set('dateExpiration')} disabled={disabled} /></ChampAdmin>
    </div>
  );
}
