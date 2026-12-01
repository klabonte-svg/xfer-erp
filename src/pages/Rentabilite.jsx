import { Fragment, useMemo, useState } from 'react'
import { supabase } from '../lib/supabase'
import { useToast } from '../lib/toast'
import { useTables, parId } from '../lib/donnees'
import { CATEGORIES_EPUISABLES, couleur } from '../lib/statuts'
import { formatArgent, formatArgentPrecis, formatNombre, formatPct, nomArticleMetal } from '../lib/format'

const STATUTS_INCLUS = ['Prêt', 'En production', 'Terminé', 'Facturé']

function LigneAjout({ onAjouter, libelle }) {
  const [nom, setNom] = useState('')
  const [montant, setMontant] = useState('')
  return (
    <form className="ajout-ligne" onSubmit={(e) => { e.preventDefault(); if (nom.trim() && Number(montant) > 0) { onAjouter(nom.trim(), Number(montant)); setNom(''); setMontant('') } }}>
      <input placeholder={libelle} value={nom} onChange={(e) => setNom(e.target.value)} aria-label={libelle} />
      <input type="number" step="0.01" min="0" placeholder="Montant $" value={montant} onChange={(e) => setMontant(e.target.value)} aria-label="Montant" />
      <button className="btn btn-petit" disabled={!nom.trim() || !(Number(montant) > 0)}>Ajouter</button>
    </form>
  )
}

