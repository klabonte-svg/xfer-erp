import { useMemo, useState } from 'react'
import { supabase } from '../lib/supabase'
import { useToast } from '../lib/toast'
import { useTables, parId } from '../lib/donnees'
import { STATUTS_COMMANDE, couleur } from '../lib/statuts'
import { aujourdhui, formatArgentPrecis, formatDateLongue, formatNombre, nomArticleMetal } from '../lib/format'
import Onglets from '../components/Onglets'

const prochainLundi = () => {
  const d = new Date()
  d.setDate(d.getDate() + ((8 - d.getDay()) % 7 || 7))
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

const prefixeDuJour = () => {
  const d = new Date()
  return `CMD-${String(d.getDate()).padStart(2, '0')}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getFullYear()).slice(-2)}`
}

function Pastille({ valeur }) {
  const c = couleur(valeur)
  return <span className="pastille-statut" style={{ background: c.bg, color: c.fg }}>{valeur}</span>
}

export default function Commandes() {
  const toast = useToast()
  const d = useTables({
    commandes: ['commandes', { order: 'created_at', asc: false }],
    lignes: 'lignes_commande',
    fournisseurs: ['fournisseurs', { order: 'nom' }],
    inventaire: ['inventaire', { order: 'nom_produit' }],
    metal: ['inventaire_metal', { order: 'type_metal' }],
    produits: ['produits_projet', { filtre: (q) => q.eq('statut_appro', 'À commander') }],
    outils: ['outils_speciaux', { filtre: (q) => q.eq('statut_outil', 'À commander') }],
    projets: ['projets', { select: 'id,numero,client_nom,etp_peinture' }],
  })
  const { commandes, lignes, fournisseurs, inventaire, metal, produits, outils, projets, recharger, chargement } = d
  const [onglet, setOnglet] = useState('peinture')
  const [choisis, setChoisis] = useState({}) // id → true
  const [quantites, setQuantites] = useState({}) // id → quantité modifiée
  const [ouverte, setOuverte] = useState(null)
  const [occupe, setOccupe] = useState(false)

  const fParId = parId(fournisseurs)
  const pParId = parId(projets)

  // Articles déjà présents dans une commande pas encore reçue
  const dejaCommandes = useMemo(() => {
    const actives = new Set(commandes.filter((c) => c.statut !== 'Reçu').map((c) => c.id))
    const enCours = lignes.filter((l) => actives.has(l.commande_id))
    return {
      inventaire: new Set(enCours.map((l) => l.inventaire_id).filter(Boolean)),
      metal: new Set(enCours.map((l) => l.inventaire_metal_id).filter(Boolean)),
      outils: new Set(enCours.map((l) => l.outil_special_id).filter(Boolean)),
    }
  }, [commandes, lignes])

  const qteSuggeree = (stock, seuil, cible) => Math.max(0, Number(cible ?? (Number(seuil || 0) * 2)) - Number(stock || 0))

  const candidats = useMemo(() => ({
    peinture: produits.map((p) => ({
      id: `pp_${p.id}`, source: p, fournisseur_id: p.fournisseur_id,
      libelle: p.produit_nom, detail: [pParId[p.projet_id]?.numero, pParId[p.projet_id]?.client_nom, p.code_couleur, p.lustre].filter(Boolean).join(' · '),
      quantite: p.nb_gallons || 0, unite: 'gal',
    })),
    consommables: [
      ...inventaire.filter((i) => Number(i.stock_actuel || 0) < Number(i.seuil_min || 0) && !dejaCommandes.inventaire.has(i.id)).map((i) => ({
        id: `inv_${i.id}`, source: i, fournisseur_id: i.fournisseur_id, libelle: i.nom_produit,
        detail: `${i.categorie} · stock ${formatNombre(i.stock_actuel)} / seuil ${formatNombre(i.seuil_min)}`,
        quantite: qteSuggeree(i.stock_actuel, i.seuil_min, i.stock_cible), unite: i.unite, prix: i.prix_unitaire_estime,
      })),
      ...metal.filter((m) => m.categorie_soudure === 'Épuisable soudure' && Number(m.stock_unites || 0) < Number(m.seuil_min_unites || 0) && !dejaCommandes.metal.has(m.id)).map((m) => ({
        id: `met_${m.id}`, source: m, fournisseur_id: m.fournisseur_id, libelle: nomArticleMetal(m),
        detail: `Soudure · stock ${formatNombre(m.stock_unites)} / seuil ${formatNombre(m.seuil_min_unites)}`,
        quantite: qteSuggeree(m.stock_unites, m.seuil_min_unites, m.stock_cible), unite: m.unite || 'unité', prix: m.prix_unitaire_estime,
      })),
    ],
    metal: metal.filter((m) => m.categorie_soudure === 'Métal' && Number(m.stock_unites || 0) < Number(m.seuil_min_unites || 0) && !dejaCommandes.metal.has(m.id)).map((m) => ({
      id: `met_${m.id}`, source: m, fournisseur_id: m.fournisseur_id, libelle: nomArticleMetal(m),
      detail: `${m.longueur_unitaire_pieds ? `${formatNombre(m.longueur_unitaire_pieds)} pi · ` : ''}stock ${formatNombre(m.stock_unites)} / seuil ${formatNombre(m.seuil_min_unites)}`,
      quantite: qteSuggeree(m.stock_unites, m.seuil_min_unites, m.stock_cible), unite: 'unité', prix: m.prix_unitaire_estime,
    })),
    outils: outils.filter((o) => !dejaCommandes.outils.has(o.id)).map((o) => ({
      id: `out_${o.id}`, source: o, fournisseur_id: o.fournisseur_id, libelle: o.outil_nom,
      detail: [pParId[o.projet_id]?.numero, pParId[o.projet_id]?.client_nom, o.type_outil].filter(Boolean).join(' · '),
      quantite: 1, unite: 'unité', prix: o.cout_estime,
    })),
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [produits, inventaire, metal, outils, dejaCommandes, projets])

  const liste = candidats[onglet]
  const selection = liste.filter((c) => choisis[c.id] && c.fournisseur_id)
  const typeCommande = { peinture: 'Peinture', consommables: 'Consommables & Fournitures', metal: 'Consommables & Fournitures', outils: 'Outils' }[onglet]

  async function nouveauNumero() {
    const prefixe = prefixeDuJour()
    const { data } = await supabase.from('commandes').select('numero').like('numero', `${prefixe}-%`)
    const max = Math.max(0, ...(data || []).map((c) => Number(c.numero.split('-').pop()) || 0))
    return `${prefixe}-${max + 1}`
  }

  async function creerCommandes() {
    if (selection.length === 0) return
    setOccupe(true)
    try {
      const parFournisseur = new Map()
      for (const c of selection) {
        if (!parFournisseur.has(c.fournisseur_id)) parFournisseur.set(c.fournisseur_id, [])
        parFournisseur.get(c.fournisseur_id).push(c)
      }
      let nbCommandes = 0
      for (const [fournisseurId, items] of parFournisseur) {
        // Ajoute à une commande « À commander » existante du même fournisseur et du même type, sinon en crée une
        let commande = commandes.find((c) => c.fournisseur_id === fournisseurId && c.statut === 'À commander' && c.type_commande === typeCommande)
        if (!commande) {
          const { data, error } = await supabase.from('commandes').insert({
            numero: await nouveauNumero(), fournisseur_id: fournisseurId, type_commande: typeCommande,
            date_commande: aujourdhui(), date_reception_prevue: prochainLundi(), statut: 'À commander',
          }).select().single()
          if (error) throw error
          commande = data
          nbCommandes++
        }
        const nouvellesLignes = items.map((c) => {
          const s = c.source
          const quantite = Number(quantites[c.id] ?? c.quantite) || 0
          const base = { commande_id: commande.id, quantite, unite: c.unite, prix_unitaire_estime: c.prix ?? null }
          if (onglet === 'peinture') return { ...base, produit_projet_id: s.id, produit_ref: s.produit_nom, description: [pParId[s.projet_id]?.numero, pParId[s.projet_id]?.client_nom, s.produit_nom, s.code_couleur, s.lustre].filter(Boolean).join(', ') }
          if (onglet === 'outils') return { ...base, outil_special_id: s.id, description: [s.outil_nom, pParId[s.projet_id]?.numero].filter(Boolean).join(', ') }
          if (c.id.startsWith('inv_')) return { ...base, inventaire_id: s.id, produit_ref: s.sku, description: s.nom_produit }
          return { ...base, inventaire_metal_id: s.id, produit_ref: s.sku, description: nomArticleMetal(s) + (s.longueur_unitaire_pieds ? ` (${formatNombre(s.longueur_unitaire_pieds)} pi)` : '') }
        })
        const { error } = await supabase.from('lignes_commande').insert(nouvellesLignes)
        if (error) throw error
      }

      if (onglet === 'peinture') {
        const ids = selection.map((c) => c.source.id)
        const { error } = await supabase.from('produits_projet').update({ statut_appro: 'Commandé' }).in('id', ids)
        if (error) throw error
        // Étape peinture « En cours » quand tout est commandé pour le job
        const projetsTouches = [...new Set(selection.map((c) => c.source.projet_id))]
        for (const pid of projetsTouches) {
          const reste = produits.some((p) => p.projet_id === pid && !ids.includes(p.id))
          if (!reste && pParId[pid]?.etp_peinture === 'À commander') {
            await supabase.from('projets').update({ etp_peinture: 'En cours' }).eq('id', pid)
          }
        }
      }
      toast(nbCommandes > 0 ? `${nbCommandes} commande${nbCommandes > 1 ? 's' : ''} créée${nbCommandes > 1 ? 's' : ''}.` : 'Articles ajoutés aux commandes ouvertes.', 'succes')
      setChoisis({})
      setQuantites({})
      await recharger()
    } catch (e) {
      toast(`Commande non créée : ${e.message}`, 'erreur')
    } finally {
      setOccupe(false)
    }
  }

  function courriel(commande) {
    const f = fParId[commande.fournisseur_id]
    const destinataires = [f?.email, commande.type_commande === 'Peinture' ? f?.email_peinture : null].filter((x) => x && x !== 'NA@gmail.com')
    const lignesCmd = lignes.filter((l) => l.commande_id === commande.id)
    const corps = [
      'Bonjour,', '', `Voici notre commande ${commande.numero} :`, '',
      ...lignesCmd.map((l) => `- ${formatNombre(l.quantite)} ${l.unite || ''} : ${l.description}${l.produit_ref && !/^https?:/.test(l.produit_ref) ? ` (réf. ${l.produit_ref})` : ''}`),
      '', 'Merci de confirmer la réception de cette commande.', '', 'XFer Forge',
    ].join('\n')
    return `mailto:${[...new Set(destinataires)].join(',')}?subject=${encodeURIComponent(`Commande XFer Forge - ${commande.numero}`)}&body=${encodeURIComponent(corps)}`
  }

  async function changerStatut(commande, statut) {
    setOccupe(true)
    try {
      if (statut === 'Reçu') {
        const lignesCmd = lignes.filter((l) => l.commande_id === commande.id)
        const versStock = lignesCmd.filter((l) => l.inventaire_id || l.inventaire_metal_id)
        if (versStock.length && window.confirm(`Ajouter les quantités reçues à l'inventaire (${versStock.length} article${versStock.length > 1 ? 's' : ''}) ?`)) {
          const invParId = parId(inventaire)
          const metParId = parId(metal)
          for (const l of versStock) {
            if (l.inventaire_id && invParId[l.inventaire_id]) {
              await supabase.from('inventaire').update({ stock_actuel: Number(invParId[l.inventaire_id].stock_actuel || 0) + Number(l.quantite) }).eq('id', l.inventaire_id)
            } else if (l.inventaire_metal_id && metParId[l.inventaire_metal_id]) {
              await supabase.from('inventaire_metal').update({ stock_unites: Number(metParId[l.inventaire_metal_id].stock_unites || 0) + Number(l.quantite) }).eq('id', l.inventaire_metal_id)
            }
          }
        }
        const pp = lignesCmd.map((l) => l.produit_projet_id).filter(Boolean)
        if (pp.length) await supabase.from('produits_projet').update({ statut_appro: 'Prêt' }).in('id', pp)
        const os = lignesCmd.map((l) => l.outil_special_id).filter(Boolean)
        if (os.length) await supabase.from('outils_speciaux').update({ statut_outil: 'Prêt' }).in('id', os)
      }
      const { error } = await supabase.from('commandes').update({ statut }).eq('id', commande.id)
      if (error) throw error
      toast(`Commande ${commande.numero} : ${statut.toLowerCase()}.`, 'succes')
      await recharger()
    } catch (e) {
      toast(e.message, 'erreur')
    } finally {
      setOccupe(false)
    }
  }

  async function supprimerCommande(commande) {
    if (!window.confirm(`Supprimer la commande ${commande.numero} ? Les produits de peinture liés redeviendront « À commander ».`)) return
    const pp = lignes.filter((l) => l.commande_id === commande.id).map((l) => l.produit_projet_id).filter(Boolean)
    if (pp.length && commande.statut !== 'Reçu') await supabase.from('produits_projet').update({ statut_appro: 'À commander' }).in('id', pp)
    const { error } = await supabase.from('commandes').delete().eq('id', commande.id)
    if (error) return toast(error.message, 'erreur')
    toast(`Commande ${commande.numero} supprimée.`, 'succes')
    recharger()
  }

  async function retirerLigne(ligne) {
    const { error } = await supabase.from('lignes_commande').delete().eq('id', ligne.id)
    if (error) return toast(error.message, 'erreur')
    if (ligne.produit_projet_id) await supabase.from('produits_projet').update({ statut_appro: 'À commander' }).eq('id', ligne.produit_projet_id)
    recharger()
  }

  const toutesCoches = liste.length > 0 && liste.filter((c) => c.fournisseur_id).every((c) => choisis[c.id])

  return (
    <section>
      <div className="barre-outils">
        <div>
          <h1>Centre d'achats</h1>
          <p className="sous-titre">Choisis les articles à commander : ils sont regroupés automatiquement par fournisseur.</p>
        </div>
      </div>

      <h2 className="bloc-titre">À commander</h2>
      <Onglets
        actif={onglet}
        onChange={(o) => { setOnglet(o); setChoisis({}) }}
        onglets={[
          { id: 'peinture', libelle: 'Peinture des jobs', compte: candidats.peinture.length || undefined },
          { id: 'consommables', libelle: 'Consommables', compte: candidats.consommables.length || undefined },
          { id: 'metal', libelle: 'Métal', compte: candidats.metal.length || undefined },
          { id: 'outils', libelle: 'Outils spéciaux', compte: candidats.outils.length || undefined },
        ]}
      />
      <div className="defilement bloc">
        {liste.length === 0 ? (
          <p className="aucun-resultat">
            {chargement ? 'Chargement…' : {
              peinture: 'Aucun produit de peinture à commander. Ajoute-les dans la fiche de chaque job.',
              consommables: 'Aucun consommable sous son seuil minimum.',
              metal: 'Aucun métal sous son seuil minimum.',
              outils: 'Aucun outil spécial à commander.',
            }[onglet]}
          </p>
        ) : (
          <table className="liste">
            <thead>
              <tr>
                <th className="col-case"><input type="checkbox" aria-label="Tout choisir" checked={toutesCoches} onChange={(e) => setChoisis(e.target.checked ? Object.fromEntries(liste.filter((c) => c.fournisseur_id).map((c) => [c.id, true])) : {})} /></th>
                <th>Article</th><th>Fournisseur</th><th className="centre">Quantité</th><th className="num">Prix unit.</th>
              </tr>
            </thead>
            <tbody>
              {liste.map((c) => (
                <tr key={c.id} className={!c.fournisseur_id ? 'desactive' : ''}>
                  <td className="col-case"><input type="checkbox" disabled={!c.fournisseur_id} checked={!!choisis[c.id]} onChange={(e) => setChoisis((x) => ({ ...x, [c.id]: e.target.checked }))} aria-label={`Choisir ${c.libelle}`} /></td>
                  <td><strong>{c.libelle}</strong><br /><small>{c.detail}</small></td>
                  <td>{c.fournisseur_id ? fParId[c.fournisseur_id]?.nom : <span className="texte-alerte">Aucun fournisseur : ajoute-le à l'article</span>}</td>
                  <td className="centre">
                    {onglet === 'peinture' || onglet === 'outils' ? `${formatNombre(c.quantite)} ${c.unite}` : (
                      <input className="entree-qte" type="number" min="0" step="any" value={quantites[c.id] ?? c.quantite} onChange={(e) => setQuantites((q) => ({ ...q, [c.id]: e.target.value }))} aria-label={`Quantité de ${c.libelle}`} />
                    )}
                  </td>
                  <td className="num">{formatArgentPrecis(c.prix)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {liste.length > 0 && (
          <div className="barre-action">
            <span>{selection.length} article{selection.length > 1 ? 's' : ''} choisi{selection.length > 1 ? 's' : ''}</span>
            <button className="btn btn-primaire" disabled={!selection.length || occupe} onClick={creerCommandes}>
              {occupe ? 'Création…' : 'Créer la commande'}
            </button>
          </div>
        )}
      </div>

      {STATUTS_COMMANDE.map((statut) => {
        const groupe = commandes.filter((c) => c.statut === statut)
        if (!groupe.length) return null
        return (
          <div key={statut} className="bloc">
            <h2 className="bloc-titre">Commandes {statut === 'À commander' ? 'à envoyer' : statut === 'Commandé' ? 'envoyées' : 'reçues'} <span className="groupe-compte">{groupe.length}</span></h2>
            <div className="cartes-commandes">
              {groupe.map((c) => {
                const lignesCmd = lignes.filter((l) => l.commande_id === c.id)
                const total = lignesCmd.reduce((s, l) => s + Number(l.quantite || 0) * Number(l.prix_unitaire_estime || 0), 0)
                const estOuverte = ouverte === c.id
                return (
                  <article key={c.id} className="carte-commande">
                    <button type="button" className="carte-commande-tete" onClick={() => setOuverte(estOuverte ? null : c.id)} aria-expanded={estOuverte}>
                      <span className={`chevron ${estOuverte ? '' : 'replie'}`} aria-hidden="true">▾</span>
                      <span className="carte-commande-titre"><strong>{fParId[c.fournisseur_id]?.nom || 'Fournisseur'}</strong><small>{c.numero} · {c.type_commande} · {formatDateLongue(c.date_commande)}</small></span>
                      <span className="carte-commande-meta">{lignesCmd.length} ligne{lignesCmd.length > 1 ? 's' : ''}{total > 0 ? ` · ${formatArgentPrecis(total)}` : ''}</span>
                      <Pastille valeur={c.statut} />
                    </button>
                    {estOuverte && (
                      <div className="carte-commande-corps">
                        <table className="mini-table">
                          <thead><tr><th>Description</th><th>Qté</th><th>Prix</th><th></th></tr></thead>
                          <tbody>
                            {lignesCmd.map((l) => (
                              <tr key={l.id}>
                                <td>{l.description}</td>
                                <td>{formatNombre(l.quantite)} {l.unite || ''}</td>
                                <td>{formatArgentPrecis(l.prix_unitaire_estime)}</td>
                                <td>{c.statut === 'À commander' && <button type="button" className="btn-icone" aria-label="Retirer la ligne" onClick={() => retirerLigne(l)}>×</button>}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                        {c.date_reception_prevue && <p className="sous-titre">Réception prévue : {formatDateLongue(c.date_reception_prevue)}</p>}
                        <div className="barre-action">
                          <button className="btn btn-danger" onClick={() => supprimerCommande(c)} disabled={occupe}>Supprimer</button>
                          <span className="espace" />
                          {c.statut === 'À commander' && (
                            <>
                              <a className="btn" href={courriel(c)}>Préparer le courriel</a>
                              <button className="btn btn-primaire" disabled={occupe} onClick={() => changerStatut(c, 'Commandé')}>Marquer envoyée</button>
                            </>
                          )}
                          {c.statut === 'Commandé' && <button className="btn btn-primaire" disabled={occupe} onClick={() => changerStatut(c, 'Reçu')}>Réceptionner</button>}
                        </div>
                      </div>
                    )}
                  </article>
                )
              })}
            </div>
          </div>
        )
      })}
    </section>
  )
}
