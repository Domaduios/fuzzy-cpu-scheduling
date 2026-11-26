import { createContext, useCallback, useContext, useState, type ReactNode } from 'react'
import { AlertTriangle, CheckCircle2, Inbox, Loader2 } from 'lucide-react'

type Toast = { id: number; kind: 'ok' | 'err'; text: string }
const ToastCtx = createContext<(kind: 'ok' | 'err', text: string) => void>(() => {})
export const useToast = () => useContext(ToastCtx)

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<Toast[]>([])
  const push = useCallback((kind: 'ok' | 'err', text: string) => {
    const id = Date.now() + Math.random()
    setItems(i => [...i, { id, kind, text }])
    setTimeout(() => setItems(i => i.filter(t => t.id !== id)), 4500)
  }, [])
  return (
    <ToastCtx.Provider value={push}>
      {children}
      <div className="toasts" role="status" aria-live="polite">
        {items.map(t => <div key={t.id} className={`toast ${t.kind}`}>{t.kind === 'ok' ? <CheckCircle2 size={16} /> : <AlertTriangle size={16} />} {t.text}</div>)}
      </div>
    </ToastCtx.Provider>
  )
}

export const Loading = ({ text = 'Loading…' }: { text?: string }) => <div className="center muted"><Loader2 className="spin" size={18} /> {text}</div>
export const ErrorBox = ({ error, retry }: { error: string; retry?: () => void }) => (
  <div className="alert err" role="alert"><AlertTriangle size={18} /> <span>{error}</span>{retry && <button className="btn sm" onClick={retry}>Retry</button>}</div>)
export const Empty = ({ text, children }: { text: string; children?: ReactNode }) => <div className="empty"><Inbox size={28} /><p>{text}</p>{children}</div>
export const Card = ({ title, children, right }: { title?: string; children: ReactNode; right?: ReactNode }) => (
  <section className="card">{(title || right) && <header className="card-h"><h3>{title}</h3>{right}</header>}{children}</section>)
export const Stat = ({ label, value, sub }: { label: string; value: ReactNode; sub?: string }) => (
  <div className="stat"><span className="stat-l">{label}</span><span className="stat-v">{value}</span>{sub && <span className="muted small">{sub}</span>}</div>)
export const PageHead = ({ title, sub, children }: { title: string; sub?: string; children?: ReactNode }) => (
  <div className="page-h"><div><h1>{title}</h1>{sub && <p className="muted">{sub}</p>}</div><div className="row">{children}</div></div>)
export const fmt = (n: number | null | undefined, d = 2) => (n == null ? '—' : Number(n.toFixed(d)).toString())
