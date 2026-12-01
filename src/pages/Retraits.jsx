import { useMemo, useState } from 'react'
import { supabase } from '../lib/supabase'
import { useAuth } from '../lib/auth'
import { useToast } from '../lib/toast'
import { useTables, parId } from '../lib/donnees'
import { peut } from '../lib/statuts'
import { aujourdhui, formatDateLongue, formatNombre, nomArticleMetal, semaineDe } from '../lib/format'
import Modal from '../components/Modal'

const VIDE = (nom) => ({
  date_retrait: aujourdhui(), nom_employe: nom || '', type: 'consommable', article_id: '',
  quantite: '', projet_id: '', projet_texte: '', notes: '',
})

export default function Retraits() {
  const { profil, role } = useAuth()
  const toast = useToast()
  const corriger = peut.corrigerRetraits(role)
  const { retraits, inventaire, metal, projets, recharger, chargement } = useTables({
    retraits: ['retraits', { order: 'date_retrait', asc: false }],
    inventaire: ['inventaire', { select: 'id,nom_produit,sku,categorie,unite,stock_actuel', order: 'nom_produit' }],
    metal: ['inventaire_metal', { order: 'type_metal' }],
    projets: ['projets', { select: 'id,numero,client_nom,statut', order: 'numero', asc: false }],
  })
  const [form, setForm] = useState(null) // null = fermé
  const [enCours, setEnCours] = useState(null) // retrait modifié
  const [envoi, setEnvoi] = useState(false)
  const [erreur, setErreur] = useState(null)
  const [filtre, setFiltre] = useState('')

  const invParId = parId(inventaire)
  const metalParId = parId(metal)
  const projetsParId = parId(projets)
  const projetsActifs = projets.filter((p) => !['Facturé'].includes(p.statut))

  const articles = form?.type === 'metal'
    ? metal.map((m) => ({ id: m.id, libelle: nomArticleMetal(m), stock: m.stock_unites, unite: m.unite || 'unité' }))
    : inventaire.map((i) => ({ id: i.id, libelle: `${i.nom_produit} (${i.categorie})`, stock: i.stock_actuel, unite: i.unite }))
  const articleChoisi = articles.find((a) => a.id === form?.article_id)

  const ouvrir = (retrait) => {
    setErreur(null)
    if (retrait) {
      setEnCours(retrait)
      setForm({
        date_retrait: retrait.date_retrait, nom_employe: retrait.nom_employe,
        type: retrait.inventaire_metal_id ? 'metal' : 'consommable',
        article_id: retrait.inventaire_metal_id || retrait.inventaire_id,
        quantite: retrait.quantite, projet_id: retrait.projet_id || '', projet_texte: retrait.projet_texte || '', notes: retrait.notes || '',
      })
    } else {
      setEnCours(null)
      setForm(VIDE(profil?.nom))
    }
  }

  const maj = (champ) => (e) => {
    const v = e.target.value
    setForm((f) => ({ ...f, [champ]: v, ...(champ === 'type' ? { article_id: '' } : {}) }))
    setErreur(null)
  }

  async function enregistrer(e) {
    e.preventDefault()
    if (!form.article_id) return setErreur('Choisis un article.')
    if (!(Number(form.quantite) > 0)) return setErreur('Indique une quantité plus grande que 0.')
    setEnvoi(true)
    const donnees = {
      date_retrait: form.date_retrait,
      nom_employe: form.nom_employe.trim(),
      inventaire_id: form.type === 'consommable' ? form.article_id : null,
      inventaire_metal_id: form.type === 'metal' ? form.article_id : null,
      quantite: Number(form.quantite),
      unite: articleChoisi?.unite || null,
      projet_id: form.projet_id || null,
      projet_texte: form.projet_id ? null : form.projet_texte.trim() || null,
      notes: form.notes.trim() || null,
    }
    const { error } = enCours
      ? await supabase.from('retraits').update(donnees).eq('id', enCours.id)
      : await supabase.from('retraits').insert(donnees)
    setEnvoi(false)
    if (error) return setErreur(error.message)
    toast(enCours ? 'Retrait modifié, stock ajusté.' : `Retrait enregistré. Stock mis à jour.`, 'succes')
    setForm(null)
    recharger()
  }

  async function supprimer() {
    if (!window.confirm('Supprimer ce retrait ? La quantité sera remise en stock.')) return
    const { error } = await supabase.from('retraits').delete().eq('id', enCours.id)
    if (error) return toast(error.message, 'erreur')
    toast('Retrait supprimé, quantité remise en stock.', 'succes')
    setForm(null)
    recharger()
  }

  const semaines = useMemo(() => {
    const q = filtre.trim().toLowerCase()
    const groupes = new Map()
    for (const r of retraits) {
      const article = r.inventaire_id ? invParId[r.inventaire_id]?.nom_produit : metalParId[r.inventaire_metal_id] && nomArticleMetal(metalParId[r.inventaire_metal_id])
      const projet = r.projet_id ? projetsParId[r.projet_id] : null
      const ligne = { ...r, article: article || 'Article supprimé', projetLibelle: projet ? `${projet.numero} · ${projet.client_nom}` : r.projet_texte || '—' }
      if (q && ![ligne.article, ligne.nom_employe, ligne.projetLibelle, ligne.notes].filter(Boolean).some((t) => t.toLowerCase().includes(q))) continue
      const s = semaineDe(r.date_retrait)
      if (!groupes.has(s)) groupes.set(s, [])
      groupes.get(s).push(ligne)
    }
    return [...groupes.entries()]
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [retraits, inventaire, metal, projets, filtre])

  return (
    <section>
      <div className="barre-outils">
        <div>
          <h1>Retrait de matériel</h1>
          <p className="sous-titre">Chaque retrait est soustrait de l'inventaire automatiquement.</p>
        </div>
        <div className="filtres">
          <input type="search" placeholder="Chercher un article, un employé, un job" value={filtre} onChange={(e) => setFiltre(e.target.value)} aria-label="Chercher un retrait" />
          <button className="btn btn-primaire" onClick={() => ouvrir(null)}>Enregistrer un retrait</button>
        </div>
      </div>

      {!chargement && retraits.length === 0 && (
        <div className="vide">
          <h2>Aucun retrait pour l'instant</h2>
          <p>Quand tu prends du matériel à l'atelier, enregistre-le ici pour garder l'inventaire à jour.</p>
          <button className="btn btn-primaire" onClick={() => ouvrir(null)}>Enregistrer un retrait</button>
        </div>
      )}

      {semaines.map(([semaine, lignes]) => (
        <div key={semaine} className="bloc">
          <h2 className="bloc-titre">{semaine.replace(/^s/, 'S')} <span className="groupe-compte">{lignes.length}</span></h2>
          <div className="defilement">
            <table className={`liste ${corriger ? 'liste-cliquable' : ''}`}>
              <thead><tr><th>Date</th><th>Employé</th><th>Article</th><th className="centre">Quantité</th><th>Job</th><th>Notes</th></tr></thead>
              <tbody>
                {lignes.map((r) => (
                  <tr key={r.id} onClick={() => corriger && ouvrir(r)}>
                    <td>{formatDateLongue(r.date_retrait)}</td>
                    <td>{r.nom_employe}</td>
                    <td><strong>{r.article}</strong></td>
                    <td className="centre">{formatNombre(r.quantite)} {r.unite || ''}</td>
                    <td>{r.projetLibelle}</td>
                    <td>{r.notes || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ))}

      {form && (
        <Modal
          titre={enCours ? 'Modifier le retrait' : 'Enregistrer un retrait'}
          onFermer={() => setForm(null)}
          pied={
            <>
              {enCours && corriger && <button type="button" className="btn btn-danger" onClick={supprimer}>Supprimer</button>}
              <span className="espace" />
              <button type="button" className="btn" onClick={() => setForm(null)}>Annuler</button>
              <button type="submit" form="form-retrait" className="btn btn-primaire" disabled={envoi}>{envoi ? 'Enregistrement…' : 'Enregistrer'}</button>
            </>
          }
        >
          <form id="form-retrait" onSubmit={enregistrer}>
            <div className="rangee">
              <label className="champ"><span>Date *</span><input type="date" required value={form.date_retrait} onChange={maj('date_retrait')} /></label>
              <label className="champ"><span>Employé *</span><input required value={form.nom_employe} onChange={maj('nom_employe')} /></label>
            </div>
            <div className="choix-segment" role="radiogroup" aria-label="Type d'inventaire">
              <label className={form.type === 'consommable' ? 'actif' : ''}><input type="radio" name="type" value="consommable" checked={form.type === 'consommable'} onChange={maj('type')} />Peinture et outils</label>
              <label className={form.type === 'metal' ? 'actif' : ''}><input type="radio" name="type" value="metal" checked={form.type === 'metal'} onChange={maj('type')} />Soudure</label>
            </div>
            <label className="champ">
              <span>Article *</span>
              <select required value={form.article_id} onChange={maj('article_id')}>
                <option value="">Choisir un article</option>
                {articles.map((a) => <option key={a.id} value={a.id}>{a.libelle}</option>)}
              </select>
              {articleChoisi && <small className="aide-champ">En stock : {formatNombre(articleChoisi.stock)} {articleChoisi.unite}</small>}
            </label>
            <div className="rangee">
              <label className="champ"><span>Quantité *</span><input type="number" step="any" min="0" required value={form.quantite} onChange={maj('quantite')} /></label>
              <label className="champ">
                <span>Job</span>
                <select value={form.projet_id} onChange={maj('projet_id')}>
                  <option value="">Aucun ou autre</option>
                  {projetsActifs.map((p) => <option key={p.id} value={p.id}>{p.numero} · {p.client_nom}</option>)}
                </select>
              </label>
            </div>
            {!form.projet_id && (
              <label className="champ"><span>Autre destination</span><input placeholder="Camion, atelier, chantier…" value={form.projet_texte} onChange={maj('projet_texte')} /></label>
            )}
            <label className="champ"><span>Notes</span><textarea rows={2} value={form.notes} onChange={maj('notes')} /></label>
            {erreur && <p className="message message-erreur">{erreur}</p>}
          </form>
        </Modal>
      )}
    </section>
  )
}
