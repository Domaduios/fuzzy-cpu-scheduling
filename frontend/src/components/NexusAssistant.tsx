import { useEffect, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { HelpCircle, MessageSquare, Settings, Sparkles, Volume2, VolumeX, X } from 'lucide-react'
import { useRobot } from '../context/RobotContext'
import AIRobot from './AIRobot'

interface QA {
  q: string
  a: string
}

interface PageContext {
  title: string
  greeting: string
  tip: string
  qas: QA[]
}

const CONTEXTS: Array<{ match: (p: string) => boolean; ctx: PageContext }> = [
  {
    match: (p) => p === '/',
    ctx: {
      title: 'AetherSched AI Overview',
      greeting: 'Welcome! I am NEXUS-7. Ask me about our Optimization Phase or ANN Phase.',
      tip: 'Use the top navigation to switch between Classical/Fuzzy schedulers, GA/PSO/ACO optimizers, and the ANN laboratory.',
      qas: [
        { q: 'What are the two project phases?', a: 'Phase 1 optimizes discrete CPU process dispatch order (FCFS, Priority, Fuzzy, GA, PSO, ACO). Phase 2 trains an MLPRegressor ANN to predict CPU user-mode utilization (%) from OS kernel counters.' },
        { q: 'Which optimizer achieved the lowest waiting time?', a: 'Both GA and Random-Key PSO reached 30.4167 avg waiting time across 10 seeds (-15.1% vs Mamdani Fuzzy at 35.8333).' },
        { q: 'How accurate is the ANN model?', a: 'On 1,639 unseen test samples from Delve cpu_act (OpenML #197), it achieved R² = 0.9758, RMSE = 2.69%, and MAE = 1.95%.' },
      ],
    },
  },
  {
    match: (p) => p.startsWith('/ga'),
    ctx: {
      title: 'Genetic Algorithm Guide',
      greeting: 'Exploring GA! Each chromosome is a valid permutation of all process IDs.',
      tip: 'Order Crossover (OX1) preserves a parent slice and fills remaining PIDs circularly so no process is duplicated or omitted.',
      qas: [
        { q: 'What is a chromosome and gene here?', a: 'A chromosome is a complete permutation of process IDs (priority order), and each gene is a single PID.' },
        { q: 'How is fitness computed?', a: 'We minimize Average Waiting Time f(x) and map it to F(x) = 1 / (1 + f(x)) in (0, 1], so lower waiting time gives higher fitness.' },
        { q: 'Why use Tournament Selection + Elitism?', a: 'Tournament selection (k=3) balances selection pressure and diversity, while Elitism (E=2) guarantees the best schedule is never lost.' },
      ],
    },
  },
  {
    match: (p) => p.startsWith('/pso'),
    ctx: {
      title: 'Particle Swarm (PSO) Guide',
      greeting: 'In PSO, each particle flies through [0, 1]^n using Random-Key encoding!',
      tip: 'Sorting continuous position keys x[i][d] via argsort maps any real-valued particle position to a guaranteed valid process permutation.',
      qas: [
        { q: 'What are Personal Best and Global Best?', a: 'p_best is the best key vector a particle has visited; g_best is the best solution found across the entire swarm.' },
        { q: 'How does velocity update work?', a: 'v(t+1) = w*v(t) + c1*r1*(p_best - x) + c2*r2*(g_best - x), combining inertia, cognitive pull, and social pull.' },
      ],
    },
  },
  {
    match: (p) => p.startsWith('/aco'),
    ctx: {
      title: 'Ant Colony (ACO) Guide',
      greeting: 'ACO ants build schedules step-by-step using pheromones and burst heuristics.',
      tip: 'Heuristic desirability eta_j = 1 / max(1, burst + 0.25*arrival) guides ants toward shorter, earlier jobs.',
      qas: [
        { q: 'How do ants choose the next process?', a: 'Transition probability is proportional to (tau^alpha) * (eta^beta) over all unvisited processes.' },
        { q: 'Why evaporate pheromones?', a: 'Evaporation (rho) prevents premature convergence to suboptimal trails and keeps values bounded in [0.01, 20.0].' },
      ],
    },
  },
  {
    match: (p) => p.startsWith('/fuzzy') || p.startsWith('/learn'),
    ctx: {
      title: 'Mamdani Fuzzy Logic Guide',
      greeting: 'Mamdani FIS combines Waiting Time (aging) and Importance via 9 IF-THEN rules.',
      tip: 'Priority scores are recomputed at every scheduling clock tick using min implication, max aggregation, and centroid defuzzification.',
      qas: [
        { q: 'What are the fuzzy inputs and output?', a: 'Inputs: Waiting Time [0..100] (Short/Medium/Long) and Importance [0..10] (Low/Medium/High). Output: Scheduling Priority [0..100].' },
        { q: 'Why does dynamic aging prevent starvation?', a: 'As a low-importance job waits longer, its Waiting Time membership shifts toward Long, raising its fuzzy priority score.' },
      ],
    },
  },
  {
    match: (p) => p.startsWith('/ann'),
    ctx: {
      title: 'ANN Neural Laboratory Guide',
      greeting: 'Welcome to the ANN Lab! Here MLPRegressor predicts CPU user-mode utilization (%).',
      tip: 'StandardScaler is fit strictly on the 6,553 training samples (80/20 split, seed=42) to guarantee zero data leakage.',
      qas: [
        { q: 'Why is ANN separate from GA/PSO/ACO?', a: 'GA/PSO/ACO optimize discrete job dispatch order, whereas the ANN performs continuous regression of system CPU utilization (usr %) from 21 OS counters.' },
        { q: 'What do MAE, RMSE, and R² mean?', a: 'MAE (1.95%) is mean absolute error; RMSE (2.69%) penalizes larger errors; R² (0.9758) measures variance explained on the unseen test split.' },
      ],
    },
  },
  {
    match: (p) => p.startsWith('/results') || p.startsWith('/compare') || p.startsWith('/opt-compare') || p.startsWith('/run'),
    ctx: {
      title: 'Scheduling & Gantt Guide',
      greeting: 'Inspecting timelines! Hover any Gantt block to see start, end, waiting, and turnaround.',
      tip: 'Waiting Time = Start - Arrival; Turnaround Time = Completion - Arrival. Striped blocks represent CPU idle intervals.',
      qas: [
        { q: 'Why do all permutations share the same Makespan?', a: 'On a single non-preemptive CPU without new idle gaps, total busy time equals sum(burst), so Makespan stays constant while Waiting Time improves.' },
        { q: 'How is CPU Utilization calculated?', a: 'CPU Utilization = (Total Busy Time / (Last Completion - First Arrival)) * 100%.' },
      ],
    },
  },
  {
    match: () => true,
    ctx: {
      title: 'AetherSched AI Assistant',
      greeting: 'I am NEXUS-7! Ready to help you manage processes, inspect runs, or explore algorithms.',
      tip: 'All 12 sample processes can be reloaded anytime on the Processes page.',
      qas: [
        { q: 'How does the offline demo fallback work?', a: 'When the local FastAPI backend is offline (such as static Vercel hosting), deterministic TypeScript fallbacks compute FCFS, Fuzzy, GA, PSO, and ACO locally and display the verified ANN snapshot.' },
      ],
    },
  },
]

export default function NexusAssistant() {
  const { pathname } = useLocation()
  const { settings, updateSettings, bubbleText, clearBubble, notifyRobot } = useRobot()
  const [open, setOpen] = useState(false)
  const [tab, setTab] = useState<'guide' | 'settings'>('guide')
  const [activeQ, setActiveQ] = useState<number>(0)

  const ctx = (CONTEXTS.find((c) => c.match(pathname)) ?? CONTEXTS[CONTEXTS.length - 1]).ctx

  useEffect(() => {
    setActiveQ(0)
  }, [pathname])

  if (!settings.enabled) {
    return (
      <div className="nexus-dock">
        <button
          type="button"
          className="nexus-fab"
          onClick={() => updateSettings({ enabled: true })}
          aria-label="Enable NEXUS-7 Assistant"
        >
          <span className="nexus-fab-tag"><Sparkles size={14} /> Wake NEXUS-7</span>
        </button>
      </div>
    )
  }

  return (
    <div className="nexus-dock">
      {!open && bubbleText && pathname !== '/' && (
        <div className="nexus-toast-bubble" onClick={clearBubble}>
          <span>{bubbleText}</span>
        </div>
      )}

      {open && (
        <aside className="nexus-panel" aria-label="NEXUS-7 Contextual Assistant">
          <div className="nexus-panel-h">
            <div className="row" style={{ gap: '0.45rem' }}>
              <Sparkles size={15} className="cyan-ico" />
              <strong>NEXUS-7 · {tab === 'settings' ? 'Robot Settings' : ctx.title}</strong>
            </div>
            <div className="row" style={{ gap: '0.25rem' }}>
              <button
                type="button"
                className="btn icon sm"
                aria-label={settings.soundEnabled ? 'Mute NEXUS-7 sounds' : 'Unmute NEXUS-7 sounds'}
                onClick={() => updateSettings({ soundEnabled: !settings.soundEnabled })}
                title={settings.soundEnabled ? 'Mute sound' : 'Unmute sound'}
              >
                {settings.soundEnabled ? <Volume2 size={14} /> : <VolumeX size={14} />}
              </button>
              <button
                type="button"
                className={`btn icon sm ${tab === 'settings' ? 'primary' : ''}`}
                aria-label="Robot settings"
                onClick={() => setTab((t) => (t === 'guide' ? 'settings' : 'guide'))}
                title="Robot Settings"
              >
                <Settings size={14} />
              </button>
              <button type="button" className="btn icon sm" aria-label="Minimize assistant" onClick={() => setOpen(false)}>
                <X size={14} />
              </button>
            </div>
          </div>

          {tab === 'settings' ? (
            <div className="nexus-settings-body">
              <label className="row small" style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                <span>Enable Sound Effects (Web Audio)</span>
                <input type="checkbox" checked={settings.soundEnabled} onChange={(e) => updateSettings({ soundEnabled: e.target.checked })} />
              </label>
              <label className="row small" style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                <span>Enable Spoken Voice (Local TTS)</span>
                <input type="checkbox" checked={settings.voiceEnabled} onChange={(e) => updateSettings({ voiceEnabled: e.target.checked })} />
              </label>
              <label className="row small" style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                <span>Playful Attention Reminders</span>
                <input type="checkbox" checked={settings.attentionEnabled} onChange={(e) => updateSettings({ attentionEnabled: e.target.checked })} />
              </label>
              <label className="small">
                <span>Sound Volume ({Math.round(settings.volume * 100)}%)</span>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={settings.volume}
                  onChange={(e) => updateSettings({ volume: Number(e.target.value) })}
                />
              </label>
              <div className="row" style={{ marginTop: '0.35rem' }}>
                <button type="button" className="btn sm" onClick={() => notifyRobot('greeting', 'NEXUS-7 audio test ready!')}>
                  Test Sound
                </button>
                <button type="button" className="btn sm danger" onClick={() => { setOpen(false); updateSettings({ enabled: false }) }}>
                  Sleep Robot
                </button>
              </div>
            </div>
          ) : (
            <>
              <p className="small" style={{ margin: '0 0 0.55rem' }}>{ctx.greeting}</p>
              <div className="nexus-tip small muted">{ctx.tip}</div>
              <div className="nexus-qas">
                {ctx.qas.map((item, idx) => (
                  <button
                    key={item.q}
                    type="button"
                    className={`nexus-q-btn ${activeQ === idx ? 'on' : ''}`}
                    onClick={() => {
                      setActiveQ(idx)
                      notifyRobot('click')
                    }}
                  >
                    <HelpCircle size={13} /> {item.q}
                  </button>
                ))}
              </div>
              {ctx.qas[activeQ] && <div className="nexus-answer small">{ctx.qas[activeQ].a}</div>}
            </>
          )}
        </aside>
      )}

      <button
        type="button"
        className="nexus-fab"
        onClick={() => {
          const next = !open
          setOpen(next)
          notifyRobot(next ? 'click' : 'hover')
        }}
        aria-expanded={open}
        aria-label={open ? 'Minimize NEXUS-7 Assistant' : 'Open NEXUS-7 Assistant'}
      >
        <div className="nexus-fab-bot">
          <AIRobot compact />
        </div>
        <span className="nexus-fab-tag">
          <MessageSquare size={13} /> {open ? 'Hide Guide' : pathname === '/' ? 'Settings' : 'AI Guide'}
        </span>
      </button>
    </div>
  )
}
