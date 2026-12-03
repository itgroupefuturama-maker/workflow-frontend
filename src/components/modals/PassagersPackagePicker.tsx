// Choix des passagers d'une ligne de package (FRONTEND_PROMPT_PACKAGE_BILLET_LOT2.md §2, LOT4 §1) :
// d'abord les personnes du client facturé ayant la qualité attendue du rôle, puis les autres personnes du client.
import { useEffect, useState } from 'react';
import { FiExternalLink, FiSearch, FiUserPlus } from 'react-icons/fi';
import {
  fetchBeneficiairesParClientFacture,
  type BeneficiaireClientFacture,
} from '../../app/front_office/parametre_ticketing/beneficiairesPackageApi';
import type { QualiteResume } from '../../app/front_office/packageTypes';
import { useDebouncedValue } from '../../hooks/useDebouncedValue';
import { API_URL } from '../../service/env';
import PersonneExterneModal, { type PassagerChoisi } from './PersonneExterneModal';

interface Props {
  clientFactureId: string | null | undefined;
  role?: string | null;
  qualiteAttendue?: QualiteResume | null;
  /** clientbeneficiaireInfoId déjà ajoutés */
  dejaChoisis: string[];
  complet: boolean;
  onAjouter: (p: PassagerChoisi) => void;
  /** Ouverture / fermeture du formulaire « Nouvelle personne » (pour la touche Échap du parent) */
  onFormulaireOuvert?: (ouvert: boolean) => void;
}

const fichierUrl = (chemin: string) =>
  /^https?:\/\//i.test(chemin) ? chemin : `${String(API_URL ?? '').replace(/\/+$/, '')}/${chemin.replace(/^\/+/, '')}`;
const formatDate = (d?: string | null) => (d ? new Date(d).toLocaleDateString('fr-FR') : '—');

