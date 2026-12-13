import { useEffect, useRef, useState } from 'react'
import { NavLink, useLocation } from 'react-router-dom'
import {
  BarChart3,
  BookOpen,
  Brain,
  Bug,
  ChevronDown,
  Cpu,
  Dna,
  GitCompare,
  History,
  LayoutDashboard,
  ListChecks,
  Menu,
  Moon,
  Play,
  Sparkles,
  Sun,
  Table2,
  X,
} from 'lucide-react'

interface NavbarProps {
  online: boolean | null
  theme: string
  onToggleTheme: () => void
}

const GROUPS = [
  {
    label: 'Schedulers',
    paths: ['/fuzzy', '/run', '/results', '/compare'],
    items: [
      { to: '/fuzzy', label: 'Fuzzy Mamdani System', icon: Cpu },
      { to: '/run', label: 'Run Simulation', icon: Play },
      { to: '/results', label: 'Simulation Results', icon: ListChecks },
      { to: '/compare', label: 'Baseline Comparison', icon: GitCompare },
    ],
  },
  {
    label: 'Optimization',
    paths: ['/ga', '/pso', '/aco', '/opt-compare'],
    items: [
      { to: '/ga', label: 'Genetic Algorithm (GA)', icon: Dna },
      { to: '/pso', label: 'Particle Swarm (PSO)', icon: Sparkles },
      { to: '/aco', label: 'Ant Colony (ACO)', icon: Bug },
      { to: '/opt-compare', label: 'GA vs PSO vs ACO', icon: BarChart3 },
    ],
  },
  {
    label: 'Resources',
    paths: ['/learn', '/history'],
    items: [
      { to: '/learn', label: 'Learn Fuzzy Logic', icon: BookOpen },
      { to: '/history', label: 'History & Reports', icon: History },
    ],
  },
]

export default function Navbar({ online, theme, onToggleTheme }: NavbarProps) {
  const { pathname } = useLocation()
  const [openMenu, setOpenMenu] = useState<string | null>(null)
  const [mobileOpen, setMobileOpen] = useState(false)
  const navRef = useRef<HTMLElement>(null)

  useEffect(() => {
    setOpenMenu(null)
    setMobileOpen(false)
  }, [pathname])

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (navRef.current && !navRef.current.contains(e.target as Node)) {
        setOpenMenu(null)
      }
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpenMenu(null)
        setMobileOpen(false)
      }
    }
    document.addEventListener('mousedown', onDocClick)
    window.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDocClick)
      window.removeEventListener('keydown', onKey)
    }
  }, [])

  return (
    <header className="topnav-wrap" ref={navRef}>
      <div className="topnav-inner">
        <NavLink to="/" className="brand-logo" aria-label="AetherSched AI Home">
          <span className="brand-orb" aria-hidden="true">
            <Cpu size={17} />
          </span>
          <span className="brand-text">
            <strong>AetherSched</strong>
            <span>AI312 · Intelligent CPU</span>
          </span>
        </NavLink>

        <nav className="topnav-links" aria-label="Primary navigation">
          <NavLink to="/" end className={({ isActive }) => `nav-pill ${isActive ? 'active' : ''}`}>
            <LayoutDashboard size={15} /> Overview
          </NavLink>

          <NavLink to="/processes" className={({ isActive }) => `nav-pill ${isActive ? 'active' : ''}`}>
            <Table2 size={15} /> Processes
          </NavLink>

          {GROUPS.map((g) => {
            const groupActive = g.paths.some((p) => pathname === p || pathname.startsWith(`${p}/`))
            const isOpen = openMenu === g.label
            return (
              <div key={g.label} className="nav-drop">
                <button
                  type="button"
                  className={`nav-pill ${groupActive ? 'active' : ''}`}
                  aria-expanded={isOpen}
                  onClick={() => setOpenMenu(isOpen ? null : g.label)}
                >
                  {g.label} <ChevronDown size={14} className={isOpen ? 'rot' : ''} />
                </button>
                {isOpen && (
                  <div className="drop-panel" role="menu">
                    {g.items.map(({ to, label, icon: Icon }) => (
                      <NavLink
                        key={to}
                        to={to}
                        role="menuitem"
                        className={({ isActive }) => `drop-item ${isActive ? 'active' : ''}`}
                      >
                        <Icon size={15} />
                        <span>{label}</span>
                      </NavLink>
                    ))}
                  </div>
                )}
              </div>
            )
          })}

          <NavLink to="/ann" className={({ isActive }) => `nav-pill nav-ann ${isActive ? 'active' : ''}`}>
            <Brain size={15} /> ANN Neural
          </NavLink>
        </nav>

        <div className="topnav-right">
          <div className="status-chip" role="status" title="Backend API connection status">
            <span className={`dot ${online === null ? '' : online ? 'on' : 'off'}`} aria-hidden="true" />
            <span className="status-label">{online === null ? 'Checking…' : online ? 'API Online' : 'Demo Mode'}</span>
          </div>

          <button
            type="button"
            className="btn icon"
            aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
            onClick={onToggleTheme}
          >
            {theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
          </button>

          <button
            type="button"
            className="btn icon mobile-toggle"
            aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileOpen}
            onClick={() => setMobileOpen((v) => !v)}
          >
            {mobileOpen ? <X size={18} /> : <Menu size={18} />}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <div className="mobile-drawer" role="navigation" aria-label="Mobile navigation">
          <div className="mobile-grid">
            <NavLink to="/" end className="m-link"><LayoutDashboard size={15} /> Overview</NavLink>
            <NavLink to="/processes" className="m-link"><Table2 size={15} /> Processes</NavLink>
            <NavLink to="/ann" className="m-link m-ann"><Brain size={15} /> ANN Prediction</NavLink>
            {GROUPS.flatMap((g) => g.items).map(({ to, label, icon: Icon }) => (
              <NavLink key={to} to={to} className="m-link">
                <Icon size={15} /> {label}
              </NavLink>
            ))}
          </div>
        </div>
      )}
    </header>
  )
}
