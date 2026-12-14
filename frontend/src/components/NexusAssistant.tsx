import { useEffect, useRef, useState } from 'react'
import { useLocation } from 'react-router-dom'
import {
  Brain,
  HelpCircle,
  MessageSquare,
  RefreshCw,
  Send,
  Settings,
  Sparkles,
  Trash2,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react'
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
  chips: string[]
  qas: QA[]
}

const CONTEXTS: Array<{ match: (p: string) => boolean; ctx: PageContext }> = [
  {
    match: (p) => p === '/',
    ctx: {
      title: 'AetherSched AI Overview',
      greeting: 'Welcome! Ask me anything about Scheduling, Fuzzy Logic, GA, PSO, ACO, or ANN.',
      tip: 'Use the top navigation to switch between schedulers, optimizers, and the ANN laboratory.',
      chips: [
        'Compare latest results',
        'Which algorithm should I pick?',
        'اشرح لي فكرة المشروع بالعربي',
      ],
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
      chips: [
        'Explain GA parameters here',
        'Why permutation encoding?',
        'إزاي الكروس أوفر والطفرة بيشتغلوا؟',
      ],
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
      chips: [
        'Explain Random-Key PSO',
        'What do w, c1, c2 control?',
        'اشرح لي PSO بالعربي',
      ],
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
      chips: [
        'Why does evaporation matter?',
        'Explain alpha and beta',
        'ليه النمل بيحتاج تبخير الفيرومون؟',
      ],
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
      chips: [
        'How does Mamdani FIS prevent starvation?',
        'Explain centroid defuzzification',
        'اشرح قواعد الفازي بالعربي',
      ],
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
      chips: [
        'Explain R², RMSE, and MAE',
        'Why StandardScaler on train only?',
        'ليه الشبكة العصبية مش بترتب العمليات؟',
      ],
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
      greeting: 'Inspecting timelines! Ask me to compare your latest run or explain Makespan.',
      tip: 'Waiting Time = Start - Arrival; Turnaround Time = Completion - Arrival. Striped blocks represent CPU idle intervals.',
      chips: [
        'Compare latest results',
        'Why is Makespan constant?',
        'قارن لي آخر النتائج',
      ],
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
      chips: [
        'What can you help me with?',
        'Compare latest results',
        'ازيك يا نيكسس؟',
      ],
      qas: [
        { q: 'How does the offline demo fallback work?', a: 'When the local FastAPI backend is offline (such as static Vercel hosting), deterministic TypeScript fallbacks compute FCFS, Fuzzy, GA, PSO, and ACO locally and display the verified ANN snapshot.' },
      ],
    },
  },
]

const MODE_LABELS = {
  real: { text: 'Real AI Mode', cls: 'mode-real' },
  local: { text: 'Local Assistant (Non-LLM)', cls: 'mode-local' },
  unavailable: { text: 'AI Unavailable', cls: 'mode-unavail' },
} as const

