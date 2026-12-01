import { useState } from 'react'
import Modal from './Modal'

/*
  Formulaire générique dans une fenêtre.
  champs : [{ nom, libelle, type: 'text'|'number'|'date'|'email'|'tel'|'url'|'select'|'textarea',
              options: [...] ou [{v, l}], requis, plein, aide, step, min }]
  Une ligne avec { rangee: [champ, champ] } place deux champs côte à côte.
*/
export default function FicheModal({ titre, sousTitre, champs, initial = {}, onFermer, onEnregistrer, onSupprimer, libelleEnregistrer = 'Enregistrer' }) {
  const [valeurs, setValeurs] = useState(() => {
    const v = {}
    const tous = champs.flatMap((c) => c.rangee || [c])
    for (const c of tous) v[c.nom] = initial[c.nom] ?? c.defaut ?? ''
    return v
  })
  const [envoi, setEnvoi] = useState(false)
  const [erreur, setErreur] = useState(null)

  const maj = (nom) => (e) => {
    setValeurs((v) => ({ ...v, [nom]: e.target.value }))
    setErreur(null)
  }

  const rendre = (c) => {
    const commun = { id: `f-${c.nom}`, value: valeurs[c.nom] ?? '', onChange: maj(c.nom), required: c.requis, disabled: c.desactive }
    let entree
    if (c.type === 'select') {
      entree = (
        <select {...commun}>
          {!c.requis && <option value="">{c.vide || '—'}</option>}
          {c.options.map((o) =>
            typeof o === 'string' ? <option key={o} value={o}>{o}</option> : <option key={o.v} value={o.v}>{o.l}</option>
          )}
        </select>
      )
    } else if (c.type === 'textarea') {
      entree = <textarea rows={3} {...commun} />
    } else {
      entree = <input type={c.type || 'text'} step={c.step || (c.type === 'number' ? 'any' : undefined)} min={c.min} placeholder={c.placeholder} {...commun} />
    }
    return (
      <label className="champ" key={c.nom} htmlFor={`f-${c.nom}`}>
        <span>{c.libelle}{c.requis ? ' *' : ''}</span>
        {entree}
        {c.aide && <small className="aide-champ">{c.aide}</small>}
      </label>
    )
  }

  async function soumettre(e) {
    e.preventDefault()
    setEnvoi(true)
    try {
      await onEnregistrer(valeurs)
    } catch (err) {
      setErreur(err.message || String(err))
      setEnvoi(false)
    }
  }

  return (
    <Modal
      titre={titre}
      sousTitre={sousTitre}
      onFermer={onFermer}
      pied={
        <>
          {onSupprimer && (
            <button type="button" className="btn btn-danger" onClick={onSupprimer}>Supprimer</button>
          )}
          <span className="espace" />
          <button type="button" className="btn" onClick={onFermer}>Annuler</button>
          <button type="submit" form="fiche-modal" className="btn btn-primaire" disabled={envoi}>
            {envoi ? 'Enregistrement…' : libelleEnregistrer}
          </button>
        </>
      }
    >
      <form id="fiche-modal" onSubmit={soumettre}>
        {champs.map((c, i) =>
          c.rangee ? <div className="rangee" key={i}>{c.rangee.map(rendre)}</div> : rendre(c)
        )}
        {erreur && <p className="message message-erreur">{erreur}</p>}
      </form>
    </Modal>
  )
}
