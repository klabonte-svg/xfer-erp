import { useMemo, useState } from 'react'
import { supabase } from '../lib/supabase'
import { useToast } from '../lib/toast'
import { useTables, nettoyer, parId } from '../lib/donnees'
import { CATEGORIES_INVENTAIRE, CATEGORIES_SOUDURE, UNITES } from '../lib/statuts'
import { estUnLien, formatArgentPrecis, formatNombre, nomArticleMetal } from '../lib/format'
import Onglets from '../components/Onglets'
import FicheModal from '../components/FicheModal'

const sousStock = (stock, seuil) => Number(stock || 0) < Number(seuil || 0)

function Sku({ valeur }) {
  if (!valeur) return <span className="muet">—</span>
  if (estUnLien(valeur)) {
    let hote = valeur
    try { hote = new URL(valeur).hostname.replace(/^www\./, '') } catch { /* lien invalide */ }
    return <a href={valeur} target="_blank" rel="noreferrer" className="lien-sku">{hote}</a>
  }
  return <code>{valeur}</code>
}

// Ajustement rapide du stock : − / + directement dans le tableau
function StockRapide({ valeur, seuil, onChange }) {
  const bas = sousStock(valeur, seuil)
  return (
    <div className="stock-rapide">
      <button type="button" aria-label="Retirer 1" onClick={(e) => { e.stopPropagation(); onChange(Number(valeur || 0) - 1) }}>−</button>
      <span className={bas ? 'stock-bas' : ''}>{formatNombre(valeur)}</span>
      <button type="button" aria-label="Ajouter 1" onClick={(e) => { e.stopPropagation(); onChange(Number(valeur || 0) + 1) }}>+</button>
    </div>
  )
}

