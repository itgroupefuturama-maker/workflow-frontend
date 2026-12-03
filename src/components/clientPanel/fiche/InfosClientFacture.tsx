// Sous-onglet « Infos & conditions » de la fiche client complète (PLAN_FICHE_CLIENT.md étape 10) :
// identité, type, coordonnées Odoo (lecture seule), dernier contact, responsable, grille de commission.
import type { ReactNode } from 'react';
import type { ClientFactureDetail } from '../../../app/back_office/clientFacturesSlice';
import TypeClientBadge from '../../ui/TypeClientBadge';
import { formatStatut } from '../../../utils/statut';
import { fmtCredit, fmtNombre } from '../../../utils/format';

const carte = 'rounded-xl border border-slate-200 bg-white shadow-sm';

function Carte({ titre, children }: { titre: string; children: ReactNode }) {
  return (
    <section className={carte}>
      <h3 className="border-b border-slate-100 px-4 py-2.5 text-sm font-semibold text-slate-800">{titre}</h3>
      <div className="px-4 py-3">{children}</div>
    </section>
  );
}

function Champ({ label, valeur, vide = 'Non renseigné' }: { label: string; valeur?: ReactNode; vide?: string }) {
  return (
    <div>
      <dt className="text-2xs text-slate-500">{label}</dt>
      <dd className={`mt-0.5 break-all text-sm ${valeur ? 'font-medium text-slate-900' : 'text-xs italic text-slate-400'}`}>
        {valeur || vide}
      </dd>
    </div>
  );
}

export default function InfosClientFacture({ client }: { client: ClientFactureDetail }) {
  const agent = client.user
    ? [client.user.prenom, client.user.nom].filter(Boolean).join(' ') || client.user.pseudo || client.user.email
    : null;
  const c = client.dernierContact;

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
      <Carte titre="Identité">
        <dl className="grid grid-cols-2 gap-3">
          <Champ label="Nom" valeur={client.libelle} />
          <Champ label="Code" valeur={<span className="font-mono">{client.code}</span>} />
          <Champ label="Type de client" valeur={<TypeClientBadge type={client.typeClient} />} />
          <Champ label="Statut" valeur={formatStatut(client.statut)} />
          <Champ label="Profil de risque" valeur={client.profilRisque ? formatStatut(client.profilRisque) : null} />
          <Champ label="Responsable" valeur={agent} vide="Aucun agent assigné" />
        </dl>
      </Carte>

      <Carte titre="Coordonnées (Odoo)">
        <dl className="grid grid-cols-2 gap-3">
          <Champ label="Téléphone" valeur={client.telephone} />
          <Champ label="WhatsApp" valeur={client.whatsapp} />
          <Champ label="Email" valeur={client.email} />
          <Champ label="Adresse" valeur={client.adresse} vide="Non renseignée" />
        </dl>
        <p className="mt-3 text-2xs text-slate-400">Ces coordonnées viennent d'Odoo et se modifient dans Odoo.</p>
      </Carte>

      <Carte titre="Dernier contact">
        {c ? (
          <dl className="grid grid-cols-2 gap-3">
            <Champ label="Contact principal" valeur={c.contactPrincipal} />
            <Champ label="WhatsApp" valeur={c.whatsapp} />
            <Champ label="Dossier" valeur={`n° ${c.numeroDossier}`} />
            <Champ label="Date" valeur={new Date(c.date).toLocaleDateString('fr-FR')} />
          </dl>
        ) : (
          <p className="text-xs italic text-slate-400">Aucun dossier pour ce client.</p>
        )}
      </Carte>

      <Carte titre="Conditions commerciales">
        <p className="mb-2 text-2xs text-slate-500">
          Crédit par défaut : <span className="font-medium text-slate-800">{fmtCredit(client.creditdefault)}</span>
        </p>
        <div className="grid grid-cols-3 gap-px overflow-hidden rounded-lg border border-slate-200 bg-slate-200 sm:grid-cols-5">
          {[
            { label: 'Taux de base', val: client.tauxBase },
            { label: 'Domestique', val: client.volDomestique },
            { label: 'Régional', val: client.volRegional },
            { label: 'Long courrier', val: client.longCourrier },
            { label: 'Comptant', val: client.auComptant },
            { label: 'Crédit 15 j', val: client.credit15jrs },
            { label: 'Crédit 30 j', val: client.credit30jrs },
            { label: 'Crédit 60 j', val: client.credit60jrs },
            { label: 'Crédit 90 j', val: client.credit90jrs },
          ].map((it) => (
            <div key={it.label} className="flex flex-col items-center bg-white py-2">
              <span className="text-2xs font-semibold uppercase tracking-wide text-slate-400">{it.label}</span>
              <span className="text-sm font-semibold tabular-nums text-slate-800">{fmtNombre(it.val)} %</span>
            </div>
          ))}
        </div>
      </Carte>
    </div>
  );
}
