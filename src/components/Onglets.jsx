export default function Onglets({ onglets, actif, onChange }) {
  return (
    <div className="onglets" role="tablist">
      {onglets.map((o) => (
        <button
          key={o.id}
          type="button"
          role="tab"
          aria-selected={actif === o.id}
          className={actif === o.id ? 'actif' : ''}
          onClick={() => onChange(o.id)}
        >
          {o.libelle}
          {o.compte !== undefined && <span className="onglet-compte">{o.compte}</span>}
        </button>
      ))}
    </div>
  )
}
