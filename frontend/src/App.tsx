import { useEffect, useState } from 'react'
import { Route, Routes, useLocation } from 'react-router-dom'
import { RobotProvider } from './context/RobotContext'
import { NexusPetProvider } from './nexus/pet/NexusPetContext'
import NexusPetOverlay from './components/NexusPetOverlay'
import { nexusStore } from './nexus/context'
import Navbar from './components/Navbar'
import NexusAssistant from './components/NexusAssistant'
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

export default function App() {
  const { pathname } = useLocation()
  const [theme, setTheme] = useState<string>(() => localStorage.getItem('theme') ?? 'dark')
  const [online, setOnline] = useState<boolean | null>(null)

  useEffect(() => {
    nexusStore.setRoute(pathname)
  }, [pathname])

  useEffect(() => {
    if (online !== null) nexusStore.demoMode = !online
  }, [online])

  useEffect(() => {
    document.documentElement.dataset.theme = theme
    localStorage.setItem('theme', theme)
  }, [theme])

  useEffect(() => {
    const apiBase = import.meta.env.VITE_API_BASE_URL ?? 'http://127.0.0.1:8000/api'
    const ping = async () => {
      try {
        const ctrl = new AbortController()
        const timer = setTimeout(() => ctrl.abort(), 2200)
        const res = await fetch(`${apiBase}/health`, { signal: ctrl.signal })
        clearTimeout(timer)
        setOnline(res.ok)
      } catch {
        setOnline(false)
      }
    }
    ping()
    const t = setInterval(ping, 10000)
    return () => clearInterval(t)
  }, [])

  return (
    <RobotProvider>
      <NexusPetProvider>
      <div className="app-shell">
      <a className="skip" href="#main">Skip to content</a>

      <div className="ambient-bg" aria-hidden="true">
        <div className="orb orb-1" />
        <div className="orb orb-2" />
        <div className="grid-mesh" />
      </div>

      <Navbar
        online={online}
        theme={theme}
        onToggleTheme={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
      />

      <main id="main" className="app-main" tabIndex={-1}>
        <div key={pathname} className="page-enter">
          <Routes>
            <Route path="/" element={<Dashboard />} />
            <Route path="/processes" element={<Processes />} />
            <Route path="/fuzzy" element={<FuzzyConfig />} />
            <Route path="/run" element={<RunSim />} />
            <Route path="/ga" element={<GAOptimization />} />
            <Route path="/pso" element={<PSOOptimization />} />
            <Route path="/aco" element={<ACOOptimization />} />
            <Route path="/opt-compare" element={<OptimizeCompare />} />
            <Route path="/ann" element={<ANNPrediction />} />
            <Route path="/results/:id?" element={<Results />} />
            <Route path="/compare/:id?" element={<Comparison />} />
            <Route path="/learn" element={<Learn />} />
            <Route path="/history" element={<HistoryPage />} />
          </Routes>
        </div>
      </main>

      <NexusPetOverlay />
      <NexusAssistant />

      <footer className="app-footer">
        <div className="footer-inner">
          <span>AetherSched AI · AI312 Computational Intelligence (Fall 2026)</span>
          <span>Fuzzy Mamdani · GA · PSO · ACO · MLPRegressor ANN</span>
        </div>
      </footer>
      </div>
      </NexusPetProvider>
    </RobotProvider>
  )
}
