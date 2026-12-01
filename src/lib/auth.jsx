import { createContext, useCallback, useContext, useEffect, useState } from 'react'
import { supabase, typeLien } from './supabase'

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [session, setSession] = useState(null)
  const [profil, setProfil] = useState(null)
  const [chargement, setChargement] = useState(true)
  const [doitChoisirMotDePasse, setDoitChoisirMotDePasse] = useState(
    typeLien === 'invite' || typeLien === 'recovery'
  )

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session)
      if (!data.session) setChargement(false)
    })
    const { data: abonnement } = supabase.auth.onAuthStateChange((evenement, nouvelleSession) => {
      if (evenement === 'PASSWORD_RECOVERY') setDoitChoisirMotDePasse(true)
      setSession(nouvelleSession)
      if (!nouvelleSession) {
        setProfil(null)
        setChargement(false)
      }
    })
    return () => abonnement.subscription.unsubscribe()
  }, [])

  const userId = session?.user?.id

  const chargerProfil = useCallback(async () => {
    if (!userId) return
    const { data } = await supabase.from('profiles').select('*').eq('id', userId).maybeSingle()
    setProfil(data)
    setChargement(false)
  }, [userId])

  useEffect(() => {
    chargerProfil()
  }, [chargerProfil])

  const valeur = {
    session,
    profil,
    role: profil?.role,
    chargement,
    rechargerProfil: chargerProfil,
    doitChoisirMotDePasse,
    motDePasseChoisi: () => setDoitChoisirMotDePasse(false),
    deconnexion: () => supabase.auth.signOut(),
  }

  return <AuthContext.Provider value={valeur}>{children}</AuthContext.Provider>
}

export const useAuth = () => useContext(AuthContext)
