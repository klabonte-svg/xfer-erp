const argent = new Intl.NumberFormat('fr-CA', { style: 'currency', currency: 'CAD', maximumFractionDigits: 0 })
const argentPrecis = new Intl.NumberFormat('fr-CA', { style: 'currency', currency: 'CAD' })
const nombre = new Intl.NumberFormat('fr-CA', { maximumFractionDigits: 2 })

export const formatArgent = (n) => (n === null || n === undefined || n === '' ? '—' : argent.format(Number(n)))
export const formatArgentPrecis = (n) => (n === null || n === undefined || n === '' ? '—' : argentPrecis.format(Number(n)))
export const formatNombre = (n) => (n === null || n === undefined || n === '' ? '—' : nombre.format(Number(n)))
export const formatPct = (n) => (Number.isFinite(n) ? `${n.toFixed(1)} %` : '—')

export const formatDate = (d) =>
  d ? new Date(`${d}T00:00:00`).toLocaleDateString('fr-CA', { day: 'numeric', month: 'short' }) : '—'

export const formatDateLongue = (d) =>
  d ? new Date(`${d}T00:00:00`).toLocaleDateString('fr-CA', { day: 'numeric', month: 'short', year: 'numeric' }) : '—'

export const aujourdhui = () => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

// « semaine du 6 oct » (semaine commençant le lundi)
export const semaineDe = (d) => {
  if (!d) return '—'
  const date = new Date(`${d}T00:00:00`)
  const decalage = (date.getDay() + 6) % 7
  date.setDate(date.getDate() - decalage)
  return `semaine du ${date.toLocaleDateString('fr-CA', { day: 'numeric', month: 'short' })}`
}

export const estEnRetard = (job) =>
  job.date_fin_prevue &&
  !['Terminé', 'Facturé'].includes(job.statut) &&
  new Date(`${job.date_fin_prevue}T23:59:59`) < new Date()

export const nomArticleMetal = (m) =>
  m.nom_produit || [m.type_metal, m.dimension, m.epaisseur && `ép. ${m.epaisseur}`].filter(Boolean).join(' ') || m.sku || 'Article'

export const estUnLien = (texte) => typeof texte === 'string' && /^https?:\/\//i.test(texte)
