import { useEffect } from 'react'

export default function Modal({ titre, sousTitre, onFermer, children, pied, large = false }) {
  useEffect(() => {
    const touche = (e) => e.key === 'Escape' && onFermer()
    document.addEventListener('keydown', touche)
    return () => document.removeEventListener('keydown', touche)
  }, [onFermer])

  return (
    <div className="voile voile-centre" onMouseDown={(e) => e.target === e.currentTarget && onFermer()}>
      <div className={`modal ${large ? 'modal-large' : ''}`} role="dialog" aria-modal="true" aria-labelledby="titre-modal">
        <header className="tiroir-tete">
          <div>
            {sousTitre && <p className="tiroir-numero">{sousTitre}</p>}
            <h2 id="titre-modal">{titre}</h2>
          </div>
          <button type="button" className="btn-icone" onClick={onFermer} aria-label="Fermer">×</button>
        </header>
        <div className="modal-corps">{children}</div>
        {pied && <footer className="tiroir-pied">{pied}</footer>}
      </div>
    </div>
  )
}
