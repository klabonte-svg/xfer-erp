import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { useToast } from '../lib/toast'
import { formatArgent, formatNombre } from '../lib/format'

const MOIS_FORGE = ['Avr', 'Mai', 'Juin', 'Juil', 'Août', 'Sep', 'Oct', 'Nov']
const MOIS_SOUDURE = ['Mars', 'Avr', 'Mai', 'Juin', 'Juil', 'Août', 'Sep', 'Oct', 'Nov', 'Déc']

function EntreeNombre({ valeur, onChange, large }) {
  return <input className={large ? 'entree-montant' : 'entree-qte'} type="number" step="any" value={valeur ?? ''} onChange={(e) => onChange(e.target.value === '' ? 0 : Number(e.target.value))} />
}

export default function Objectifs() {
  const toast = useToast()
  const [o, setO] = useState(null)
  const [modifie, setModifie] = useState(false)
  const [envoi, setEnvoi] = useState(false)

  useEffect(() => {
    supabase.from('objectifs').select('*').eq('id', 1).maybeSingle().then(({ data, error }) => {
      if (error) toast(error.message, 'erreur')
      setO(data)
    })
  }, [toast])

  if (!o) return <p className="aucun-resultat">Chargement…</p>

  const maj = (champ, valeur) => { setO((x) => ({ ...x, [champ]: valeur })); setModifie(true) }
  const majTableau = (champ, i, valeur) => { const t = [...(o[champ] || [])]; t[i] = valeur; maj(champ, t) }

  async function enregistrer() {
    setEnvoi(true)
    const { id, ...donnees } = o
    const { error } = await supabase.from('objectifs').update(donnees).eq('id', id)
    setEnvoi(false)
    if (error) return toast(error.message, 'erreur')
    setModifie(false)
    toast('Objectifs enregistrés.', 'succes')
  }

  // Fer forgé : juin et septembre comptent 5 semaines
  const forge = MOIS_FORGE.map((_, i) => {
    const mois = Number(o.ca_vise_forge || 0) * (Number(o.repartition_forge?.[i] || 0) / 100)
    const semaines = i === 2 || i === 5 ? 5 : 4
    const parSemaine = mois / semaines
    const prod = Number(o.prod_heure_forge?.[i] || 100)
    return { mois, parSemaine, heures: parSemaine / prod, gars: parSemaine / Number(o.heures_semaine_forge || 40) / prod }
  })
  const soudure = MOIS_SOUDURE.map((_, i) => {
    const mois = Number(o.ca_vise_soudure || 0) * (Number(o.repartition_soudure?.[i] || 0) / 100)
    return { mois, parSemaine: mois / 4 }
  })
  const cumul = (t) => t.reduce((acc, x, i) => [...acc, (acc[i - 1] || 0) + x.mois], [])
  const totalRep = (t) => (t || []).reduce((s, x) => s + Number(x || 0), 0)
  const prodMensuelleSoudure = Number(o.heures_semaine_soudure || 0) * Number(o.prod_heure_soudure || 0) * 4

  return (
    <>
      <div className="barre-outils">
        <p className="sous-titre">Répartition du chiffre d'affaires visé par mois, et équipe nécessaire pour l'atteindre.</p>
        <button className="btn btn-primaire" disabled={!modifie || envoi} onClick={enregistrer}>{envoi ? 'Enregistrement…' : 'Enregistrer les objectifs'}</button>
      </div>

      <div className="bloc carte">
        <h2>Fer forgé</h2>
        <div className="rangee rangee-3">
          <label className="champ"><span>CA visé ($)</span><EntreeNombre large valeur={o.ca_vise_forge} onChange={(v) => maj('ca_vise_forge', v)} /></label>
          <label className="champ"><span>Heures par semaine</span><EntreeNombre large valeur={o.heures_semaine_forge} onChange={(v) => maj('heures_semaine_forge', v)} /></label>
          <div className="champ"><span>Répartition totale</span><strong className={totalRep(o.repartition_forge) !== 100 ? 'texte-alerte' : ''}>{formatNombre(totalRep(o.repartition_forge))} %</strong></div>
        </div>
        <div className="defilement">
          <table className="liste table-objectifs">
            <thead><tr><th></th>{MOIS_FORGE.map((m) => <th key={m} className="centre">{m}</th>)}</tr></thead>
            <tbody>
              <tr><td>Répartition (%)</td>{MOIS_FORGE.map((m, i) => <td key={m} className="centre"><EntreeNombre valeur={o.repartition_forge?.[i]} onChange={(v) => majTableau('repartition_forge', i, v)} /></td>)}</tr>
              <tr><td>Production à l'heure ($)</td>{MOIS_FORGE.map((m, i) => <td key={m} className="centre"><EntreeNombre valeur={o.prod_heure_forge?.[i]} onChange={(v) => majTableau('prod_heure_forge', i, v)} /></td>)}</tr>
              <tr><td>Total par mois</td>{forge.map((r, i) => <td key={i} className="centre">{formatArgent(r.mois)}</td>)}</tr>
              <tr><td>Total par semaine</td>{forge.map((r, i) => <td key={i} className="centre">{formatArgent(r.parSemaine)}</td>)}</tr>
              <tr><td>Heures payantes / semaine</td>{forge.map((r, i) => <td key={i} className="centre">{Math.round(r.heures)}</td>)}</tr>
              <tr><td>Nombre de gars / semaine</td>{forge.map((r, i) => <td key={i} className="centre">{r.gars.toFixed(1)}</td>)}</tr>
              <tr className="ligne-total"><td>Cumulatif</td>{cumul(forge).map((c, i) => <td key={i} className="centre">{formatArgent(c)}</td>)}</tr>
            </tbody>
          </table>
        </div>
      </div>

      <div className="bloc carte">
        <h2>Soudure</h2>
        <div className="rangee rangee-3">
          <label className="champ"><span>CA visé ($)</span><EntreeNombre large valeur={o.ca_vise_soudure} onChange={(v) => maj('ca_vise_soudure', v)} /></label>
          <label className="champ"><span>Heures par semaine</span><EntreeNombre large valeur={o.heures_semaine_soudure} onChange={(v) => maj('heures_semaine_soudure', v)} /></label>
          <label className="champ"><span>Production à l'heure ($)</span><EntreeNombre large valeur={o.prod_heure_soudure} onChange={(v) => maj('prod_heure_soudure', v)} /></label>
        </div>
        <p className="sous-titre">Capacité mensuelle : {formatArgent(prodMensuelleSoudure)} · {(Number(o.heures_semaine_soudure || 0) / 38).toFixed(1)} soudeur(s) à 38 h · répartition totale <span className={totalRep(o.repartition_soudure) !== 100 ? 'texte-alerte' : ''}>{formatNombre(totalRep(o.repartition_soudure))} %</span></p>
        <div className="defilement">
          <table className="liste table-objectifs">
            <thead><tr><th></th>{MOIS_SOUDURE.map((m) => <th key={m} className="centre">{m}</th>)}</tr></thead>
            <tbody>
              <tr><td>Répartition (%)</td>{MOIS_SOUDURE.map((m, i) => <td key={m} className="centre"><EntreeNombre valeur={o.repartition_soudure?.[i]} onChange={(v) => majTableau('repartition_soudure', i, v)} /></td>)}</tr>
              <tr><td>Total par mois</td>{soudure.map((r, i) => <td key={i} className={`centre ${r.mois > prodMensuelleSoudure ? 'texte-alerte' : ''}`}>{formatArgent(r.mois)}</td>)}</tr>
              <tr><td>Total par semaine</td>{soudure.map((r, i) => <td key={i} className="centre">{formatArgent(r.parSemaine)}</td>)}</tr>
              <tr className="ligne-total"><td>Cumulatif</td>{cumul(soudure).map((c, i) => <td key={i} className="centre">{formatArgent(c)}</td>)}</tr>
            </tbody>
          </table>
        </div>
        <p className="sous-titre">Un mois en rouge dépasse la capacité mensuelle de l'équipe de soudure.</p>
      </div>
    </>
  )
}
