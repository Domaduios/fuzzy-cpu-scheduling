import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { ArrowRight, Brain, Cpu, Dna, Play, Sparkles, Table2 } from 'lucide-react'
import { api } from '../services/api'
import { useFetch } from '../hooks/useFetch'
import AIRobot from '../components/AIRobot'
import { Card, Empty, ErrorBox, fmt, Loading, Stat } from '../components/ui'
import { ALGO_LABEL } from '../types'

export default function Dashboard() {
  const { data, error, loading, reload } = useFetch(api.dashboard)
  const [robotMood, setRobotMood] = useState<'greeting' | 'excited'>('greeting')

  const chart = (data?.recent ?? []).map((r) => ({
    name: `#${r.id}`,
    Waiting: r.avg_waiting,
    Turnaround: r.avg_turnaround,
    Response: r.avg_response,
  }))

  return (
    <div className="dash-wrap">
      {/* Futuristic Hero with Interactive NEXUS-7 Robot */}
      <section className="hero-panel">
        <div className="hero-copy">
          <div className="hero-kicker">
            <Sparkles size={14} /> AI312 COMPUTATIONAL INTELLIGENCE PLATFORM
          </div>
          <h1 className="hero-title">
            Intelligent CPU Scheduling &amp; <span>Neural Workload Prediction</span>
          </h1>
          <p className="hero-sub">
            A unified computational intelligence workbench combining deterministic baselines, a 9-rule{' '}
            <strong>Mamdani Fuzzy Inference System</strong>, population metaheuristics (<strong>GA, PSO, ACO</strong>),
            and a supervised <strong>MLPRegressor ANN</strong> trained on real OS kernel telemetry.
          </p>
          <div className="hero-actions">
            <Link
              className="btn primary lg"
              to="/ga"
              onMouseEnter={() => setRobotMood('excited')}
              onMouseLeave={() => setRobotMood('greeting')}
            >
              <Dna size={17} /> Launch Optimization <ArrowRight size={15} />
            </Link>
            <Link
              className="btn accent-outline lg"
              to="/ann"
              onMouseEnter={() => setRobotMood('excited')}
              onMouseLeave={() => setRobotMood('greeting')}
            >
              <Brain size={17} /> Explore ANN Predictor
            </Link>
            <Link className="btn" to="/run">
              <Play size={15} /> Run Simulation
            </Link>
            <Link className="btn" to="/processes">
              <Table2 size={15} /> Processes
            </Link>
          </div>
        </div>

        <div className="hero-visual">
          <AIRobot mood={robotMood} />
        </div>
      </section>

      {/* Dual-Phase Architecture Showcase */}
      <section className="grid g2 phase-grid" aria-label="Platform capabilities">
        <div className="phase-card phase-opt">
          <div className="phase-head">
            <span className="phase-badge"><Cpu size={14} /> Phase 1 · Scheduling &amp; Optimization</span>
            <span className="phase-metric">30.42 Best Wait</span>
          </div>
          <h2>Fuzzy Inference &amp; Metaheuristic Dispatching</h2>
          <p className="muted small">
            Optimizes non-preemptive single-CPU process permutations using FCFS, Conventional Priority, dynamic Mamdani
            Fuzzy rules, Order-Crossover GA, Random-Key PSO, and Ant Colony Optimization.
          </p>
          <div className="chip-row">
            <Link className="chip-link" to="/fuzzy">Mamdani FIS</Link>
            <Link className="chip-link" to="/ga">Genetic Algorithm</Link>
            <Link className="chip-link" to="/pso">Random-Key PSO</Link>
            <Link className="chip-link" to="/aco">Ant Colony ACO</Link>
            <Link className="chip-link" to="/opt-compare">Compare All</Link>
          </div>
        </div>

        <div className="phase-card phase-ann">
          <div className="phase-head">
            <span className="phase-badge ann"><Brain size={14} /> Phase 2 · Artificial Neural Network</span>
            <span className="phase-metric ann">R² 0.9758</span>
          </div>
          <h2>Supervised CPU Utilization Regression</h2>
          <p className="muted small">
            Leakage-free <code>StandardScaler + MLPRegressor (21 → 64 → 32 → 1)</code> trained on Delve{' '}
            <code>cpu_act</code> (OpenML #197, 8,192 records) predicting user-mode CPU utilization (<code>usr %</code>).
          </p>
          <div className="chip-row">
            <Link className="chip-link ann" to="/ann">Open ANN Studio</Link>
            <span className="chip-static">RMSE 2.69%</span>
            <span className="chip-static">MAE 1.95%</span>
            <span className="chip-static">119 Epochs</span>
          </div>
        </div>
      </section>

      {/* Live Telemetry & Recent Simulations */}
      {loading ? (
        <Loading text="Syncing live telemetry…" />
      ) : error || !data ? (
        <ErrorBox error={error ?? 'No dashboard data'} retry={reload} />
      ) : (
        <>
          <div className="grid g5" style={{ marginBottom: '1rem' }}>
            <Stat label="Processes" value={data.total_processes} sub="active queue" />
            <Stat label="Simulations" value={data.simulations} sub="saved runs" />
            <Stat label="Avg waiting" value={fmt(data.avg_waiting)} sub="mean over runs" />
            <Stat label="Avg turnaround" value={fmt(data.avg_turnaround)} sub="mean over runs" />
            <Stat label="Avg response" value={fmt(data.avg_response)} sub="mean over runs" />
          </div>

          <div className="grid g2">
            <Card title="Recent Simulations (Selected Algorithm)">
              {chart.length === 0 ? (
                <Empty text="No simulations yet.">
                  <Link className="btn primary" to="/run">Run your first simulation</Link>
                </Empty>
              ) : (
                <ResponsiveContainer width="100%" height={280}>
                  <BarChart data={chart}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="name" height={46} label={{ value: 'Simulation', position: 'insideBottom', offset: 0 }} />
                    <YAxis label={{ value: 'time units', angle: -90, position: 'insideLeft' }} />
                    <Tooltip />
                    <Legend />
                    <Bar dataKey="Waiting" fill="#38BDF8" radius={[4, 4, 0, 0]} isAnimationActive={false} />
                    <Bar dataKey="Turnaround" fill="#F59E0B" radius={[4, 4, 0, 0]} isAnimationActive={false} />
                    <Bar dataKey="Response" fill="#818CF8" radius={[4, 4, 0, 0]} isAnimationActive={false} />
                  </BarChart>
                </ResponsiveContainer>
              )}
            </Card>

            <Card title="Latest Simulation Snapshot">
              {!data.latest ? (
                <Empty text="Nothing has been run yet." />
              ) : (
                <div className="latest-box">
                  <div className="row" style={{ justifyContent: 'space-between' }}>
                    <strong style={{ fontSize: '1.05rem' }}>{data.latest.name}</strong>
                    <span className="badge">{data.latest.status}</span>
                  </div>
                  <p className="muted small" style={{ margin: '0.6rem 0 1rem' }}>
                    Algorithm: <strong>{ALGO_LABEL[data.latest.selected_algorithm]}</strong> ·{' '}
                    {data.latest.process_count} processes · {new Date(data.latest.created_at).toLocaleString()}
                  </p>
                  <div className="row">
                    <Link className="btn primary" to={`/results/${data.latest.id}`}>Inspect Results</Link>
                    <Link className="btn" to={`/compare/${data.latest.id}`}>Compare Baselines</Link>
                  </div>
                </div>
              )}
            </Card>
          </div>
        </>
      )}
    </div>
  )
}