export default function NexusAssistant() {
  const { pathname } = useLocation()
  const {
    settings,
    updateSettings,
    bubbleText,
    bubbleSource,
    clearBubble,
    notifyRobot,
    messages,
    isThinking,
    chatOpen,
    setChatOpen,
    setListening,
    serverStatus,
    aiMode,
    sendMessage,
    clearChat,
    resetMemory,
    refreshStatus,
  } = useRobot()

  const [tab, setTab] = useState<'chat' | 'guide' | 'settings'>('chat')
  const [activeQ, setActiveQ] = useState<number>(0)
  const [draft, setDraft] = useState('')
  const threadRef = useRef<HTMLDivElement>(null)

  const ctx = (CONTEXTS.find((c) => c.match(pathname)) ?? CONTEXTS[CONTEXTS.length - 1]).ctx
  const modeMeta = MODE_LABELS[aiMode]

  useEffect(() => {
    setActiveQ(0)
  }, [pathname])

  useEffect(() => {
    if (chatOpen && tab === 'chat' && threadRef.current) {
      threadRef.current.scrollTop = threadRef.current.scrollHeight
    }
  }, [messages, isThinking, chatOpen, tab])

  const handleSend = async (e?: React.FormEvent) => {
    e?.preventDefault()
    const q = draft.trim()
    if (!q || isThinking) return
    setDraft('')
    await sendMessage(q)
  }

  if (!settings.enabled) {
    return (
      <div className="nexus-dock">
        <button
          type="button"
          className="nexus-reopen-btn"
          onClick={() => updateSettings({ enabled: true })}
          title="Enable NEXUS-7 Companion"
        >
          <Sparkles size={15} /> Enable NEXUS-7
        </button>
      </div>
    )
  }

  return (
    <div className="nexus-dock">
      {bubbleText && !chatOpen && (
        <div className="nexus-bubble" role="status" aria-live="polite">
          <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            <span>{bubbleText}</span>
            {bubbleSource && (
              <span className={`nexus-src-tag ${bubbleSource === 'ai' ? 'ai' : 'local'}`}>
                {bubbleSource === 'ai' ? 'Real AI' : 'Local Assistant'}
              </span>
            )}
          </div>
          <button type="button" className="nexus-bubble-x" onClick={clearBubble} aria-label="Dismiss message">
            <X size={13} />
          </button>
        </div>
      )}

      {chatOpen && (
        <div className="nexus-panel" role="dialog" aria-label="NEXUS-7 AI Companion">
          <div className="nexus-panel-head">
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <Brain size={16} color="var(--cyan)" />
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <strong>NEXUS-7 Companion</strong>
                  <span className={`nexus-mode-badge ${modeMeta.cls}`}>{modeMeta.text}</span>
                </div>
                <div className="muted small">{ctx.title}</div>
              </div>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <button
                type="button"
                className="icon-btn"
                onClick={() => updateSettings({ soundEnabled: !settings.soundEnabled })}
                title={settings.soundEnabled ? 'Mute sound effects' : 'Unmute sound effects'}
                aria-label="Toggle sound"
              >
                {settings.soundEnabled ? <Volume2 size={15} /> : <VolumeX size={15} />}
              </button>
              <button
                type="button"
                className={`icon-btn ${tab === 'chat' ? 'active' : ''}`}
                onClick={() => setTab('chat')}
                title="AI Chat"
                aria-label="AI Chat"
              >
                <MessageSquare size={15} />
              </button>
              <button
                type="button"
                className={`icon-btn ${tab === 'guide' ? 'active' : ''}`}
                onClick={() => setTab('guide')}
                title="Page Guide"
                aria-label="Page Guide"
              >
                <HelpCircle size={15} />
              </button>
              <button
                type="button"
                className={`icon-btn ${tab === 'settings' ? 'active' : ''}`}
                onClick={() => setTab('settings')}
                title="Assistant Settings"
                aria-label="Assistant Settings"
              >
                <Settings size={15} />
              </button>
              <button type="button" className="icon-btn" onClick={() => setChatOpen(false)} aria-label="Close panel">
                <X size={15} />
              </button>
            </div>
          </div>

          {tab === 'chat' ? (
            <div className="nexus-chat-body">
              <div className="nexus-thread" ref={threadRef}>
                {messages.length === 0 ? (
                  <div className="nexus-empty-chat">
                    <p>{ctx.greeting}</p>
                    <p className="muted small">
                      {aiMode === 'real'
                        ? `Connected to ${serverStatus.provider ?? 'LLM'} (${serverStatus.model ?? 'default'}).`
                        : aiMode === 'unavailable'
                        ? 'Real AI requested, but no server LLM key is configured. Turn off "Real AI Mode" in Settings to use Local Assistant, or configure GEMINI_API_KEY / NEXUS_OPENAI_API_KEY on the server.'
                        : 'Running in Local Assistant (Non-LLM) mode using live page parameters, run metrics, and verified course formulas.'}
                    </p>
                  </div>
                ) : (
                  messages.map((m) => (
                    <div key={m.id} className={`nexus-msg ${m.role}`}>
                      <div className="nexus-msg-bubble" dir="auto">
                        {m.content}
                      </div>
                      {m.role === 'assistant' && (
                        <div className="nexus-msg-meta">
                          <span className={`nexus-src-tag ${m.source === 'ai' ? 'ai' : 'local'}`}>
                            {m.source === 'ai' ? 'Real AI' : 'Local Assistant'}
                          </span>
                          {m.note && <span className="muted">{m.note}</span>}
                        </div>
                      )}
                    </div>
                  ))
                )}
                {isThinking && (
                  <div className="nexus-msg assistant">
                    <div className="nexus-msg-bubble thinking">Thinking...</div>
                  </div>
                )}
              </div>

              <div className="nexus-chips">
                {ctx.chips.map((c) => (
                  <button
                    key={c}
                    type="button"
                    className="nexus-chip"
                    onClick={() => void sendMessage(c)}
                    disabled={isThinking}
                    dir="auto"
                  >
                    {c}
                  </button>
                ))}
              </div>

              <form className="nexus-input-row" onSubmit={(e) => void handleSend(e)}>
                <input
                  type="text"
                  value={draft}
                  onChange={(e) => {
                    setDraft(e.target.value)
                    setListening(e.target.value.trim().length > 0)
                  }}
                  onFocus={() => setListening(true)}
                  onBlur={() => setListening(false)}
                  placeholder="Ask in English or Arabic..."
                  aria-label="Ask NEXUS-7"
                  dir="auto"
                />
                <button type="submit" className="btn btn-primary sm" disabled={isThinking || !draft.trim()} aria-label="Send">
                  <Send size={14} />
                </button>
              </form>
            </div>
          ) : tab === 'guide' ? (
            <div className="nexus-panel-body">
              <p className="nexus-greeting">{ctx.greeting}</p>
              <div className="nexus-tip">
                <Sparkles size={14} color="var(--cyan)" />
                <span>{ctx.tip}</span>
              </div>
              <div className="nexus-qas">
                {ctx.qas.map((item, i) => (
                  <div key={item.q} className={`nexus-qa ${activeQ === i ? 'open' : ''}`}>
                    <button
                      type="button"
                      className="nexus-q"
                      onClick={() => {
                        setActiveQ(i)
                        notifyRobot('click')
                      }}
                    >
                      <HelpCircle size={14} />
                      <span>{item.q}</span>
                    </button>
                    {activeQ === i && <p className="nexus-a">{item.a}</p>}
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div className="nexus-panel-body nexus-settings-scroll">
              <div className="nexus-status-card">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                  <span className="muted small">Active Mode</span>
                  <span className={`nexus-mode-badge ${modeMeta.cls}`}>{modeMeta.text}</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginTop: 6 }}>
                  <span className="muted small">
                    Server Provider:{' '}
                    <strong>
                      {serverStatus.configured
                        ? `${serverStatus.provider} (${serverStatus.model ?? 'default'})`
                        : serverStatus.reachable
                        ? 'Not configured on server'
                        : 'Backend unreachable'}
                    </strong>
                  </span>
                  <button type="button" className="btn sm" onClick={() => void refreshStatus()} title="Refresh server AI status">
                    <RefreshCw size={12} /> Check
                  </button>
                </div>
              </div>

              <label className="nexus-setting">
                <div>
                  <span>Real AI Mode (Server LLM Opt-In)</span>
                  <small className="muted" style={{ display: 'block', fontSize: '0.73rem' }}>
                    Sends your question + current page parameters to the backend AI endpoint when configured.
                  </small>
                </div>
                <input
                  type="checkbox"
                  checked={settings.aiEnabled}
                  onChange={(e) => updateSettings({ aiEnabled: e.target.checked })}
                />
              </label>

              <label className="nexus-setting">
                <span>Proactive Companion Alerts</span>
                <input
                  type="checkbox"
                  checked={settings.proactiveEnabled}
                  onChange={(e) => updateSettings({ proactiveEnabled: e.target.checked })}
                />
              </label>

              <div className="nexus-setting-col">
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.84rem' }}>
                  <span>Playfulness &amp; Personality</span>
                  <strong className="mono">{settings.playfulness}%</strong>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={5}
                  value={settings.playfulness}
                  onChange={(e) => updateSettings({ playfulness: Number(e.target.value) })}
                />
              </div>

              <label className="nexus-setting">
                <span>Synthesized Sound Effects</span>
                <input
                  type="checkbox"
                  checked={settings.soundEnabled}
                  onChange={(e) => updateSettings({ soundEnabled: e.target.checked })}
                />
              </label>

              <label className="nexus-setting">
                <span>Spoken Voice (Browser Speech)</span>
                <input
                  type="checkbox"
                  checked={settings.voiceEnabled}
                  onChange={(e) => updateSettings({ voiceEnabled: e.target.checked })}
                />
              </label>

              <div className="nexus-setting-col">
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.84rem' }}>
                  <span>Master Volume</span>
                  <strong className="mono">{Math.round(settings.volume * 100)}%</strong>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={settings.volume}
                  onChange={(e) => updateSettings({ volume: Number(e.target.value) })}
                />
              </div>

              <div className="nexus-setting">
                <span>Response Language</span>
                <select
                  value={settings.language}
                  onChange={(e) => updateSettings({ language: e.target.value as typeof settings.language })}
                >
                  <option value="auto">Auto (Match User)</option>
                  <option value="en">English</option>
                  <option value="ar">Arabic (MSA)</option>
                  <option value="ar-eg">Egyptian Arabic</option>
                </select>
              </div>

              <div className="nexus-setting">
                <span>Explanation Depth</span>
                <select
                  value={settings.detail}
                  onChange={(e) => updateSettings({ detail: e.target.value as typeof settings.detail })}
                >
                  <option value="short">Concise</option>
                  <option value="detailed">Detailed</option>
                </select>
              </div>

              <label className="nexus-setting">
                <span>Remember Chat in Browser</span>
                <input
                  type="checkbox"
                  checked={settings.memoryEnabled}
                  onChange={(e) => updateSettings({ memoryEnabled: e.target.checked })}
                />
              </label>

              <div className="nexus-setting-actions">
                <button type="button" className="btn sm" onClick={() => notifyRobot('greeting', 'NEXUS-7 audio check ready!')}>
                  Test Audio
                </button>
                <button type="button" className="btn sm" onClick={clearChat}>
                  <Trash2 size={12} /> Clear Chat
                </button>
                <button type="button" className="btn sm" onClick={resetMemory}>
                  Reset Memory
                </button>
                <button type="button" className="btn sm" onClick={() => updateSettings({ enabled: false })}>
                  Hide Robot
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      <button
        type="button"
        className="nexus-fab"
        onClick={() => {
          const next = !chatOpen
          setChatOpen(next)
          clearBubble()
          notifyRobot(next ? 'click' : 'hover')
        }}
        title="Open NEXUS-7 AI Companion"
        aria-label="Toggle NEXUS-7 AI Companion"
      >
        <AIRobot compact />
      </button>
    </div>
  )
}
