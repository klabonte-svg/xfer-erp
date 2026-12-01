const argent = new Intl.NumberFormat('fr-CA', { style: 'currency', currency: 'CAD', maximumFractionDigits: 0 })

export const formatArgent = (n) => (n === null || n === undefined || n === '' ? '—' : argent.format(Number(n)))

export const formatDate = (d) =>
  d ? new Date(`${d}T00:00:00`).toLocaleDateString('fr-CA', { day: 'numeric', month: 'short' }) : '—'

export const estEnRetard = (job) =>
  job.date_fin_prevue &&
  !['Terminé', 'Facturé'].includes(job.statut) &&
  new Date(`${job.date_fin_prevue}T23:59:59`) < new Date()
