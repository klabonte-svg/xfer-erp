import { useState } from 'react'
import { supabase } from '../lib/supabase'
import { useAuth } from '../lib/auth'

export default function ChoisirMotDePasse() {
  const { motDePasseChoisi, profil } = useAuth()
  const [mdp, setMdp] = useState('')
  const [confirmation, setConfirmation] = useState('')
  const [erreur, setErreur] = useState(null)
  const [envoi, setEnvoi] = useState(false)

  async function soumettre(e) {
    e.preventDefault()
    if (mdp.length < 8) return setErreur('Le mot de passe doit contenir au moins 8 caractères.')
    if (mdp !== confirmation) return setErreur('Les deux mots de passe ne sont pas identiques.')
    setEnvoi(true)
    const { error } = await supabase.auth.updateUser({ password: mdp })
    setEnvoi(false)
    if (error) return setErreur(error.message)
    window.history.replaceState(null, '', window.location.pathname + window.location.search)
    motDePasseChoisi()
  }

  return (
    <main className="ecran-acces">
      <div className="carte-acces">
        <p className="marque-grande">XFer Forge</p>
        <h1>Choisis ton mot de passe</h1>
        <p className="aide">
          {profil?.email ? `Compte : ${profil.email}. ` : ''}Tu l’utiliseras pour te connecter à l’avenir.
        </p>
        <form onSubmit={soumettre}>
          <label className="champ">
            <span>Nouveau mot de passe</span>
            <input type="password" autoComplete="new-password" value={mdp} onChange={(e) => { setMdp(e.target.value); setErreur(null) }} />
          </label>
          <label className="champ">
            <span>Confirme le mot de passe</span>
            <input type="password" autoComplete="new-password" value={confirmation} onChange={(e) => { setConfirmation(e.target.value); setErreur(null) }} />
          </label>
          {erreur && <p className="message message-erreur">{erreur}</p>}
          <button className="btn btn-primaire btn-large" disabled={envoi}>
            {envoi ? 'Enregistrement…' : 'Enregistrer mon mot de passe'}
          </button>
        </form>
      </div>
    </main>
  )
}
