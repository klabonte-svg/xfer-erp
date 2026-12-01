import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { useAuth } from '../lib/auth'
import { useToast } from '../lib/toast'
import ProductionJob from './ProductionJob'
import { ETAPES, STATUTS_PROJET, STATUTS_VISITE, peut, peutModifierChamp } from '../lib/statuts'

const VIDE = {
  client_nom: '', client_telephone: '', client_email: '', adresse_travaux: '',
  valeur_travaux: '', statut: 'À planifier', equipe_id: '', chef_equipe: '',
  date_visite: '', statut_visite: 'À faire', date_debut_prevue: '', date_fin_prevue: '',
  etp_lavage: 'Non commencé', etp_soudure: 'Non commencé', etp_peinture: 'À commander', etp_outils: 'À planifier',
  jobber_job_id: '', jobber_url: '', notes: '',
}

const versFormulaire = (job) =>
  Object.fromEntries(Object.keys(VIDE).map((k) => [k, job?.[k] ?? VIDE[k] ?? '']))

const normaliser = (champ, v) => {
  if (v === '' || v === undefined) return null
  if (champ === 'valeur_travaux') return Number(v)
  return v
}

export default function JobDrawer({ job, equipes, onFermer, onEnregistre, onSupprime }) {
  const { role } = useAuth()
  const toast = useToast()
  const nouveau = !job?.id
  const [form, setForm] = useState(() => versFormulaire(job))
  const [envoi, setEnvoi] = useState(false)

  useEffect(() => {
    const touche = (e) => e.key === 'Escape' && onFermer()
    document.addEventListener('keydown', touche)
    return () => document.removeEventListener('keydown', touche)
  }, [onFermer])

  const modifiable = (champ) => (nouveau ? peut.creer(role) : peutModifierChamp(role, champ))
  const maj = (champ) => (e) => setForm((f) => ({ ...f, [champ]: e.target.value }))

  const champ = (nom, libelle, props = {}) => (
    <label className="champ">
      <span>{libelle}</span>
      <input value={form[nom]} onChange={maj(nom)} disabled={!modifiable(nom)} {...props} />
    </label>
  )

  const choix = (nom, libelle, options) => (
    <label className="champ">
      <span>{libelle}</span>
      <select value={form[nom]} onChange={maj(nom)} disabled={!modifiable(nom)}>
        {options.map((o) =>
          typeof o === 'string' ? <option key={o}>{o}</option> : <option key={o.v} value={o.v}>{o.l}</option>
        )}
      </select>
    </label>
  )

  async function enregistrer(e) {
    e.preventDefault()
    if (!form.client_nom.trim()) return toast('Indique le nom du client.', 'erreur')
    setEnvoi(true)

    const donnees = {}
    for (const k of Object.keys(VIDE)) {
      const v = normaliser(k, typeof form[k] === 'string' ? form[k].trim() : form[k])
      if (nouveau || v !== normaliser(k, job[k] ?? '')) donnees[k] = v
    }
    if (!nouveau && Object.keys(donnees).length === 0) {
      setEnvoi(false)
      return onFermer()
    }

    const requete = nouveau
      ? supabase.from('projets').insert(donnees).select().single()
      : supabase.from('projets').update(donnees).eq('id', job.id).select().single()
    const { data, error } = await requete
    setEnvoi(false)
    if (error) return toast(`Enregistrement refusé : ${error.message}`, 'erreur')
    toast(nouveau ? `Job ${data.numero} créé.` : `Job ${data.numero} enregistré.`, 'succes')
    onEnregistre(data)
  }

  async function supprimer() {
    if (!window.confirm(`Supprimer le job ${job.numero} (${job.client_nom}) ? Cette action est définitive.`)) return
    const { error } = await supabase.from('projets').delete().eq('id', job.id)
    if (error) return toast(`Suppression refusée : ${error.message}`, 'erreur')
    toast(`Job ${job.numero} supprimé.`, 'succes')
    onSupprime(job.id)
  }

  const optionsEquipes = [{ v: '', l: 'Aucune' }, ...equipes.map((e) => ({ v: e.id, l: e.nom }))]

  return (
    <div className="voile" onMouseDown={(e) => e.target === e.currentTarget && onFermer()}>
      <aside className="tiroir" role="dialog" aria-modal="true" aria-labelledby="titre-tiroir">
        <div className="tiroir-cadre">
          <header className="tiroir-tete">
            <div>
              <p className="tiroir-numero">{nouveau ? 'Nouveau job' : job.numero}</p>
              <h2 id="titre-tiroir">{nouveau ? 'Créer un job' : job.client_nom}</h2>
            </div>
            <button type="button" className="btn-icone" onClick={onFermer} aria-label="Fermer">×</button>
          </header>

          <div className="tiroir-corps">
            <form id="fiche-job" onSubmit={enregistrer}>
            {!peut.toutModifier(role) && !nouveau && (
              <p className="note-role">Tu peux mettre à jour les étapes de production et les notes.</p>
            )}

            <fieldset>
              <legend>Client et chantier</legend>
              {champ('client_nom', 'Nom du client', { required: true, autoFocus: nouveau })}
              <div className="rangee">
                {champ('client_telephone', 'Téléphone', { type: 'tel' })}
                {champ('client_email', 'Courriel', { type: 'email' })}
              </div>
              {champ('adresse_travaux', 'Adresse des travaux')}
              {peut.voirMontants(role) && champ('valeur_travaux', 'Valeur des travaux ($)', { type: 'number', min: 0, step: '0.01' })}
            </fieldset>

            <fieldset>
              <legend>Planification</legend>
              <div className="rangee">
                {choix('statut', 'Statut du job', STATUTS_PROJET)}
                {choix('equipe_id', 'Équipe', optionsEquipes)}
              </div>
              {champ('chef_equipe', "Chef d'équipe")}
              <div className="rangee">
                {champ('date_visite', 'Visite technique', { type: 'date' })}
                {choix('statut_visite', 'Visite', STATUTS_VISITE)}
              </div>
              <div className="rangee">
                {champ('date_debut_prevue', 'Début prévu', { type: 'date' })}
                {champ('date_fin_prevue', 'Fin prévue', { type: 'date' })}
              </div>
            </fieldset>

            <fieldset>
              <legend>Étapes de production</legend>
              <div className="rangee">
                {ETAPES.slice(0, 2).map((e) => <div key={e.champ}>{choix(e.champ, e.label, e.options)}</div>)}
              </div>
              <div className="rangee">
                {ETAPES.slice(2).map((e) => <div key={e.champ}>{choix(e.champ, e.label, e.options)}</div>)}
              </div>
            </fieldset>

            <fieldset>
              <legend>Jobber</legend>
              <div className="rangee">
                {champ('jobber_job_id', 'Numéro du job Jobber')}
                {champ('jobber_url', 'Lien Jobber', { type: 'url', placeholder: 'https://secure.getjobber.com/…' })}
              </div>
              {form.jobber_url && (
                <a className="lien-jobber" href={form.jobber_url} target="_blank" rel="noreferrer">Ouvrir dans Jobber</a>
              )}
            </fieldset>

            <label className="champ">
              <span>Notes</span>
              <textarea rows={4} value={form.notes} onChange={maj('notes')} disabled={!modifiable('notes')} />
            </label>
            </form>
            {!nouveau && <ProductionJob projetId={job.id} />}
          </div>

          <footer className="tiroir-pied">
            {!nouveau && peut.supprimer(role) && (
              <button type="button" className="btn btn-danger" onClick={supprimer}>Supprimer ce job</button>
            )}
            <span className="espace" />
            <button type="button" className="btn" onClick={onFermer}>Annuler</button>
            <button type="submit" form="fiche-job" className="btn btn-primaire" disabled={envoi}>
              {envoi ? 'Enregistrement…' : nouveau ? 'Créer le job' : 'Enregistrer'}
            </button>
          </footer>
        </div>
      </aside>
    </div>
  )
}
