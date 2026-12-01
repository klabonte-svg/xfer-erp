import { useEffect, useRef, useState } from 'react'
import { couleur } from '../lib/statuts'

// Cellule de statut colorée, façon Monday : un clic ouvre la liste des choix.
export default function StatusCell({ valeur, options, onChange, desactive = false, libelle }) {
  const [position, setPosition] = useState(null)
  const bouton = useRef(null)
  const menu = useRef(null)
  const ouvert = position !== null
  const c = couleur(valeur)

  useEffect(() => {
    if (!ouvert) return
    const fermer = (e) => {
      if (menu.current?.contains(e.target) || bouton.current?.contains(e.target)) return
      setPosition(null)
    }
    const touche = (e) => e.key === 'Escape' && setPosition(null)
    const defile = () => setPosition(null)
    document.addEventListener('mousedown', fermer)
    document.addEventListener('keydown', touche)
    window.addEventListener('scroll', defile, true)
    window.addEventListener('resize', defile)
    return () => {
      document.removeEventListener('mousedown', fermer)
      document.removeEventListener('keydown', touche)
      window.removeEventListener('scroll', defile, true)
      window.removeEventListener('resize', defile)
    }
  }, [ouvert])

  const basculer = () => {
    if (ouvert) return setPosition(null)
    const r = bouton.current.getBoundingClientRect()
    const hauteurMenu = options.length * 40 + 12
    const enHaut = r.bottom + hauteurMenu > window.innerHeight - 8
    setPosition({
      left: Math.min(r.left, window.innerWidth - Math.max(r.width, 160) - 8),
      top: enHaut ? r.top - hauteurMenu - 4 : r.bottom + 4,
      width: Math.max(r.width, 160),
    })
  }

  return (
    <>
      <button
        ref={bouton}
        type="button"
        className="statut"
        style={{ background: c.bg, color: c.fg }}
        disabled={desactive}
        onClick={basculer}
        aria-haspopup="listbox"
        aria-expanded={ouvert}
        aria-label={libelle ? `${libelle} : ${valeur}` : undefined}
      >
        {valeur || '—'}
      </button>
      {ouvert && (
        <ul ref={menu} className="statut-menu" role="listbox" style={{ ...position, position: 'fixed' }}>
          {options.map((o) => {
            const k = couleur(o)
            return (
              <li key={o}>
                <button
                  type="button"
                  role="option"
                  aria-selected={o === valeur}
                  style={{ background: k.bg, color: k.fg }}
                  onClick={() => {
                    setPosition(null)
                    if (o !== valeur) onChange(o)
                  }}
                >
                  {o}
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </>
  )
}
