export const STATUTS_PROJET = ['À planifier', 'Prêt', 'En production', 'Pause', 'Terminé', 'Facturé']

export const ETAPES = [
  { champ: 'etp_lavage',   label: 'Lavage',   options: ['Non commencé', 'En cours', 'Terminé'] },
  { champ: 'etp_soudure',  label: 'Soudure',  options: ['Non commencé', 'En cours', 'Terminé'] },
  { champ: 'etp_peinture', label: 'Peinture', options: ['À commander', 'En cours', 'Terminé'] },
  { champ: 'etp_outils',   label: 'Outils',   options: ['À planifier', 'En cours', 'Terminé'] },
]

export const STATUTS_VISITE = ['À faire', 'Faite']

const GRIS   = { bg: '#DDE1E6', fg: '#38424A' }
const ARDOISE = { bg: '#6B7686', fg: '#FFFFFF' }
const BLEU   = { bg: '#2F6E9E', fg: '#FFFFFF' }
const AMBRE  = { bg: '#F0B44C', fg: '#3D2A04' }
const ROUGE  = { bg: '#B23B33', fg: '#FFFFFF' }
const VERT   = { bg: '#2A7D55', fg: '#FFFFFF' }
const MAUVE  = { bg: '#574796', fg: '#FFFFFF' }

const COULEURS = {
  'À planifier': ARDOISE,
  'Prêt': BLEU,
  'En production': AMBRE,
  'Pause': ROUGE,
  'Terminé': VERT,
  'Facturé': MAUVE,
  'Non commencé': GRIS,
  'En cours': AMBRE,
  'À commander': ROUGE,
  'À faire': GRIS,
  'Faite': VERT,
}

export const couleur = (statut) => COULEURS[statut] || GRIS

export const ROLES = { admin: 'Admin', representant: 'Représentant', peintre: 'Peintre' }

// Ce que chaque rôle peut faire dans l'interface.
// (La base de données applique les mêmes règles : voir supabase/schema.sql)
export const CHAMPS_PEINTRE = ['etp_lavage', 'etp_soudure', 'etp_peinture', 'etp_outils', 'notes']

export const peut = {
  creer:        (r) => r === 'admin' || r === 'representant',
  toutModifier: (r) => r === 'admin' || r === 'representant',
  voirMontants: (r) => r === 'admin' || r === 'representant',
  supprimer:    (r) => r === 'admin',
  gererAcces:   (r) => r === 'admin',
}

export const peutModifierChamp = (role, champ) =>
  peut.toutModifier(role) || CHAMPS_PEINTRE.includes(champ)
