import { useState } from 'react'
import { supabase } from '../lib/supabase'
import { useToast } from '../lib/toast'
import { useTables, nettoyer } from '../lib/donnees'
import { formatArgent, formatPct } from '../lib/format'
import FicheModal from '../components/FicheModal'

const DIVISIONS = [
  { champ: 'valeur_peinture', libelle: 'Peinture' },
  { champ: 'valeur_soudure', libelle: 'Soudure' },
  { champ: 'valeur_limon', libelle: 'Limon' },
]

export default function EtatResultats() {
  const toast = useToast()
  const { lignes, recharger, setDonnees, chargement } = useTables({ lignes: ['etat_resultats_lignes', { order: 'ordre' }] })
  const [fiche, setFiche] = useState(null)

  const produits = lignes.filter((l) => l.type_ligne === 'PRODUIT')
  const depenses = lignes.filter((l) => l.type_ligne === 'DEPENSE')
  const somme = (liste, champ) => liste.reduce((s, l) => s + Number(l[champ] || 0), 0)
  const ventes = Object.fromEntries(DIVISIONS.map((d) => [d.champ, somme(produits, d.champ)]))
  const totalDep = Object.fromEntries(DIVISIONS.map((d) => [d.champ, somme(depenses, d.champ)]))
  const pct = (n, champ) => (ventes[champ] ? (n / ventes[champ]) * 100 : NaN)

  async function majValeur(ligne, champ, brut) {
    const valeur = Number(brut) || 0
    if (valeur === Number(ligne[champ])) return
    setDonnees((d) => ({ ...d, lignes: d.lignes.map((x) => (x.id === ligne.id ? { ...x, [champ]: valeur } : x)) }))
    const { error } = await supabase.from('etat_resultats_lignes').update({ [champ]: valeur }).eq('id', ligne.id)
    if (error) { toast(error.message, 'erreur'); recharger() }
  }

  async function enregistrer(valeurs) {
    const donnees = nettoyer(valeurs, ['ordre', 'valeur_peinture', 'valeur_soudure', 'valeur_limon'])
    if (donnees.ordre == null) donnees.ordre = (Math.max(0, ...lignes.map((l) => Number(l.ordre) || 0)) + 10)
    for (const d of DIVISIONS) if (donnees[d.champ] == null) donnees[d.champ] = 0
    const { error } = fiche.item
      ? await supabase.from('etat_resultats_lignes').update(donnees).eq('id', fiche.item.id)
      : await supabase.from('etat_resultats_lignes').insert(donnees)
    if (error) throw error
    setFiche(null)
    recharger()
  }

  async function supprimer() {
    if (!window.confirm(`Supprimer la ligne « ${fiche.item.nom_ligne} » ?`)) return
    const { error } = await supabase.from('etat_resultats_lignes').delete().eq('id', fiche.item.id)
    if (error) return toast(error.message, 'erreur')
    setFiche(null)
    recharger()
  }

  const rangee = (l) => (
    <tr key={l.id}>
      <td><button type="button" className="lien-ligne" onClick={() => setFiche({ item: l })}>{l.nom_ligne}</button>{l.categorie && <><br /><small>{l.categorie}</small></>}</td>
      {DIVISIONS.map((d) => (
        <td key={d.champ} className="num">
          <input className="entree-montant" type="number" step="0.01" defaultValue={l[d.champ]} key={`${l.id}-${l[d.champ]}`}
            onBlur={(e) => majValeur(l, d.champ, e.target.value)} aria-label={`${l.nom_ligne}, ${d.libelle}`} />
          {l.type_ligne === 'DEPENSE' && <small className="pct">{formatPct(pct(Number(l[d.champ]), d.champ))}</small>}
        </td>
      ))}
    </tr>
  )

  return (
    <>
      <div className="barre-outils">
        <p className="sous-titre">Prévisionnel par division. Modifie un montant directement dans le tableau, il s'enregistre en quittant la case.</p>
        <button className="btn btn-primaire" onClick={() => setFiche({})}>Ajouter une ligne</button>
      </div>

      {!chargement && lignes.length === 0 ? (
        <div className="vide">
          <h2>État des résultats vide</h2>
          <p>Commence par une ligne de revenus (type Produit, ex. « Ventes brutes »), puis ajoute tes dépenses.</p>
          <button className="btn btn-primaire" onClick={() => setFiche({})}>Ajouter une ligne</button>
        </div>
      ) : (
        <div className="defilement">
          <table className="liste table-er">
            <thead><tr><th></th>{DIVISIONS.map((d) => <th key={d.champ} className="num">{d.libelle}</th>)}</tr></thead>
            <tbody>
              <tr className="ligne-section"><td colSpan={4}>Produits d'exploitation</td></tr>
              {produits.map(rangee)}
              <tr className="ligne-section"><td colSpan={4}>Dépenses</td></tr>
              {depenses.map(rangee)}
              <tr className="ligne-total">
                <td>Total des dépenses</td>
                {DIVISIONS.map((d) => <td key={d.champ} className="num">{formatArgent(totalDep[d.champ])}<small className="pct">{formatPct(pct(totalDep[d.champ], d.champ))}</small></td>)}
              </tr>
              <tr className="ligne-total ligne-benefice">
                <td>Bénéfice net</td>
                {DIVISIONS.map((d) => {
                  const b = ventes[d.champ] - totalDep[d.champ]
                  return <td key={d.champ} className={`num ${b < 0 ? 'texte-alerte' : ''}`}>{formatArgent(b)}<small className="pct">{formatPct(pct(b, d.champ))}</small></td>
                })}
              </tr>
            </tbody>
          </table>
        </div>
      )}

      {fiche && (
        <FicheModal
          titre={fiche.item ? 'Modifier la ligne' : 'Ajouter une ligne'}
          initial={fiche.item || {}}
          champs={[
            { nom: 'nom_ligne', libelle: 'Nom de la ligne', requis: true },
            { rangee: [
              { nom: 'type_ligne', libelle: 'Type', type: 'select', requis: true, defaut: 'DEPENSE', options: [{ v: 'DEPENSE', l: 'Dépense' }, { v: 'PRODUIT', l: 'Produit (revenu)' }] },
              { nom: 'categorie', libelle: 'Catégorie', placeholder: "Dépenses d'entreprise" },
            ] },
            { rangee: [
              { nom: 'valeur_peinture', libelle: 'Peinture ($)', type: 'number', defaut: 0 },
              { nom: 'valeur_soudure', libelle: 'Soudure ($)', type: 'number', defaut: 0 },
            ] },
            { rangee: [
              { nom: 'valeur_limon', libelle: 'Limon ($)', type: 'number', defaut: 0 },
              { nom: 'ordre', libelle: "Ordre d'affichage", type: 'number', aide: 'Plus petit = plus haut' },
            ] },
          ]}
          onFermer={() => setFiche(null)}
          onEnregistrer={enregistrer}
          onSupprimer={fiche.item ? supprimer : undefined}
        />
      )}
    </>
  )
}
