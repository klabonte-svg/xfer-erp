import { useState } from 'react'
import { supabase } from '../lib/supabase'
import { useAuth } from '../lib/auth'
import { useToast } from '../lib/toast'
import { useTables, nettoyer, parId } from '../lib/donnees'
import { LUSTRES, STATUTS_APPRO, STATUTS_OUTIL, TYPES_OUTIL, TYPES_PRODUIT, couleur, peut } from '../lib/statuts'
import { formatArgent, formatDate, formatNombre } from '../lib/format'
import FicheModal from './FicheModal'

function Pastille({ valeur }) {
  const c = couleur(valeur)
  return <span className="pastille-statut" style={{ background: c.bg, color: c.fg }}>{valeur}</span>
}

// Peinture et outils spéciaux d'un job (affichés dans la fiche du job)
export default function ProductionJob({ projetId }) {
  const { role } = useAuth()
  const toast = useToast()
  const gerer = peut.gererProduction(role)
  const { produits, outils, fournisseurs, inventaire, recharger } = useTables(
    {
      produits: ['produits_projet', { filtre: (q) => q.eq('projet_id', projetId) }],
      outils: ['outils_speciaux', { filtre: (q) => q.eq('projet_id', projetId) }],
      fournisseurs: ['fournisseurs', { order: 'nom' }],
      inventaire: ['inventaire', { select: 'id,nom_produit,categorie,fournisseur_id', order: 'nom_produit' }],
    },
    [projetId]
  )
  const [fiche, setFiche] = useState(null) // { type: 'produit'|'outil', item }

  const nomsFournisseurs = parId(fournisseurs)
  const optionsFournisseurs = fournisseurs.map((f) => ({ v: f.id, l: f.nom }))
  const gallons = inventaire.filter((i) => i.categorie === 'Gallon')

  const champsProduit = [
    { rangee: [
      { nom: 'sous_element_nom', libelle: 'Sous-élément', defaut: 'Fer forgé' },
      { nom: 'produit_nom', libelle: 'Produit (nom ou SKU)', requis: true, aide: gallons.length ? `Ex. : ${gallons.slice(0, 3).map((g) => g.nom_produit).join(', ')}` : undefined },
    ] },
    { rangee: [
      { nom: 'type_produit', libelle: 'Type', type: 'select', options: TYPES_PRODUIT },
      { nom: 'nb_gallons', libelle: 'Quantité (gallons)', type: 'number', requis: true, min: 0 },
    ] },
    { rangee: [
      { nom: 'lustre', libelle: 'Lustre', type: 'select', options: LUSTRES },
      { nom: 'code_couleur', libelle: 'Couleur' },
    ] },
    { rangee: [
      { nom: 'fournisseur_id', libelle: 'Fournisseur', type: 'select', options: optionsFournisseurs, vide: 'Aucun' },
      { nom: 'statut_appro', libelle: 'Approvisionnement', type: 'select', options: STATUTS_APPRO, requis: true, defaut: 'À commander' },
    ] },
  ]

  const champsOutil = [
    { rangee: [
      { nom: 'outil_nom', libelle: "Nom de l'outil", requis: true },
      { nom: 'type_outil', libelle: 'Type', type: 'select', options: TYPES_OUTIL },
    ] },
    { rangee: [
      { nom: 'date_besoin', libelle: 'Requis le', type: 'date' },
      { nom: 'responsable', libelle: 'Responsable' },
    ] },
    { rangee: [
      { nom: 'statut_outil', libelle: 'Statut', type: 'select', options: STATUTS_OUTIL, requis: true, defaut: 'À planifier' },
      { nom: 'cout_estime', libelle: 'Coût estimé ($)', type: 'number', min: 0 },
    ] },
    { nom: 'fournisseur_id', libelle: 'Fournisseur', type: 'select', options: optionsFournisseurs, vide: 'Aucun' },
    { nom: 'notes', libelle: 'Notes', type: 'textarea' },
  ]

  async function enregistrer(valeurs) {
    const table = fiche.type === 'produit' ? 'produits_projet' : 'outils_speciaux'
    const donnees = nettoyer(valeurs, ['nb_gallons', 'cout_estime'])
    const { error } = fiche.item
      ? await supabase.from(table).update(donnees).eq('id', fiche.item.id)
      : await supabase.from(table).insert({ ...donnees, projet_id: projetId })
    if (error) throw error
    toast(fiche.item ? 'Article modifié.' : 'Article ajouté.', 'succes')
    setFiche(null)
    recharger()
  }

  async function supprimer() {
    const table = fiche.type === 'produit' ? 'produits_projet' : 'outils_speciaux'
    if (!window.confirm('Supprimer cet article ?')) return
    const { error } = await supabase.from(table).delete().eq('id', fiche.item.id)
    if (error) return toast(error.message, 'erreur')
    setFiche(null)
    recharger()
  }

  return (
    <>
      <section className="sous-section">
        <div className="sous-section-tete">
          <h3>Peinture</h3>
          {gerer && <button type="button" className="btn btn-petit" onClick={() => setFiche({ type: 'produit' })}>Ajouter un produit</button>}
        </div>
        {produits.length === 0 ? (
          <p className="muet">Aucun produit de peinture pour ce job.</p>
        ) : (
          <table className="mini-table">
            <thead><tr><th>Produit</th><th>Qté</th><th>Couleur</th><th>Fournisseur</th><th>Appro</th></tr></thead>
            <tbody>
              {produits.map((p) => (
                <tr key={p.id} className={p.statut_appro === 'Annulé' ? 'annule' : ''} onClick={() => gerer && setFiche({ type: 'produit', item: p })} style={{ cursor: gerer ? 'pointer' : 'default' }}>
                  <td><strong>{p.produit_nom}</strong><br /><small>{[p.sous_element_nom, p.type_produit].filter(Boolean).join(' · ')}</small></td>
                  <td>{formatNombre(p.nb_gallons)} gal</td>
                  <td>{[p.code_couleur, p.lustre].filter(Boolean).join(' · ') || '—'}</td>
                  <td>{nomsFournisseurs[p.fournisseur_id]?.nom || '—'}</td>
                  <td><Pastille valeur={p.statut_appro} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      <section className="sous-section">
        <div className="sous-section-tete">
          <h3>Outils spéciaux</h3>
          {gerer && <button type="button" className="btn btn-petit" onClick={() => setFiche({ type: 'outil' })}>Ajouter un outil</button>}
        </div>
        {outils.length === 0 ? (
          <p className="muet">Aucun outil spécial pour ce job.</p>
        ) : (
          <table className="mini-table">
            <thead><tr><th>Outil</th><th>Requis</th><th>Responsable</th><th>Coût</th><th>Statut</th></tr></thead>
            <tbody>
              {outils.map((o) => (
                <tr key={o.id} onClick={() => gerer && setFiche({ type: 'outil', item: o })} style={{ cursor: gerer ? 'pointer' : 'default' }}>
                  <td><strong>{o.outil_nom}</strong><br /><small>{[o.type_outil, nomsFournisseurs[o.fournisseur_id]?.nom].filter(Boolean).join(' · ')}</small></td>
                  <td>{formatDate(o.date_besoin)}</td>
                  <td>{o.responsable || '—'}</td>
                  <td>{formatArgent(o.cout_estime)}</td>
                  <td><Pastille valeur={o.statut_outil} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      {fiche && (
        <FicheModal
          titre={fiche.type === 'produit' ? (fiche.item ? 'Modifier le produit' : 'Ajouter un produit de peinture') : (fiche.item ? "Modifier l'outil" : 'Ajouter un outil spécial')}
          champs={fiche.type === 'produit' ? champsProduit : champsOutil}
          initial={fiche.item || {}}
          onFermer={() => setFiche(null)}
          onEnregistrer={enregistrer}
          onSupprimer={fiche.item ? supprimer : undefined}
        />
      )}
    </>
  )
}
