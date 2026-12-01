import { useState } from 'react'
import Onglets from '../components/Onglets'
import Rentabilite from './Rentabilite'
import EtatResultats from './EtatResultats'
import Objectifs from './Objectifs'

export default function Finances() {
  const [onglet, setOnglet] = useState('rentabilite')
  return (
    <section>
      <div className="barre-outils">
        <div>
          <h1>Finances</h1>
          <p className="sous-titre">Visible par les admins seulement.</p>
        </div>
      </div>
      <Onglets
        actif={onglet}
        onChange={setOnglet}
        onglets={[
          { id: 'rentabilite', libelle: 'Rentabilité par job' },
          { id: 'etat', libelle: 'État des résultats' },
          { id: 'objectifs', libelle: 'Objectifs de production' },
        ]}
      />
      {onglet === 'rentabilite' && <Rentabilite />}
      {onglet === 'etat' && <EtatResultats />}
      {onglet === 'objectifs' && <Objectifs />}
    </section>
  )
}
