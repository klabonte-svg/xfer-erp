import { useState } from 'react'
import { supabaseConfigure } from './lib/supabase'
import { useAuth } from './lib/auth'
import { ROLES, peut } from './lib/statuts'
import Connexion from './pages/Connexion'
import ChoisirMotDePasse from './pages/ChoisirMotDePasse'
import Tableau from './pages/Tableau'
import Acces from './pages/Acces'

function ConfigManquante() {
  return (
    <main className="ecran-acces">
      <div className="carte-acces">
        <p className="marque-grande">XFer Forge</p>
        <h1>Connexion à Supabase manquante</h1>
        <p className="aide">
          Ajoute <code>VITE_SUPABASE_URL</code> et <code>VITE_SUPABASE_ANON_KEY</code> dans le fichier <code>.env</code> (sur
          ton ordinateur) ou dans les secrets du dépôt GitHub, puis relance. Le README explique où trouver ces valeurs.
        </p>
      </div>
    </main>
  )
}

export default function App() {
  const auth = useAuth()
  const [vue, setVue] = useState('jobs')

  if (!supabaseConfigure) return <ConfigManquante />
  if (auth.chargement) return <div className="chargement" aria-busy="true">Chargement…</div>
  if (!auth.session) return <Connexion />
  if (auth.doitChoisirMotDePasse) return <ChoisirMotDePasse />
  if (!auth.profil)
    return (
      <main className="ecran-acces">
        <div className="carte-acces">
          <h1>Profil introuvable</h1>
          <p className="aide">Ton compte existe, mais aucun profil n’y est associé. Demande à un admin de vérifier ton accès.</p>
          <button className="btn" onClick={auth.deconnexion}>Se déconnecter</button>
        </div>
      </main>
    )

  return (
    <div className="app">
      <header className="entete">
        <span className="marque">XFer Forge</span>
        <nav aria-label="Navigation principale">
          <button className={vue === 'jobs' ? 'actif' : ''} onClick={() => setVue('jobs')}>Jobs</button>
          {peut.gererAcces(auth.role) && (
            <button className={vue === 'acces' ? 'actif' : ''} onClick={() => setVue('acces')}>Équipe et accès</button>
          )}
        </nav>
        <div className="utilisateur">
          <span className="utilisateur-nom">{auth.profil.nom || auth.profil.email}</span>
          <span className="pastille">{ROLES[auth.role]}</span>
          <button className="lien" onClick={auth.deconnexion}>Se déconnecter</button>
        </div>
      </header>
      <main className="contenu">{vue === 'acces' && peut.gererAcces(auth.role) ? <Acces /> : <Tableau />}</main>
    </div>
  )
}
