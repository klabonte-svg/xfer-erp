import { createClient } from '@supabase/supabase-js'

// Lu AVANT la création du client : Supabase efface ensuite ces infos de l'URL.
// type = 'invite' (premier accès d'un employé) ou 'recovery' (mot de passe oublié)
const paramsLien = new URLSearchParams(window.location.hash.replace(/^#/, ''))
export const typeLien = paramsLien.get('type')

const url = import.meta.env.VITE_SUPABASE_URL
const cle = import.meta.env.VITE_SUPABASE_ANON_KEY

export const supabaseConfigure = Boolean(url && cle)

export const supabase = supabaseConfigure
  ? createClient(url, cle, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
    })
  : null
