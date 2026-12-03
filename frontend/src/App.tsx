import { useEffect, useState } from 'react'
import { NavLink, Route, Routes } from 'react-router-dom'
import { BarChart3, BookOpen, Brain, Bug, Cpu, Dna, GitCompare, History, LayoutDashboard, ListChecks, Moon, Play, Sparkles, Sun, Table2, Menu } from 'lucide-react'
import { api } from './services/api'
import Dashboard from './pages/Dashboard'
import Processes from './pages/Processes'
import FuzzyConfig from './pages/FuzzyConfig'
import RunSim from './pages/RunSim'
import Results from './pages/Results'
import Comparison from './pages/Comparison'
import GAOptimization from './pages/GAOptimization'
import PSOOptimization from './pages/PSOOptimization'
import ACOOptimization from './pages/ACOOptimization'
import OptimizeCompare from './pages/OptimizeCompare'
import ANNPrediction from './pages/ANNPrediction'
import Learn from './pages/Learn'
import HistoryPage from './pages/History'

const nav = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard }, { to: '/processes', label: 'Processes', icon: Table2 },
  { to: '/fuzzy', label: 'Fuzzy System', icon: Cpu }, { to: '/run', label: 'Run Simulation', icon: Play },
  { to: '/ga', label: 'GA Optimization', icon: Dna },
  { to: '/pso', label: 'PSO Optimization', icon: Sparkles },
  { to: '/aco', label: 'ACO Optimization', icon: Bug },
  { to: '/opt-compare', label: 'GA vs PSO vs ACO', icon: BarChart3 },
  { to: '/ann', label: 'ANN Prediction', icon: Brain },
  { to: '/results', label: 'Results', icon: ListChecks }, { to: '/compare', label: 'Comparison', icon: GitCompare },
  { to: '/learn', label: 'Learn Fuzzy Logic', icon: BookOpen }, { to: '/history', label: 'History & Reports', icon: History },
]

export default function App() {
  const [theme, setTheme] = useState<string>(() => localStorage.getItem('theme') ?? 'light')
  const [online, setOnline] = useState<boolean | null>(null)
  const [open, setOpen] = useState(false)
  useEffect(() => { const k = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false); window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k) }, [])
  useEffect(() => { document.documentElement.dataset.theme = theme; localStorage.setItem('theme', theme) }, [theme])
  useEffect(() => { const ping = () => api.health().then(() => setOnline(true)).catch(() => setOnline(false)); ping(); const t = setInterval(ping, 10000); return () => clearInterval(t) }, [])
  return (
    <div className="shell">
      <a className="skip" href="#main">Skip to content</a>
      <div className={`scrim ${open ? 'show' : ''}`} onClick={() => setOpen(false)} aria-hidden="true" />
      <aside className={`side ${open ? 'open' : ''}`}>
        <div className="brand"><Cpu size={22} /><span>FuzzySched</span></div>
        <nav aria-label="Main">{nav.map(n => <NavLink key={n.to} to={n.to} end={n.to === '/'} onClick={() => setOpen(false)}><n.icon size={17} />{n.label}</NavLink>)}</nav>
        <p className="side-foot small">AI312 · Fuzzy Systems<br />Mini Project 7</p>
      </aside>
      <div className="main">
        <header className="top">
          <button className="btn icon menu-btn" aria-label="Open navigation menu" aria-expanded={open} onClick={() => setOpen(o => !o)}><Menu size={18} /></button>
          <span className={`dot ${online === null ? '' : online ? 'on' : 'off'}`} aria-hidden="true" />
          <span className="small muted" role="status">{online === null ? 'Checking backend…' : online ? 'Backend connected' : 'Backend offline'}</span>
          <span className="grow" />
          <button className="btn icon" aria-label={theme === 'light' ? 'Switch to dark theme' : 'Switch to light theme'} onClick={() => setTheme(t => (t === 'light' ? 'dark' : 'light'))}>{theme === 'light' ? <Moon size={17} /> : <Sun size={17} />}</button>
        </header>
        <main id="main" className="content" tabIndex={-1}>
          <Routes>
            <Route path="/" element={<Dashboard />} /><Route path="/processes" element={<Processes />} />
            <Route path="/fuzzy" element={<FuzzyConfig />} /><Route path="/run" element={<RunSim />} />
            <Route path="/ga" element={<GAOptimization />} />
            <Route path="/pso" element={<PSOOptimization />} />
            <Route path="/aco" element={<ACOOptimization />} />
            <Route path="/opt-compare" element={<OptimizeCompare />} />
            <Route path="/ann" element={<ANNPrediction />} />
            <Route path="/results/:id?" element={<Results />} /><Route path="/compare/:id?" element={<Comparison />} />
            <Route path="/learn" element={<Learn />} /><Route path="/history" element={<HistoryPage />} />
          </Routes>
        </main>
      </div>
    </div>
  )
}