export default function Inventaire() {
  const toast = useToast()
  const [onglet, setOnglet] = useState('peinture')
  const [recherche, setRecherche] = useState('')
  const [seulementBas, setSeulementBas] = useState(false)
  const [fiche, setFiche] = useState(null) // { table, item }
  const { inventaire, metal, fournisseurs, recharger, setDonnees, chargement } = useTables({
    inventaire: ['inventaire', { order: 'nom_produit' }],
    metal: ['inventaire_metal', { order: 'type_metal' }],
    fournisseurs: ['fournisseurs', { order: 'nom' }],
  })

  const fournisseursParId = parId(fournisseurs)
  const optionsFournisseurs = fournisseurs.map((f) => ({ v: f.id, l: f.nom }))
  const q = recherche.trim().toLowerCase()
  const correspond = (...textes) => !q || textes.filter(Boolean).some((t) => String(t).toLowerCase().includes(q))

  const nbBasPeinture = inventaire.filter((i) => sousStock(i.stock_actuel, i.seuil_min)).length
  const nbBasMetal = metal.filter((m) => sousStock(m.stock_unites, m.seuil_min_unites)).length

  const groupesPeinture = useMemo(() => {
    const liste = inventaire.filter((i) =>
      correspond(i.nom_produit, i.sku, i.categorie, fournisseursParId[i.fournisseur_id]?.nom) &&
      (!seulementBas || sousStock(i.stock_actuel, i.seuil_min)))
    const categories = [...new Set([...CATEGORIES_INVENTAIRE, ...liste.map((i) => i.categorie)])]
    return categories.map((c) => ({ categorie: c, liste: liste.filter((i) => i.categorie === c) })).filter((g) => g.liste.length)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [inventaire, q, seulementBas, fournisseurs])

  const groupesMetal = useMemo(() => {
    const liste = metal.filter((m) =>
      correspond(nomArticleMetal(m), m.sku, m.type_metal, m.dimension, m.emplacement) &&
      (!seulementBas || sousStock(m.stock_unites, m.seuil_min_unites)))
    return CATEGORIES_SOUDURE.map((c) => ({ categorie: c, liste: liste.filter((m) => m.categorie_soudure === c) })).filter((g) => g.liste.length)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [metal, q, seulementBas])

  async function majStock(table, item, champ, valeur) {
    const cle = table === 'inventaire' ? 'inventaire' : 'metal'
    setDonnees((d) => ({ ...d, [cle]: d[cle].map((x) => (x.id === item.id ? { ...x, [champ]: valeur } : x)) }))
    const { error } = await supabase.from(table).update({ [champ]: valeur }).eq('id', item.id)
    if (error) {
      toast(`Stock non modifié : ${error.message}`, 'erreur')
      recharger()
    }
  }

  const champs = {
    inventaire: [
      { rangee: [{ nom: 'nom_produit', libelle: 'Nom du produit', requis: true }, { nom: 'sku', libelle: 'SKU ou lien du produit' }] },
      { rangee: [
        { nom: 'categorie', libelle: 'Catégorie', type: 'select', options: CATEGORIES_INVENTAIRE, requis: true, defaut: 'Gallon' },
        { nom: 'unite', libelle: 'Unité', type: 'select', options: UNITES, requis: true, defaut: 'unité' },
      ] },
      { rangee: [
        { nom: 'stock_actuel', libelle: 'Stock actuel', type: 'number', requis: true, defaut: 0 },
        { nom: 'seuil_min', libelle: 'Seuil minimum', type: 'number', requis: true, defaut: 0 },
      ] },
      { rangee: [
        { nom: 'stock_cible', libelle: 'Stock cible', type: 'number', aide: 'Si vide : 2 × le seuil minimum' },
        { nom: 'prix_unitaire_estime', libelle: 'Prix unitaire estimé ($)', type: 'number', min: 0 },
      ] },
      { rangee: [
        { nom: 'conditionnement', libelle: 'Conditionnement', placeholder: '3.78L, caisse-12…' },
        { nom: 'taille_conditionnement', libelle: 'Unités par conditionnement', type: 'number' },
      ] },
      { nom: 'fournisseur_id', libelle: 'Fournisseur', type: 'select', options: optionsFournisseurs, vide: 'Aucun' },
    ],
    inventaire_metal: [
      { rangee: [
        { nom: 'categorie_soudure', libelle: 'Catégorie', type: 'select', options: CATEGORIES_SOUDURE, requis: true, defaut: 'Métal' },
        { nom: 'sku', libelle: 'SKU' },
      ] },
      { nom: 'nom_produit', libelle: 'Nom du produit', aide: 'Pour les épuisables de soudure' },
      { rangee: [{ nom: 'type_metal', libelle: 'Type de métal', placeholder: 'HSS Carré, Plate…' }, { nom: 'dimension', libelle: 'Dimension' }] },
      { rangee: [{ nom: 'epaisseur', libelle: 'Épaisseur' }, { nom: 'longueur_unitaire_pieds', libelle: 'Longueur (pieds)', type: 'number' }] },
      { rangee: [
        { nom: 'stock_unites', libelle: 'Stock (unités)', type: 'number', requis: true, defaut: 0 },
        { nom: 'seuil_min_unites', libelle: 'Seuil minimum', type: 'number', requis: true, defaut: 0 },
      ] },
      { rangee: [{ nom: 'stock_cible', libelle: 'Stock cible', type: 'number' }, { nom: 'prix_unitaire_estime', libelle: 'Prix unitaire ($)', type: 'number', min: 0 }] },
      { rangee: [{ nom: 'emplacement', libelle: 'Emplacement', placeholder: 'Atelier, camion…' }, { nom: 'unite', libelle: 'Unité' }] },
      { nom: 'fournisseur_id', libelle: 'Fournisseur', type: 'select', options: optionsFournisseurs, vide: 'Aucun' },
      { nom: 'notes', libelle: 'Notes', type: 'textarea' },
    ],
    fournisseurs: [
      { nom: 'nom', libelle: 'Nom du fournisseur', requis: true },
      { rangee: [{ nom: 'personne_contact', libelle: 'Personne contact' }, { nom: 'telephone', libelle: 'Téléphone', type: 'tel' }] },
      { rangee: [{ nom: 'email', libelle: 'Courriel', type: 'email' }, { nom: 'email_peinture', libelle: 'Courriel commandes peinture', type: 'email' }] },
      { nom: 'adresse', libelle: 'Adresse' },
      { rangee: [{ nom: 'delai_livraison_jours', libelle: 'Délai de livraison (jours)', type: 'number', min: 0 }, { nom: 'modalites', libelle: 'Modalités' }] },
      { nom: 'notes', libelle: 'Notes', type: 'textarea' },
    ],
  }

  const NUMERIQUES = ['stock_actuel', 'seuil_min', 'stock_cible', 'prix_unitaire_estime', 'taille_conditionnement', 'stock_unites',
    'seuil_min_unites', 'longueur_unitaire_pieds', 'delai_livraison_jours']

  async function enregistrer(valeurs) {
    const donnees = nettoyer(valeurs, NUMERIQUES)
    const { error } = fiche.item
      ? await supabase.from(fiche.table).update(donnees).eq('id', fiche.item.id)
      : await supabase.from(fiche.table).insert(donnees)
    if (error) throw error
    toast(fiche.item ? 'Modifications enregistrées.' : 'Ajouté.', 'succes')
    setFiche(null)
    recharger()
  }

  async function supprimer() {
    if (!window.confirm('Supprimer définitivement cet élément ?')) return
    const { error } = await supabase.from(fiche.table).delete().eq('id', fiche.item.id)
    if (error) {
      return toast(error.code === '23503'
        ? 'Impossible de supprimer : cet élément est utilisé par un retrait ou une commande.'
        : error.message, 'erreur')
    }
    setFiche(null)
    recharger()
  }

  const titres = { inventaire: 'article', inventaire_metal: 'article de soudure', fournisseurs: 'fournisseur' }

  return (
    <section>
      <div className="barre-outils">
        <div>
          <h1>Inventaire</h1>
          <p className="sous-titre">{chargement ? 'Chargement…' : `${inventaire.length + metal.length} articles · ${fournisseurs.length} fournisseurs`}</p>
        </div>
        <div className="filtres">
          <input type="search" placeholder="Chercher un article, un SKU, un fournisseur" value={recherche} onChange={(e) => setRecherche(e.target.value)} aria-label="Chercher" />
          {onglet !== 'fournisseurs' && (
            <label className="case">
              <input type="checkbox" checked={seulementBas} onChange={(e) => setSeulementBas(e.target.checked)} />
              Sous le seuil seulement
            </label>
          )}
          <button className="btn btn-primaire" onClick={() => setFiche({ table: onglet === 'peinture' ? 'inventaire' : onglet === 'soudure' ? 'inventaire_metal' : 'fournisseurs' })}>
            {onglet === 'fournisseurs' ? 'Nouveau fournisseur' : 'Nouvel article'}
          </button>
        </div>
      </div>

      <Onglets
        actif={onglet}
        onChange={setOnglet}
        onglets={[
          { id: 'peinture', libelle: 'Peinture et outils', compte: nbBasPeinture || undefined },
          { id: 'soudure', libelle: 'Soudure', compte: nbBasMetal || undefined },
          { id: 'fournisseurs', libelle: 'Fournisseurs' },
        ]}
      />
      {(onglet === 'peinture' || onglet === 'soudure') && (nbBasPeinture + nbBasMetal > 0) && (
        <p className="sous-titre legende">Le chiffre rouge sur un onglet indique les articles sous leur seuil minimum.</p>
      )}

      {onglet === 'peinture' && groupesPeinture.map((g) => (
        <div key={g.categorie} className="bloc">
          <h2 className="bloc-titre">{g.categorie} <span className="groupe-compte">{g.liste.length}</span></h2>
          <div className="defilement">
            <table className="liste liste-cliquable">
              <thead><tr><th>Produit</th><th>SKU</th><th className="centre">Stock</th><th className="centre">Seuil</th><th className="centre">Cible</th><th className="num">Prix</th><th>Fournisseur</th></tr></thead>
              <tbody>
                {g.liste.map((i) => (
                  <tr key={i.id} onClick={() => setFiche({ table: 'inventaire', item: i })}>
                    <td><strong>{i.nom_produit}</strong>{i.conditionnement && <><br /><small>{i.conditionnement}</small></>}</td>
                    <td onClick={(e) => e.stopPropagation()}><Sku valeur={i.sku} /></td>
                    <td className="centre"><StockRapide valeur={i.stock_actuel} seuil={i.seuil_min} onChange={(v) => majStock('inventaire', i, 'stock_actuel', v)} /></td>
                    <td className="centre">{formatNombre(i.seuil_min)}</td>
                    <td className="centre">{formatNombre(i.stock_cible ?? (i.seuil_min || 0) * 2)}</td>
                    <td className="num">{formatArgentPrecis(i.prix_unitaire_estime)}</td>
                    <td>{fournisseursParId[i.fournisseur_id]?.nom || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ))}

      {onglet === 'soudure' && groupesMetal.map((g) => (
        <div key={g.categorie} className="bloc">
          <h2 className="bloc-titre">{g.categorie} <span className="groupe-compte">{g.liste.length}</span></h2>
          <div className="defilement">
            <table className="liste liste-cliquable">
              <thead><tr><th>Article</th><th>Longueur</th><th className="centre">Stock</th><th className="centre">Seuil</th><th className="centre">Cible</th><th>Emplacement</th><th>Fournisseur</th></tr></thead>
              <tbody>
                {g.liste.map((m) => (
                  <tr key={m.id} onClick={() => setFiche({ table: 'inventaire_metal', item: m })}>
                    <td><strong>{nomArticleMetal(m)}</strong>{m.sku && <><br /><small>SKU {m.sku}</small></>}</td>
                    <td>{m.longueur_unitaire_pieds ? `${formatNombre(m.longueur_unitaire_pieds)} pi` : '—'}</td>
                    <td className="centre"><StockRapide valeur={m.stock_unites} seuil={m.seuil_min_unites} onChange={(v) => majStock('inventaire_metal', m, 'stock_unites', v)} /></td>
                    <td className="centre">{formatNombre(m.seuil_min_unites)}</td>
                    <td className="centre">{formatNombre(m.stock_cible ?? (m.seuil_min_unites || 0) * 2)}</td>
                    <td>{m.emplacement || '—'}</td>
                    <td>{fournisseursParId[m.fournisseur_id]?.nom || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ))}

      {onglet === 'fournisseurs' && (
        <div className="defilement bloc">
          <table className="liste liste-cliquable">
            <thead><tr><th>Fournisseur</th><th>Contact</th><th>Courriel</th><th>Téléphone</th><th className="centre">Délai</th></tr></thead>
            <tbody>
              {fournisseurs.filter((f) => correspond(f.nom, f.personne_contact, f.email)).map((f) => (
                <tr key={f.id} onClick={() => setFiche({ table: 'fournisseurs', item: f })}>
                  <td><strong>{f.nom}</strong>{f.adresse && f.adresse !== 'N/A' && <><br /><small>{f.adresse}</small></>}</td>
                  <td>{f.personne_contact || '—'}</td>
                  <td onClick={(e) => e.stopPropagation()}>{f.email ? <a href={`mailto:${f.email}`}>{f.email}</a> : '—'}</td>
                  <td>{f.telephone || '—'}</td>
                  <td className="centre">{f.delai_livraison_jours ? `${formatNombre(f.delai_livraison_jours)} j` : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {!chargement && onglet !== 'fournisseurs' && (onglet === 'peinture' ? groupesPeinture : groupesMetal).length === 0 && (
        <p className="aucun-resultat">Aucun article ne correspond.</p>
      )}

      {fiche && (
        <FicheModal
          titre={`${fiche.item ? 'Modifier' : 'Ajouter'} un ${titres[fiche.table]}`}
          champs={champs[fiche.table]}
          initial={fiche.item || {}}
          onFermer={() => setFiche(null)}
          onEnregistrer={enregistrer}
          onSupprimer={fiche.item ? supprimer : undefined}
        />
      )}
    </section>
  )
}
