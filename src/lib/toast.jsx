import { createContext, useCallback, useContext, useState } from 'react'

const ToastContext = createContext(() => {})

export function ToastProvider({ children }) {
  const [messages, setMessages] = useState([])

  const afficher = useCallback((texte, type = 'info') => {
    const id = Math.random().toString(36).slice(2)
    setMessages((m) => [...m, { id, texte, type }])
    setTimeout(() => setMessages((m) => m.filter((x) => x.id !== id)), 5000)
  }, [])

  return (
    <ToastContext.Provider value={afficher}>
      {children}
      <div className="toasts" role="status" aria-live="polite">
        {messages.map((m) => (
          <div key={m.id} className={`toast toast-${m.type}`}>{m.texte}</div>
        ))}
      </div>
    </ToastContext.Provider>
  )
}

export const useToast = () => useContext(ToastContext)
