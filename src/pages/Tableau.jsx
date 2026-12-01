import { useCallback, useEffect, useMemo, useState } from 'react'
import { supabase } from '../lib/supabase'
import { useAuth } from '../lib/auth'
import { useToast } from '../lib/toast'
import { ETAPES, STATUTS_PROJET, STATUTS_VISITE, couleur, peut, peutModifierChamp } from '../lib/statuts'
import { estEnRetard, formatArgent, formatDate } from '../lib/format'
import StatusCell from '../components/StatusCell'
import JobDrawer from '../components/JobDrawer'

const trierJobs = (a, b) => {
  const da = a.date_debut_prevue || '9999'
  const db = b.date_debut_prevue || '9999'
  return da === db ? a.numero.localeCompare(b.numero) : da.localeCompare(db)
}

export default function Tableau() {
  const { role } = useAuth()
  const toast = useToast()
  const [jobs, setJobs] = useState([])
  const [equipes, setEquipes] = useState([])
  const [chargement, setChargement] = useState(true)
  const [erreur, setErreur] = useState(null)
  const [recherche, setRecherche] = useState('')
  const [filtreEquipe, setFiltreEquipe] = useState('')
  const [replis, setReplis] = useState({ Facturé: true })
  const [jobOuvert, setJobOuvert] = useState(null)

  const montants = peut.voirMontants(role)

  useEffect(() => {
    let actif = true
    ;(async () => {
      const [p, e] = await Promise.all([
        supabase.from('projets').select('*'),
        supabase.from('equipes').select('*').order('nom'),
      ])
      if (!actif) return
      if (p.error) setErreur(p.error.message)
      setJobs(p.data || [])
      setEquipes(e.data || [])
      setChargement(false)
    })()

    // Temps réel : les changements des collègues apparaissent sans recharger
    const canal = supabase
      .channel('tableau-projets')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'projets' }, (payload) => {
        setJobs((prev) => {
          if (payload.eventType === 'DELETE') return prev.filter((j) => j.id !== payload.old.id)
          const n = payload.new
          const i = prev.findIndex((j) => j.id === n.id)
          if (i === -1) return [...prev, n]
          const copie = [...prev]
          copie[i] = n
          return copie
        })
      })
      .subscribe()

    return () => {
      actif = false
      supabase.removeChannel(canal)
    }
  }, [])

  const nomEquipe = useMemo(() => Object.fromEntries(equipes.map((e) => [e.id, e.nom])), [equipes])

  const groupes = useMemo(() => {
    const q = recherche.trim().toLowerCase()
    const visibles = jobs.filter((j) => {
      if (filtreEquipe && j.equipe_id !== filtreEquipe) return false
      if (!q) return true
      return [j.numero, j.client_nom, j.adresse_travaux, j.chef_equipe, j.jobber_job_id]
        .filter(Boolean)
        .some((t) => t.toLowerCase().includes(q))
    })
    return STATUTS_PROJET.map((statut) => {
      const liste = visibles.filter((j) => j.statut === statut).sort(trierJobs)
      const total = liste.reduce((s, j) => s + (Number(j.valeur_travaux) || 0), 0)
      return { statut, liste, total }
    })
  }, [jobs, recherche, filtreEquipe])

  const majChamp = useCallback(
    async (job, champ, valeur) => {
      const avant = job[champ]
      setJobs((p) => p.map((j) => (j.id === job.id ? { ...j, [champ]: valeur } : j)))
      const { error } = await supabase.from('projets').update({ [champ]: valeur }).eq('id', job.id)
      if (error) {
        setJobs((p) => p.map((j) => (j.id === job.id ? { ...j, [champ]: avant } : j)))
        toast(`Modification refusée : ${error.message}`, 'erreur')
      }
    },
    [toast]
  )

  const surEnregistre = (data) => {
    setJobs((p) => (p.some((j) => j.id === data.id) ? p.map((j) => (j.id === data.id ? data : j)) : [...p, data]))
    setJobOuvert(null)
  }

  const nbColonnes = 9 + (montants ? 1 : 0)
  const totalJobs = jobs.length

  return (
    <section className="tableau">
      <div className="barre-outils">
        <div>
          <h1>Jobs en production</h1>
          <p className="sous-titre">
            {chargement ? 'Chargement…' : `${totalJobs} job${totalJobs > 1 ? 's' : ''} au total`}
          </p>
        </div>
        <div className="filtres">
          <input
            type="search"
            placeholder="Chercher un client, une adresse, un numéro"
            value={recherche}
            onChange={(e) => setRecherche(e.target.value)}
            aria-label="Chercher un job"
          />
          <select value={filtreEquipe} onChange={(e) => setFiltreEquipe(e.target.value)} aria-label="Filtrer par équipe">
            <option value="">Toutes les équipes</option>
            {equipes.map((e) => <option key={e.id} value={e.id}>{e.nom}</option>)}
          </select>
          {peut.creer(role) && (
            <button className="btn btn-primaire" onClick={() => setJobOuvert({})}>Nouveau job</button>
          )}
        </div>
      </div>

      {erreur && <p className="alerte">Impossible de charger les jobs : {erreur}</p>}

      {!chargement && totalJobs === 0 && !erreur && (
        <div className="vide">
          <h2>Aucun job pour l'instant</h2>
          <p>
            {peut.creer(role)
              ? "Crée ton premier job à la main. À l'étape suivante, les jobs de Jobber arriveront ici automatiquement."
              : 'Les jobs apparaîtront ici dès que ton gestionnaire les aura ajoutés.'}
          </p>
          {peut.creer(role) && <button className="btn btn-primaire" onClick={() => setJobOuvert({})}>Créer un job</button>}
        </div>
      )}

      {totalJobs > 0 && (
        <div className="defilement">
          <table className="grille">
            <colgroup>
              <col style={{ width: 260 }} />
              <col style={{ width: 140 }} />
              <col style={{ width: 92 }} />
              <col style={{ width: 92 }} />
              <col style={{ width: 112 }} />
              {ETAPES.map((e) => <col key={e.champ} style={{ width: 124 }} />)}
              {montants && <col style={{ width: 112 }} />}
            </colgroup>
            <thead>
              <tr>
                <th className="col-job">Job</th>
                <th>Équipe</th>
                <th>Début</th>
                <th>Fin</th>
                <th>Visite</th>
                {ETAPES.map((e) => <th key={e.champ}>{e.label}</th>)}
                {montants && <th className="num">Valeur</th>}
              </tr>
            </thead>
            {groupes.map(({ statut, liste, total }) => {
              if (liste.length === 0) return null
              const c = couleur(statut)
              const replie = replis[statut]
              return (
                <tbody key={statut} className="groupe">
                  <tr className="groupe-tete">
                    <th colSpan={nbColonnes} scope="rowgroup" style={{ '--groupe': c.bg }}>
                      <button
                        type="button"
                        className="groupe-bouton"
                        onClick={() => setReplis((r) => ({ ...r, [statut]: !r[statut] }))}
                        aria-expanded={!replie}
                      >
                        <span className={`chevron ${replie ? 'replie' : ''}`} aria-hidden="true">▾</span>
                        <span className="groupe-nom">{statut}</span>
                        <span className="groupe-compte">{liste.length}</span>
                        {montants && total > 0 && <span className="groupe-total">{formatArgent(total)}</span>}
                      </button>
                    </th>
                  </tr>
                  {!replie &&
                    liste.map((job) => (
                      <tr key={job.id} style={{ '--groupe': c.bg }}>
                        <td className="col-job">
                          <button type="button" className="job-nom" onClick={() => setJobOuvert(job)}>
                            <span className="job-client">{job.client_nom}</span>
                            <span className="job-meta">
                              {job.numero}
                              {job.adresse_travaux ? ` · ${job.adresse_travaux}` : ''}
                            </span>
                          </button>
                          <div className="job-statut">
                            <StatusCell
                              valeur={job.statut}
                              options={STATUTS_PROJET}
                              desactive={!peutModifierChamp(role, 'statut')}
                              onChange={(v) => majChamp(job, 'statut', v)}
                              libelle="Statut du job"
                            />
                          </div>
                        </td>
                        <td className="texte">{nomEquipe[job.equipe_id] || job.chef_equipe || '—'}</td>
                        <td className="texte">{formatDate(job.date_debut_prevue)}</td>
                        <td className={`texte ${estEnRetard(job) ? 'retard' : ''}`}>
                          {formatDate(job.date_fin_prevue)}
                        </td>
                        <td className="cellule-statut">
                          <StatusCell
                            valeur={job.statut_visite}
                            options={STATUTS_VISITE}
                            desactive={!peutModifierChamp(role, 'statut_visite')}
                            onChange={(v) => majChamp(job, 'statut_visite', v)}
                            libelle="Visite"
                          />
                        </td>
                        {ETAPES.map((e) => (
                          <td key={e.champ} className="cellule-statut">
                            <StatusCell
                              valeur={job[e.champ]}
                              options={e.options}
                              desactive={!peutModifierChamp(role, e.champ)}
                              onChange={(v) => majChamp(job, e.champ, v)}
                              libelle={e.label}
                            />
                          </td>
                        ))}
                        {montants && <td className="num">{formatArgent(job.valeur_travaux)}</td>}
                      </tr>
                    ))}
                </tbody>
              )
            })}
          </table>
          {groupes.every((g) => g.liste.length === 0) && (
            <p className="aucun-resultat">Aucun job ne correspond à ta recherche.</p>
          )}
        </div>
      )}

      {jobOuvert && (
        <JobDrawer
          job={jobOuvert}
          equipes={equipes}
          onFermer={() => setJobOuvert(null)}
          onEnregistre={surEnregistre}
          onSupprime={(id) => {
            setJobs((p) => p.filter((j) => j.id !== id))
            setJobOuvert(null)
          }}
        />
      )}
    </section>
  )
}
