import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { useAuth } from '../lib/auth'
import { useToast } from '../lib/toast'
import { ROLES } from '../lib/statuts'

export default function Acces() {
  const { session, rechargerProfil } = useAuth()
  const toast = useToast()
  const [profils, setProfils] = useState([])
  const [equipes, setEquipes] = useState([])
  const [nouvelleEquipe, setNouvelleEquipe] = useState('')

  async function charger() {
    const [p, e] = await Promise.all([
      supabase.from('profiles').select('*').order('email'),
      supabase.from('equipes').select('*').order('nom'),
    ])
    if (p.error) toast(p.error.message, 'erreur')
    setProfils(p.data || [])
    setEquipes(e.data || [])
  }

  useEffect(() => {
    charger()
  }, [])

  async function majProfil(profil, changements) {
    if (profil.id === session.user.id && changements.role && changements.role !== 'admin') {
      if (!window.confirm('Tu vas retirer ton propre accès admin. Tu ne pourras plus gérer les accès. Continuer ?')) return
    }
    const { error } = await supabase.from('profiles').update(changements).eq('id', profil.id)
    if (error) return toast(`Modification refusée : ${error.message}`, 'erreur')
    setProfils((l) => l.map((p) => (p.id === profil.id ? { ...p, ...changements } : p)))
    toast(`Accès de ${profil.nom || profil.email} mis à jour.`, 'succes')
    if (profil.id === session.user.id) rechargerProfil()
  }

  async function ajouterEquipe(e) {
    e.preventDefault()
    const nom = nouvelleEquipe.trim()
    if (!nom) return
    const { data, error } = await supabase.from('equipes').insert({ nom }).select().single()
    if (error) return toast(`Équipe non créée : ${error.message}`, 'erreur')
    setEquipes((l) => [...l, data].sort((a, b) => a.nom.localeCompare(b.nom)))
    setNouvelleEquipe('')
    toast(`Équipe « ${nom} » créée.`, 'succes')
  }

  async function supprimerEquipe(equipe) {
    if (!window.confirm(`Supprimer l’équipe « ${equipe.nom} » ? Les jobs et employés liés n’auront plus d’équipe.`)) return
    const { error } = await supabase.from('equipes').delete().eq('id', equipe.id)
    if (error) return toast(`Suppression refusée : ${error.message}`, 'erreur')
    setEquipes((l) => l.filter((x) => x.id !== equipe.id))
  }

  return (
    <section className="page-acces">
      <h1>Équipe et accès</h1>

      <div className="encadre">
        <h2>Ajouter un employé</h2>
        <ol>
          <li>Dans Supabase, ouvre <strong>Authentication → Users → Add user → Send invitation</strong> et entre son courriel.</li>
          <li>L’employé reçoit un courriel, clique sur le lien et choisit son mot de passe.</li>
          <li>Il apparaît ci-dessous avec le rôle Peintre. Change son rôle si besoin.</li>
        </ol>
      </div>

      <h2>Employés</h2>
      <div className="defilement">
        <table className="liste">
          <thead>
            <tr><th>Courriel</th><th>Nom</th><th>Rôle</th><th>Équipe</th></tr>
          </thead>
          <tbody>
            {profils.map((p) => (
              <tr key={p.id}>
                <td>{p.email}{p.id === session.user.id && <span className="pastille">toi</span>}</td>
                <td>
                  <input
                    defaultValue={p.nom || ''}
                    aria-label={`Nom de ${p.email}`}
                    onBlur={(e) => e.target.value.trim() !== (p.nom || '') && majProfil(p, { nom: e.target.value.trim() || null })}
                  />
                </td>
                <td>
                  <select value={p.role} onChange={(e) => majProfil(p, { role: e.target.value })} aria-label={`Rôle de ${p.email}`}>
                    {Object.entries(ROLES).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                  </select>
                </td>
                <td>
                  <select value={p.equipe_id || ''} onChange={(e) => majProfil(p, { equipe_id: e.target.value || null })} aria-label={`Équipe de ${p.email}`}>
                    <option value="">Aucune</option>
                    {equipes.map((e) => <option key={e.id} value={e.id}>{e.nom}</option>)}
                  </select>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="roles-explication">
        <p><strong>Admin</strong> voit et modifie tout, gère les accès, supprime des jobs.</p>
        <p><strong>Représentant</strong> crée et modifie les jobs, voit les montants.</p>
        <p><strong>Peintre</strong> voit les jobs et met à jour les étapes de production et les notes. Les montants sont masqués.</p>
      </div>

      <h2>Équipes</h2>
      <form className="ajout-equipe" onSubmit={ajouterEquipe}>
        <input placeholder="Nom de l’équipe" value={nouvelleEquipe} onChange={(e) => setNouvelleEquipe(e.target.value)} aria-label="Nom de la nouvelle équipe" />
        <button className="btn btn-primaire">Ajouter l’équipe</button>
      </form>
      <ul className="equipes">
        {equipes.map((e) => (
          <li key={e.id}>
            <span>{e.nom}</span>
            <button className="btn-icone" onClick={() => supprimerEquipe(e)} aria-label={`Supprimer l’équipe ${e.nom}`}>×</button>
          </li>
        ))}
        {equipes.length === 0 && <li className="muet">Aucune équipe. Ajoute tes équipes de peinture et de soudure.</li>}
      </ul>
    </section>
  )
}