export default function PassagersPackagePicker({
  clientFactureId, role, qualiteAttendue, dejaChoisis, complet, onAjouter, onFormulaireOuvert,
}: Props) {
  const [search, setSearch] = useState('');
  const recherche = useDebouncedValue(search, 350);
  const [formulaire, setFormulaire] = useState(false);
  const [rechargement, setRechargement] = useState(0);
  // Résultat de la dernière recherche, avec la clé qui l'a produit : « chargement » = clé différente
  const [resultat, setResultat] = useState<{
    cle: string; attendus: BeneficiaireClientFacture[]; autres: BeneficiaireClientFacture[]; erreur: string | null;
  }>({ cle: '', attendus: [], autres: [], erreur: null });

  const qualiteId = qualiteAttendue?.id;
  const cle = `${clientFactureId}|${qualiteId ?? ''}|${recherche}|${rechargement}`;
  const chargement = !!clientFactureId && resultat.cle !== cle;
  const { attendus, autres, erreur } = resultat;

  useEffect(() => {
    if (!clientFactureId) return;
    let actif = true;
    Promise.all([
      qualiteId ? fetchBeneficiairesParClientFacture(clientFactureId, { qualiteId, search: recherche }) : Promise.resolve([]),
      fetchBeneficiairesParClientFacture(clientFactureId, { search: recherche }),
    ])
      .then(([avecQualite, tous]) => {
        if (!actif) return;
        const ids = new Set(avecQualite.map((b) => b.id));
        setResultat({ cle, attendus: avecQualite, autres: tous.filter((b) => !ids.has(b.id)), erreur: null });
      })
      .catch((e: Error) => {
        if (actif) setResultat((r) => ({ ...r, cle, erreur: e.message }));
      });
    return () => { actif = false; };
  }, [clientFactureId, qualiteId, recherche, cle]);

  const ouvrirFormulaire = (ouvert: boolean) => {
    setFormulaire(ouvert);
    onFormulaireOuvert?.(ouvert);
  };

  const ajouter = (b: BeneficiaireClientFacture, infoId: string) => {
    const info = b.clientbeneficiaireInfo.find((i) => i.id === infoId);
    onAjouter({
      beneficiaireId: b.id,
      infoId,
      nomComplet: (info ? `${info.prenom || ''} ${info.nom || ''}`.trim() : '') || b.libelle,
    });
  };

  if (!clientFactureId) {
    return (
      <p className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800">
        Client facturé du dossier introuvable : impossible de proposer les personnes du client.
      </p>
    );
  }

  const liste = (titre: string, items: BeneficiaireClientFacture[], vide: string) => (
    <div>
      <p className="mb-1.5 text-2xs font-semibold uppercase tracking-wide text-slate-500">{titre}</p>
      {items.length === 0 ? (
        <p className="rounded-md border border-dashed border-slate-200 px-3 py-2 text-xs text-slate-400">{vide}</p>
      ) : (
        <ul className="divide-y divide-slate-100 rounded-md border border-slate-200 bg-white">
          {items.map((b) => (
            <li key={b.id} className="px-3 py-2">
              <div className="flex items-center gap-2">
                <span className="truncate text-tableau font-medium text-slate-900">{b.libelle}</span>
                <span className="shrink-0 text-2xs text-slate-400">{b.code}</span>
                {b.qualite && (
                  <span className="shrink-0 rounded-full bg-violet-50 px-2 py-0.5 text-2xs font-semibold text-violet-700 ring-1 ring-inset ring-violet-200">
                    {b.qualite.libelle}
                  </span>
                )}
              </div>
              {b.clientbeneficiaireInfo.length === 0 ? (
                <p className="mt-1 text-xs text-amber-700">Aucune identité / aucun document enregistré.</p>
              ) : (
                <ul className="mt-1.5 space-y-1">
                  {b.clientbeneficiaireInfo.map((info) => {
                    const choisi = dejaChoisis.includes(info.id);
                    const expire = !!info.dateValiditeDoc && new Date(info.dateValiditeDoc) < new Date();
                    return (
                      <li key={info.id} className="flex flex-wrap items-center gap-2 rounded bg-slate-50 px-2 py-1.5 text-xs text-slate-600">
                        <span className="font-medium text-slate-800">{info.prenom} {info.nom}</span>
                        <span>{info.typeDoc} {info.referenceDoc}</span>
                        <span className={expire ? 'font-medium text-red-600' : 'text-slate-400'}>
                          {expire ? 'Expiré le ' : 'Valide jusqu’au '}{formatDate(info.dateValiditeDoc)}
                        </span>
                        {info.clientType && <span className="text-slate-400">({info.clientType})</span>}
                        {info.document && (
                          <a href={fichierUrl(info.document)} target="_blank" rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-slate-500 hover:text-slate-900 hover:underline">
                            <FiExternalLink size={11} /> Scan
                          </a>
                        )}
                        <button type="button" onClick={() => ajouter(b, info.id)} disabled={choisi || complet}
                          className="ml-auto h-7 rounded-md bg-slate-900 px-2.5 text-2xs font-medium text-white hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-30">
                          {choisi ? 'Ajouté' : 'Ajouter'}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2">
        <div className="relative flex-1">
          <FiSearch size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input type="text" value={search} onChange={(e) => setSearch(e.target.value)}
            placeholder="Rechercher (nom, code, n° de document)…"
            className="h-10 w-full rounded-lg border border-slate-200 bg-white pl-8 pr-3 text-sm outline-none focus:ring-2 focus:ring-slate-200" />
        </div>
        <button type="button" onClick={() => ouvrirFormulaire(true)} disabled={complet}
          className="flex h-10 shrink-0 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40">
          <FiUserPlus size={14} /> Nouvelle personne
        </button>
      </div>

      {erreur && <p className="rounded-md border border-red-100 bg-red-50 px-3 py-2 text-xs text-red-700">{erreur}</p>}
      {chargement && attendus.length === 0 && autres.length === 0 ? (
        <p className="py-4 text-center text-xs text-slate-400">Chargement des personnes du client…</p>
      ) : (
        <div className="max-h-[360px] space-y-3 overflow-y-auto pr-1">
          {qualiteAttendue && (
            liste(`Qualité ${qualiteAttendue.libelle}${role ? ` · rôle ${role}` : ''}`, attendus,
              `Aucune personne de qualité « ${qualiteAttendue.libelle} » liée à ce client.`)
          )}
          {liste(qualiteAttendue ? 'Autres personnes du client' : 'Personnes du client', autres,
            'Aucune autre personne liée à ce client.')}
        </div>
      )}

      {formulaire && (
        <PersonneExterneModal
          isOpen={formulaire}
          onClose={() => ouvrirFormulaire(false)}
          clientFactureId={clientFactureId}
          qualiteAttendueId={qualiteId}
          onAjouter={(p) => {
            onAjouter(p);
            setRechargement((n) => n + 1); // la personne apparaît désormais dans les listes
          }}
        />
      )}
    </div>
  );
}
