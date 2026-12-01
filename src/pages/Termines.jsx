import { useState } from 'react'
import { useAuth } from '../lib/auth'
import { useTables, parId } from '../lib/donnees'
import { couleur, peut } from '../lib/statuts'
import { formatArgent, formatDateLongue } from '../lib/format'
import JobDrawer from '../components/JobDrawer'

export default function Termines() {
  const { role } = useAuth()
  const { projets, equipes, recharger, chargement } = useTables({
    projets: ['projets', { filtre: (q) => q.in('statut', ['Terminé', 'Facturé']), order: 'updated_at', asc: false }],
    equipes: ['equipes', { order: 'nom' }],
  })
  const [recherche, setRecherche] = useState('')
  const [ouvert, setOuvert] = useState(null)
  const eq = parId(equipes)
  const q = recherche.trim().toLowerCase()
  const liste = projets.filter((p) => !q || [p.numero, p.client_nom, p.adresse_travaux, p.jobber_job_id].filter(Boolean).some((t) => t.toLowerCase().includes(q)))
  const montants = peut.voirMontants(role)
  const total = liste.reduce((s, p) => s + Number(p.valeur_travaux || 0), 0)

  return (
    <section>
      <div className="barre-outils">
        <div>
          <h1>Jobs terminés et archivés</h1>
          <p className="sous-titre">{chargement ? 'Chargement…' : `${liste.length} job${liste.length > 1 ? 's' : ''}${montants && total ? ` · ${formatArgent(total)}` : ''}`}</p>
        </div>
        <div className="filtres">
          <input type="search" placeholder="Chercher un client, une adresse, un numéro" value={recherche} onChange={(e) => setRecherche(e.target.value)} aria-label="Chercher un job terminé" />
        </div>
      </div>
      {!chargement && liste.length === 0 ? (
        <p className="aucun-resultat">Aucun job terminé pour le moment.</p>
      ) : (
        <div className="defilement">
          <table className="liste liste-cliquable">
            <thead><tr><th>Job</th><th>Équipe</th><th>Fin prévue</th>{montants && <th className="num">Valeur</th>}<th>Statut</th></tr></thead>
            <tbody>
              {liste.map((p) => {
                const c = couleur(p.statut)
                return (
                  <tr key={p.id} onClick={() => setOuvert(p)}>
                    <td><strong>{p.client_nom}</strong><br /><small>{p.numero}{p.adresse_travaux ? ` · ${p.adresse_travaux}` : ''}</small></td>
                    <td>{eq[p.equipe_id]?.nom || p.chef_equipe || '—'}</td>
                    <td>{formatDateLongue(p.date_fin_prevue)}</td>
                    {montants && <td className="num">{formatArgent(p.valeur_travaux)}</td>}
                    <td><span className="pastille-statut" style={{ background: c.bg, color: c.fg }}>{p.statut}</span></td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
      {ouvert && (
        <JobDrawer job={ouvert} equipes={equipes} onFermer={() => setOuvert(null)}
          onEnregistre={() => { setOuvert(null); recharger() }}
          onSupprime={() => { setOuvert(null); recharger() }} />
      )}
    </section>
  )
}