export default function Rentabilite() {
  const toast = useToast()
  const { projets, couts, retraits, produits, inventaire, metal, equipes, recharger, chargement } = useTables({
    projets: ['projets', { filtre: (q) => q.in('statut', STATUTS_INCLUS), order: 'numero', asc: false }],
    couts: 'couts_projet',
    retraits: ['retraits', { filtre: (q) => q.not('projet_id', 'is', null) }],
    produits: ['produits_projet', { filtre: (q) => q.in('statut_appro', ['Commandé', 'Prêt']) }],
    inventaire: ['inventaire', { select: 'id,nom_produit,sku,categorie,prix_unitaire_estime' }],
    metal: ['inventaire_metal', { select: 'id,nom_produit,type_metal,dimension,epaisseur,sku,prix_unitaire_estime' }],
    equipes: 'equipes',
  })
  const [filtreStatut, setFiltreStatut] = useState('')
  const [ouvert, setOuvert] = useState(null)

  const invParId = parId(inventaire)
  const metParId = parId(metal)
  const eqParId = parId(equipes)
  const prixPeinture = useMemo(() => {
    const m = {}
    for (const i of inventaire) {
      if (i.prix_unitaire_estime == null) continue
      m[i.nom_produit?.trim().toLowerCase()] = i.prix_unitaire_estime
      if (i.sku) m[i.sku.trim().toLowerCase()] = i.prix_unitaire_estime
    }
    return m
  }, [inventaire])

  const lignes = useMemo(() => projets
    .filter((p) => !filtreStatut || p.statut === filtreStatut)
    .map((p) => {
      const mo = couts.filter((c) => c.projet_id === p.id && c.type_cout === 'MO')
      const epManuels = couts.filter((c) => c.projet_id === p.id && c.type_cout === 'Épuisable')
      const epRetraits = retraits.filter((r) => r.projet_id === p.id).map((r) => {
        const art = r.inventaire_id ? invParId[r.inventaire_id] : metParId[r.inventaire_metal_id]
        const compte = r.inventaire_metal_id || (art && CATEGORIES_EPUISABLES.includes(art.categorie))
        return compte ? { id: r.id, nom: `Retrait : ${r.inventaire_id ? art?.nom_produit : art ? nomArticleMetal(art) : 'article'} × ${formatNombre(r.quantite)}`, montant: Number(r.quantite) * Number(r.prix_unitaire ?? art?.prix_unitaire_estime ?? 0), auto: true } : null
      }).filter(Boolean)
      const epPeinture = produits.filter((x) => x.projet_id === p.id).map((x) => {
        const prix = prixPeinture[x.produit_nom?.trim().toLowerCase()]
        return { id: x.id, nom: `Peinture : ${x.produit_nom} × ${formatNombre(x.nb_gallons)} gal${prix == null ? ' (prix manquant dans l’inventaire)' : ''}`, montant: Number(x.nb_gallons || 0) * Number(prix || 0), auto: true, manquant: prix == null }
      })
      const totalMO = mo.reduce((s, c) => s + Number(c.montant), 0)
      const epuisables = [...epPeinture, ...epRetraits, ...epManuels]
      const totalEp = epuisables.reduce((s, c) => s + Number(c.montant), 0)
      const valeur = Number(p.valeur_travaux || 0)
      const profit = valeur - totalMO - totalEp
      return { p, mo, epuisables, totalMO, totalEp, valeur, profit, pct: valeur > 0 ? (profit / valeur) * 100 : NaN }
    }), [projets, couts, retraits, produits, inventaire, metal, filtreStatut, prixPeinture])

  const totaux = lignes.reduce((t, l) => ({ valeur: t.valeur + l.valeur, mo: t.mo + l.totalMO, ep: t.ep + l.totalEp, profit: t.profit + l.profit }), { valeur: 0, mo: 0, ep: 0, profit: 0 })
  const pct = (n) => (totaux.valeur > 0 ? (n / totaux.valeur) * 100 : NaN)

  async function ajouterCout(projetId, type, nom, montant) {
    const { error } = await supabase.from('couts_projet').insert({ projet_id: projetId, type_cout: type, nom, montant })
    if (error) return toast(error.message, 'erreur')
    recharger()
  }
  async function supprimerCout(id) {
    const { error } = await supabase.from('couts_projet').delete().eq('id', id)
    if (error) return toast(error.message, 'erreur')
    recharger()
  }

  return (
    <>
      <div className="cartes-chiffres">
        <div className="chiffre"><span>Valeur des contrats</span><strong>{formatArgent(totaux.valeur)}</strong></div>
        <div className="chiffre"><span>Main-d'œuvre</span><strong>{formatArgent(totaux.mo)}</strong><small>{formatPct(pct(totaux.mo))}</small></div>
        <div className="chiffre"><span>Épuisables</span><strong>{formatArgent(totaux.ep)}</strong><small>{formatPct(pct(totaux.ep))}</small></div>
        <div className="chiffre chiffre-fort"><span>Profit brut</span><strong>{formatArgent(totaux.profit)}</strong><small>{formatPct(pct(totaux.profit))}</small></div>
      </div>

      <div className="barre-outils">
        <p className="sous-titre">Jobs prêts, en production, terminés ou facturés. Les retraits et la peinture commandée sont comptés automatiquement.</p>
        <select value={filtreStatut} onChange={(e) => setFiltreStatut(e.target.value)} aria-label="Filtrer par statut">
          <option value="">Tous les statuts</option>
          {STATUTS_INCLUS.map((s) => <option key={s}>{s}</option>)}
        </select>
      </div>

      {!chargement && lignes.length === 0 && <p className="aucun-resultat">Aucun job prêt, en production, terminé ou facturé pour l'instant.</p>}

      {lignes.length > 0 && (
        <div className="defilement">
          <table className="liste liste-cliquable">
            <thead>
              <tr><th>Job</th><th>Équipe</th><th className="num">Valeur</th><th className="num">MO</th><th className="num">% MO</th><th className="num">Épuisables</th><th className="num">% Ép.</th><th className="num">Profit brut</th><th className="num">% Profit</th></tr>
            </thead>
            <tbody>
              {lignes.map((l) => {
                const est = ouvert === l.p.id
                const c = couleur(l.p.statut)
                return (
                  <Fragment key={l.p.id}>
                    <tr onClick={() => setOuvert(est ? null : l.p.id)} aria-expanded={est}>
                      <td style={{ boxShadow: `inset 4px 0 0 ${c.bg}` }}>
                        <span className={`chevron ${est ? '' : 'replie'}`} aria-hidden="true">▾</span> <strong>{l.p.client_nom}</strong><br /><small>{l.p.numero} · {l.p.statut}</small>
                      </td>
                      <td>{eqParId[l.p.equipe_id]?.nom || l.p.chef_equipe || '—'}</td>
                      <td className="num">{formatArgent(l.valeur)}</td>
                      <td className="num">{formatArgent(l.totalMO)}</td>
                      <td className="num">{formatPct(l.valeur ? (l.totalMO / l.valeur) * 100 : NaN)}</td>
                      <td className="num">{formatArgent(l.totalEp)}</td>
                      <td className="num">{formatPct(l.valeur ? (l.totalEp / l.valeur) * 100 : NaN)}</td>
                      <td className={`num ${l.profit < 0 ? 'texte-alerte' : ''}`}><strong>{formatArgent(l.profit)}</strong></td>
                      <td className={`num ${l.pct < 0 ? 'texte-alerte' : ''}`}>{formatPct(l.pct)}</td>
                    </tr>
                    {est && (
                      <tr className="ligne-detail">
                        <td colSpan={9}>
                          <div className="detail-couts">
                            <div>
                              <h4>Main-d'œuvre</h4>
                              {l.mo.length === 0 && <p className="muet">Aucune dépense de main-d'œuvre.</p>}
                              <ul className="liste-couts">
                                {l.mo.map((x) => (
                                  <li key={x.id}><span>{x.nom}</span><span>{formatArgentPrecis(x.montant)}</span><button className="btn-icone" aria-label={`Supprimer ${x.nom}`} onClick={() => supprimerCout(x.id)}>×</button></li>
                                ))}
                              </ul>
                              <LigneAjout libelle="Ex. : Paie équipe A, sous-traitant" onAjouter={(nom, m) => ajouterCout(l.p.id, 'MO', nom, m)} />
                            </div>
                            <div>
                              <h4>Épuisables</h4>
                              {l.epuisables.length === 0 && <p className="muet">Aucune dépense d'épuisables.</p>}
                              <ul className="liste-couts">
                                {l.epuisables.map((x) => (
                                  <li key={x.id} className={x.manquant ? 'texte-alerte' : ''}>
                                    <span>{x.nom}</span><span>{formatArgentPrecis(x.montant)}</span>
                                    {x.auto ? <span className="auto" title="Calculé automatiquement">auto</span> : <button className="btn-icone" aria-label={`Supprimer ${x.nom}`} onClick={() => supprimerCout(x.id)}>×</button>}
                                  </li>
                                ))}
                              </ul>
                              <LigneAjout libelle="Ex. : Location nacelle, facture quincaillerie" onAjouter={(nom, m) => ajouterCout(l.p.id, 'Épuisable', nom, m)} />
                            </div>
                          </div>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
    </>
  )
}
