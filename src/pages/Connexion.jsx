import { useState } from 'react'
import { supabase } from '../lib/supabase'

export default function Connexion() {
  const [mode, setMode] = useState('connexion') // 'connexion' | 'oubli'
  const [email, setEmail] = useState('')
  const [motDePasse, setMotDePasse] = useState('')
  const [envoi, setEnvoi] = useState(false)
  const [message, setMessage] = useState(null)

  async function soumettre(e) {
    e.preventDefault()
    setEnvoi(true)
    setMessage(null)
    if (mode === 'connexion') {
      const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password: motDePasse })
      if (error) {
        setMessage({
          type: 'erreur',
          texte: error.message.includes('Invalid login')
            ? 'Courriel ou mot de passe incorrect. Si tu viens de recevoir une invitation, utilise le lien dans le courriel.'
            : error.message,
        })
      }
    } else {
      const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
        redirectTo: window.location.origin + window.location.pathname,
      })
      setMessage(
        error
          ? { type: 'erreur', texte: error.message }
          : { type: 'succes', texte: 'Si ce courriel a un compte, un lien pour choisir un nouveau mot de passe vient d’être envoyé.' }
      )
    }
    setEnvoi(false)
  }

  return (
    <main className="ecran-acces">
      <div className="carte-acces">
        <p className="marque-grande">XFer Forge</p>
        <h1>{mode === 'connexion' ? 'Connexion' : 'Mot de passe oublié'}</h1>
        <form onSubmit={soumettre}>
          <label className="champ">
            <span>Courriel</span>
            <input type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
          </label>
          {mode === 'connexion' && (
            <label className="champ">
              <span>Mot de passe</span>
              <input
                type="password"
                autoComplete="current-password"
                required
                value={motDePasse}
                onChange={(e) => setMotDePasse(e.target.value)}
              />
            </label>
          )}
          {message && <p className={`message message-${message.type}`}>{message.texte}</p>}
          <button className="btn btn-primaire btn-large" disabled={envoi}>
            {envoi ? 'Un instant…' : mode === 'connexion' ? 'Se connecter' : 'Envoyer le lien'}
          </button>
        </form>
        <button
          type="button"
          className="lien"
          onClick={() => {
            setMode(mode === 'connexion' ? 'oubli' : 'connexion')
            setMessage(null)
          }}
        >
          {mode === 'connexion' ? 'Mot de passe oublié ?' : 'Retour à la connexion'}
        </button>
      </div>
    </main>
  )
}
