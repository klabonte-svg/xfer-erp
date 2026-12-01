import { useCallback, useEffect, useState } from 'react'
import { supabase } from './supabase'

// Charge toutes les lignes d'une table (ou d'une requête personnalisée)
export async function lire(table, { select = '*', order = 'created_at', asc = true, filtre } = {}) {
  let requete = supabase.from(table).select(select)
  if (filtre) requete = filtre(requete)
  if (order) requete = requete.order(order, { ascending: asc })
  const { data, error } = await requete
  if (error) throw error
  return data || []
}

// Hook : charge plusieurs tables en parallèle et permet de recharger
export function useTables(definitions, deps = []) {
  const [donnees, setDonnees] = useState(() => Object.fromEntries(Object.keys(definitions).map((k) => [k, []])))
  const [chargement, setChargement] = useState(true)
  const [erreur, setErreur] = useState(null)

  const recharger = useCallback(async () => {
    try {
      const cles = Object.keys(definitions)
      const resultats = await Promise.all(cles.map((k) => lire(...[].concat(definitions[k]))))
      setDonnees(Object.fromEntries(cles.map((k, i) => [k, resultats[i]])))
      setErreur(null)
    } catch (e) {
      setErreur(e.message)
    } finally {
      setChargement(false)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps)

  useEffect(() => {
    recharger()
  }, [recharger])

  return { ...donnees, chargement, erreur, recharger, setDonnees }
}

// Transforme les valeurs d'un formulaire en valeurs pour la base (vide → null, nombres)
export function nettoyer(valeurs, champsNumeriques = []) {
  const sortie = {}
  for (const [k, v] of Object.entries(valeurs)) {
    if (v === '' || v === undefined) sortie[k] = null
    else if (champsNumeriques.includes(k)) sortie[k] = Number(v)
    else sortie[k] = typeof v === 'string' ? v.trim() : v
  }
  return sortie
}

export const parId = (liste) => Object.fromEntries((liste || []).map((x) => [x.id, x]))
