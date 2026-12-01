import { useState } from 'react'
import { supabaseConfigure } from './lib/supabase'
import { useAuth } from './lib/auth'
import { ROLES, peut } from './lib/statuts'
import Connexion from './pages/Connexion'
import ChoisirMotDePasse from './pages/ChoisirMotDePasse'
import Tableau from './pages/Tableau'
import Acces from './pages/Acces'
import Termines from './pages/Termines'
import Retraits from './pages/Retraits'
import Inventaire from './pages/Inventaire'
import Commandes from './pages/Commandes'
import Finances from './pages/Finances'

const PAGES = [
  { id: 'jobs', libelle: 'Jobs', composant: Tableau, visible: () => true },
  { id: 'termines', libelle: 'Terminés', composant: Termines, visible: peut.voirTermines },
  { id: 'retraits', libelle: 'Retraits', composant: Retraits, visible: () => true },
  { id: 'inventaire', libelle: 'Inventaire', composant: Inventaire, visible: peut.gererInventaire },
  { id: 'commandes', libelle: 'Commandes', composant: Commandes, visible: peut.gererAchats },
  { id: 'finances', libelle: 'Finances', composant: Finances, visible: peut.voirFinances },
  { id: 'acces', libelle: 'Équipe et accès', composant: Acces, visible: peut.gererAcces },
]

const lireVue = () => { try { return localStorage.getItem('xfer-vue') || 'jobs' } catch { return 'jobs' } }
const ecrireVue = (v) => { try { localStorage.setItem('xfer-vue', v) } catch { /* stockage indisponible */ } }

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
  const [vue, setVueBrute] = useState(lireVue)
  const setVue = (v) => { setVueBrute(v); ecrireVue(v) }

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

  const pagesVisibles = PAGES.filter((p) => p.visible(auth.role))
  const page = pagesVisibles.find((p) => p.id === vue) || pagesVisibles[0]
  const Page = page.composant

  return (
    <div className="app">
      <header className="entete">
        <span className="marque">XFer Forge</span>
        <nav aria-label="Navigation principale">
          {pagesVisibles.map((p) => (
            <button key={p.id} className={page.id === p.id ? 'actif' : ''} aria-current={page.id === p.id ? 'page' : undefined} onClick={() => setVue(p.id)}>{p.libelle}</button>
          ))}
        </nav>
        <div className="utilisateur">
          <span className="utilisateur-nom">{auth.profil.nom || auth.profil.email}</span>
          <span className="pastille">{ROLES[auth.role]}</span>
          <button className="lien" onClick={auth.deconnexion}>Se déconnecter</button>
        </div>
      </header>
      <main className="contenu"><Page key={page.id} /></main>
    </div>
  )
}
