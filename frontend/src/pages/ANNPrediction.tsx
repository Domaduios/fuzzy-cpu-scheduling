import { useEffect, useMemo, useState } from 'react'
import { Brain, Cpu, Loader2, Play, RotateCcw } from 'lucide-react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { api } from '../services/api'
import { useRobot } from '../context/RobotContext'
import { nexusStore } from '../nexus/context'
import { Card, Empty, ErrorBox, fmt, Stat, useToast } from '../components/ui'
import type { ANNEvaluation, ANNPredictResp, ANNStatusResp, ANNTrainRequest } from '../types'

const KEY_FEATURES = [
  'runqsz',
  'pflt',
  'vflt',
  'scall',
  'freemem',
  'pgscan',
  'fork',
  'exec',
  'lread',
  'lwrite',
  'rchar',
  'wchar',
]

const LAYER_PRESETS: Record<string, number[]> = {
  '64, 32 (Default)': [64, 32],
  '128, 64': [128, 64],
  '64, 32, 16': [64, 32, 16],
  '32, 16 (Fast)': [32, 16],
}

export default function ANNPrediction() {
  const toast = useToast()
  const { notifyRobot } = useRobot()
  const [status, setStatus] = useState<ANNStatusResp | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const [layerPreset, setLayerPreset] = useState<string>('64, 32 (Default)')
  const [activation, setActivation] = useState<'relu' | 'tanh' | 'logistic'>('relu')
  const [solver, setSolver] = useState<'adam' | 'lbfgs' | 'sgd'>('adam')
  const [alpha, setAlpha] = useState<number>(0.001)
  const [lr, setLr] = useState<number>(0.001)
  const [maxIter, setMaxIter] = useState<number>(200)
  const [testSize, setTestSize] = useState<number>(0.2)
  const [earlyStopping, setEarlyStopping] = useState<boolean>(true)
  const [seed, setSeed] = useState<number>(42)
  const [training, setTraining] = useState(false)

  const [featureInputs, setFeatureInputs] = useState<Record<string, string>>({})
  const [predicting, setPredicting] = useState(false)
  const [prediction, setPrediction] = useState<ANNPredictResp | null>(null)

  const refresh = async () => {
    setLoading(true)
    setError(null)
    try {
      const resp = await api.annStatus()
      setStatus(resp)
      if (resp.evaluation?.dataset?.feature_medians) {
        const init: Record<string, string> = {}
        for (const k of KEY_FEATURES) {
          const med = resp.evaluation.dataset.feature_medians[k]
          init[k] = med !== undefined ? String(Number(med.toFixed(3))) : '0'
        }
        setFeatureInputs((prev) => (Object.keys(prev).length ? prev : init))
      }
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    refresh()
  }, [])

  useEffect(() => {
    nexusStore.setPage({
      page: 'ann',
      title: 'ANN CPU Utilization Prediction',
      params: {
        layers: layerPreset,
        activation,
        solver,
        alpha,
        lr,
        max_iter: maxIter,
        test_size: testSize,
        early_stopping: earlyStopping,
        seed,
      },
    })
  }, [layerPreset, activation, solver, alpha, lr, maxIter, testSize, earlyStopping, seed])

  const ev: ANNEvaluation | null | undefined = status?.evaluation

  const lossData = useMemo(
    () => (ev?.loss_curve ?? []).map((pt) => ({ epoch: pt.epoch, loss: Number(pt.loss.toFixed(4)) })),
    [ev],
  )

  const topFeatures = useMemo(
    () => (ev?.feature_importance ?? []).slice(0, 10),
    [ev],
  )

  const handleTrain = async (e: React.FormEvent) => {
    e.preventDefault()
    setTraining(true)
    setError(null)
    nexusStore.recordRunStart('ann')
    try {
      const body: ANNTrainRequest = {
        hidden_layers: LAYER_PRESETS[layerPreset] ?? [64, 32],
        activation,
        solver,
        alpha,
        learning_rate_init: lr,
        max_iter: maxIter,
        test_size: testSize,
        early_stopping: earlyStopping,
        seed,
      }
      const res = await api.annTrain(body)
      toast('ok', `ANN trained — Test R²=${res.evaluation.test_metrics.r2.toFixed(4)}, RMSE=${res.evaluation.test_metrics.rmse.toFixed(2)}%`)
      notifyRobot('success', `ANN trained! Test R²=${res.evaluation.test_metrics.r2.toFixed(4)}`)
      await refresh()
    } catch (err) {
      const msg = (err as Error).message
      setError(msg)
      nexusStore.recordError(msg)
      toast('err', msg)
      notifyRobot('error', msg)
    } finally {
      setTraining(false)
    }
  }

  const resetMedians = () => {
    if (!ev?.dataset?.feature_medians) return
    const next: Record<string, string> = {}
    for (const k of KEY_FEATURES) {
      const med = ev.dataset.feature_medians[k]
      next[k] = med !== undefined ? String(Number(med.toFixed(3))) : '0'
    }
    setFeatureInputs(next)
  }

  const applyHighLoadPreset = () => {
    setFeatureInputs({
      runqsz: '8.5',
      pflt: '140.0',
      vflt: '320.0',
      scall: '5500.0',
      freemem: '420.0',
      pgscan: '65.0',
      fork: '4.5',
      exec: '6.2',
      lread: '45.0',
      lwrite: '18.0',
      rchar: '280000.0',
      wchar: '110000.0',
    })
  }

  const handlePredict = async (e: React.FormEvent) => {
    e.preventDefault()
    setPredicting(true)
    setError(null)
    try {
      const payload: Record<string, number> = {}
      for (const [k, v] of Object.entries(featureInputs)) {
        const num = Number(v)
        if (Number.isNaN(num) || num < 0) {
          throw new Error(`Feature '${k}' must be a non-negative number`)
        }
        payload[k] = num
      }
      const res = await api.annPredict(payload)
      setPrediction(res)
      toast('ok', `Predicted CPU User Utilization: ${res.predicted_cpu_usr_percent.toFixed(2)}%`)
      await refresh()
    } catch (err) {
      const msg = (err as Error).message
      setError(msg)
      toast('err', msg)
    } finally {
      setPredicting(false)
    }
  }

  return (
    <div>
      <section className="algo-hero pso">
        <div>
          <div className="algo-kicker"><Brain size={13} /> NEURAL NETWORK LABORATORY · AI312 CHAPTER 5</div>
          <h1>ANN CPU Utilization Prediction</h1>
          <p className="muted" style={{ margin: '0.45rem 0 0.7rem', maxWidth: '64ch' }}>
            Supervised Multi-Layer Perceptron (<code>MLPRegressor</code>) trained on the public Delve Computer Activity
            (<code>cpu_act</code>, OpenML #197, 8,192 records) — distinct from discrete process queue optimization.
          </p>
          <div className="lab-pipeline">
            <span className="pipe-step">21 OS Counters</span>
            <span className="pipe-arrow">→</span>
            <span className="pipe-step">StandardScaler (Train Only)</span>
            <span className="pipe-arrow">→</span>
            <span className="pipe-step">Dense 64 (ReLU)</span>
            <span className="pipe-arrow">→</span>
            <span className="pipe-step">Dense 32 (ReLU)</span>
            <span className="pipe-arrow">→</span>
            <span className="pipe-step">usr % Output</span>
          </div>
        </div>
        <div className="card" style={{ marginBottom: 0, background: 'rgba(6, 10, 20, 0.55)' }}>
          <strong className="small">Module Scope &amp; Integrity</strong>
          <p className="small muted" style={{ margin: '0.45rem 0 0' }}>
            80/20 split (6,553 train / 1,639 unseen test, seed=42). Live retraining and inference require the FastAPI
            backend; static Vercel mode displays the verified evaluation artifact.
          </p>
        </div>
      </section>

      {error && <ErrorBox error={error} />}
      {status?.detail && !ev && <ErrorBox error={status.detail} />}
      {status?.detail && ev && (
        <div className="card small muted" style={{ marginBottom: 16 }}>
          {status.detail}
        </div>
      )}

      {loading && !status ? (
        <Card title="Loading ANN Module">
          <div className="row" style={{ gap: 8 }}>
            <Loader2 size={16} className="spin" /> Loading trained model metadata…
          </div>
        </Card>
      ) : !ev ? (
        <Empty text="No trained ANN evaluation metadata available." />
      ) : (
        <>
          <div className="grid kpi" style={{ marginBottom: 16 }}>
            <Stat label="Dataset Records" value={ev.dataset.clean_rows.toLocaleString()} sub={`${ev.dataset.num_features} numeric features`} />
            <Stat label="Test R² Score" value={ev.test_metrics.r2.toFixed(4)} sub={`Train R²: ${ev.train_metrics.r2.toFixed(4)}`} />
            <Stat label="Test RMSE" value={`${ev.test_metrics.rmse.toFixed(2)}%`} sub={`Train RMSE: ${ev.train_metrics.rmse.toFixed(2)}%`} />
            <Stat label="Test MAE" value={`${ev.test_metrics.mae.toFixed(2)}%`} sub={`${ev.architecture?.n_iter_completed ?? ev.n_iter_completed ?? ev.loss_curve.length} epochs (${fmt(ev.runtime_ms / 1000, 1)}s)`} />
          </div>

          <div className="grid g4" style={{ marginBottom: 16 }}>
            <div className="card" style={{ marginBottom: 0 }}>
              <div className="small muted"><strong>MAE</strong> (Mean Absolute Error)</div>
              <div className="small" style={{ marginTop: 4 }}>Average absolute percentage-point gap |y − ŷ| across all 1,639 unseen test records.</div>
            </div>
            <div className="card" style={{ marginBottom: 0 }}>
              <div className="small muted"><strong>MSE</strong> (Mean Squared Error)</div>
              <div className="small" style={{ marginTop: 4 }}>Squared error average penalizing large prediction outliers during Adam backpropagation.</div>
            </div>
            <div className="card" style={{ marginBottom: 0 }}>
              <div className="small muted"><strong>RMSE</strong> (Root MSE)</div>
              <div className="small" style={{ marginTop: 4 }}>Square root of MSE expressed directly in CPU utilization % units ({ev.test_metrics.rmse.toFixed(2)}% on test).</div>
            </div>
            <div className="card" style={{ marginBottom: 0 }}>
              <div className="small muted"><strong>R²</strong> (Determination)</div>
              <div className="small" style={{ marginTop: 4 }}>Proportion of target variance explained by the MLPRegressor ({ev.test_metrics.r2.toFixed(4)} on unseen test).</div>
            </div>
          </div>

          <div className="grid two" style={{ marginBottom: 16 }}>
            <Card title="1. Train / Retrain MLPRegressor">
              <form onSubmit={handleTrain} className="grid" style={{ gap: 10 }}>
                <div className="grid two" style={{ gap: 10 }}>
                  <label className="small">
                    Hidden Layers
                    <select className="input" value={layerPreset} onChange={(e) => setLayerPreset(e.target.value)}>
                      {Object.keys(LAYER_PRESETS).map((k) => (
                        <option key={k} value={k}>{k}</option>
                      ))}
                    </select>
                  </label>
                  <label className="small">
                    Activation Function
                    <select className="input" value={activation} onChange={(e) => setActivation(e.target.value as 'relu' | 'tanh' | 'logistic')}>
                      <option value="relu">ReLU</option>
                      <option value="tanh">Tanh</option>
                      <option value="logistic">Logistic (Sigmoid)</option>
                    </select>
                  </label>
                  <label className="small">
                    Optimizer (Solver)
                    <select className="input" value={solver} onChange={(e) => setSolver(e.target.value as 'adam' | 'lbfgs' | 'sgd')}>
                      <option value="adam">Adam</option>
                      <option value="lbfgs">L-BFGS</option>
                      <option value="sgd">SGD</option>
                    </select>
                  </label>
                  <label className="small">
                    Max Epochs (max_iter)
                    <input className="input" type="number" min={20} max={1000} value={maxIter} onChange={(e) => setMaxIter(Number(e.target.value))} />
                  </label>
                  <label className="small">
                    Learning Rate
                    <input className="input" type="number" step="0.0005" min={0.0001} max={0.5} value={lr} onChange={(e) => setLr(Number(e.target.value))} />
                  </label>
                  <label className="small">
                    L2 Regularization (alpha)
                    <input className="input" type="number" step="0.0005" min={0} max={1} value={alpha} onChange={(e) => setAlpha(Number(e.target.value))} />
                  </label>
                  <label className="small">
                    Test Split Ratio
                    <input className="input" type="number" step="0.05" min={0.1} max={0.4} value={testSize} onChange={(e) => setTestSize(Number(e.target.value))} />
                  </label>
                  <label className="small">
                    Random Seed
                    <input className="input" type="number" min={0} max={99999} value={seed} onChange={(e) => setSeed(Number(e.target.value))} />
                  </label>
                </div>
                <label className="row small" style={{ gap: 8 }}>
                  <input type="checkbox" checked={earlyStopping} onChange={(e) => setEarlyStopping(e.target.checked)} />
                  Enable Early Stopping (10% internal validation)
                </label>
                <div className="row" style={{ gap: 8 }}>
                  <button className="btn primary" type="submit" disabled={training}>
                    {training ? <Loader2 size={15} className="spin" /> : <Play size={15} />}
                    {training ? 'Training MLP…' : 'Train ANN Model'}
                  </button>
                </div>
              </form>
            </Card>

            <Card title="2. Train vs Unseen Test Evaluation">
              <div className="small muted" style={{ marginBottom: 10 }}>
                Dataset: <strong>{ev.dataset.dataset_name}</strong> (OpenML #{ev.dataset.openml_id}) · Train: {ev.dataset.train_rows ?? 6553} · Test: {ev.dataset.test_rows ?? 1639}
              </div>
              <table className="table">
                <thead>
                  <tr>
                    <th>Metric</th>
                    <th>Train Split</th>
                    <th>Unseen Test Split</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td>MAE (Mean Absolute Error)</td>
                    <td>{ev.train_metrics.mae.toFixed(4)} %</td>
                    <td><strong>{ev.test_metrics.mae.toFixed(4)} %</strong></td>
                  </tr>
                  <tr>
                    <td>MSE (Mean Squared Error)</td>
                    <td>{ev.train_metrics.mse.toFixed(4)}</td>
                    <td><strong>{ev.test_metrics.mse.toFixed(4)}</strong></td>
                  </tr>
                  <tr>
                    <td>RMSE (Root Mean Squared Error)</td>
                    <td>{ev.train_metrics.rmse.toFixed(4)} %</td>
                    <td><strong>{ev.test_metrics.rmse.toFixed(4)} %</strong></td>
                  </tr>
                  <tr>
                    <td>R² (Coefficient of Determination)</td>
                    <td>{ev.train_metrics.r2.toFixed(6)}</td>
                    <td><strong>{ev.test_metrics.r2.toFixed(6)}</strong></td>
                  </tr>
                </tbody>
              </table>
              <div className="small muted" style={{ marginTop: 10 }}>
                Architecture: <code>21 → {ev.config.hidden_layers.join(' → ')} → 1</code> · Activation: <code>{ev.config.activation}</code> · Solver: <code>{ev.config.solver}</code> · Standardization: <code>StandardScaler</code> (fit on train only).
              </div>
            </Card>
          </div>

          <div className="grid two" style={{ marginBottom: 16 }}>
            <Card title="3. Training Loss Curve (Squared Error Loss)">
              {lossData.length === 0 ? (
                <Empty text="Loss curve unavailable for selected solver." />
              ) : (
                <div style={{ width: '100%', height: 270 }}>
                  <ResponsiveContainer>
                    <LineChart data={lossData} margin={{ top: 10, right: 16, left: 0, bottom: 8 }}>
                      <CartesianGrid strokeDasharray="3 3" opacity={0.25} />
                      <XAxis dataKey="epoch" tick={{ fontSize: 11 }} label={{ value: 'Epoch', position: 'insideBottom', offset: -4, fontSize: 11 }} />
                      <YAxis tick={{ fontSize: 11 }} />
                      <Tooltip />
                      <Line type="monotone" dataKey="loss" stroke="#2563eb" strokeWidth={2} dot={false} name="Training Loss" isAnimationActive={false} />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              )}
            </Card>

            <Card title="4. Actual vs Predicted CPU Utilization (Test Set)">
              <div style={{ width: '100%', height: 270 }}>
                <ResponsiveContainer>
                  <ScatterChart margin={{ top: 10, right: 16, left: 0, bottom: 8 }}>
                    <CartesianGrid strokeDasharray="3 3" opacity={0.25} />
                    <XAxis type="number" dataKey="actual" name="Actual (%)" domain={[0, 100]} tick={{ fontSize: 11 }} />
                    <YAxis type="number" dataKey="predicted" name="Predicted (%)" domain={[0, 100]} tick={{ fontSize: 11 }} />
                    <Tooltip cursor={{ strokeDasharray: '3 3' }} />
                    <ReferenceLine segment={[{ x: 0, y: 0 }, { x: 100, y: 100 }]} stroke="#ef4444" strokeDasharray="4 4" />
                    <Scatter name="Test Samples" data={ev.scatter_points} fill="#0d9488" fillOpacity={0.65} isAnimationActive={false} />
                  </ScatterChart>
                </ResponsiveContainer>
              </div>
            </Card>
          </div>

          <div className="grid two" style={{ marginBottom: 16 }}>
            <Card title="5. Top 10 Feature Permutation Importance (Unseen Test)">
              <div style={{ width: '100%', height: 290 }}>
                <ResponsiveContainer>
                  <BarChart data={topFeatures} layout="vertical" margin={{ top: 6, right: 20, left: 30, bottom: 6 }}>
                    <CartesianGrid strokeDasharray="3 3" opacity={0.25} />
                    <XAxis type="number" tick={{ fontSize: 11 }} />
                    <YAxis type="category" dataKey="feature" tick={{ fontSize: 11 }} width={70} />
                    <Tooltip />
                    <Bar dataKey="importance" fill="#6366f1" radius={[0, 4, 4, 0]} name="R² Drop" isAnimationActive={false} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Card>

            <Card title="6. Live CPU Utilization Inference (Interactive Prediction)">
              <form onSubmit={handlePredict} className="grid" style={{ gap: 10 }}>
                <div className="small muted">
                  Adjust key OS kernel counters below (omitted counters default to training-set medians).
                </div>
                <div className="grid two" style={{ gap: 8 }}>
                  {KEY_FEATURES.map((feat) => (
                    <label key={feat} className="small" title={ev.dataset.feature_descriptions?.[feat] ?? feat}>
                      <span><strong>{feat}</strong></span>
                      <input
                        className="input"
                        type="number"
                        step="any"
                        min={0}
                        value={featureInputs[feat] ?? '0'}
                        onChange={(e) => setFeatureInputs((p) => ({ ...p, [feat]: e.target.value }))}
                      />
                    </label>
                  ))}
                </div>
                <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
                  <button className="btn primary" type="submit" disabled={predicting}>
                    {predicting ? <Loader2 size={15} className="spin" /> : <Cpu size={15} />}
                    {predicting ? 'Predicting…' : 'Predict CPU %'}
                  </button>
                  <button className="btn" type="button" onClick={applyHighLoadPreset}>High-Load Preset</button>
                  <button className="btn" type="button" onClick={resetMedians}><RotateCcw size={14} /> Training Medians</button>
                </div>
              </form>

              {prediction && (
                <div className="card" style={{ marginTop: 12, background: 'var(--bg-soft, rgba(37,99,235,0.06))' }}>
                  <div className="small muted">Predicted CPU User-Mode Utilization (<code>{prediction.target}</code>)</div>
                  <div style={{ fontSize: 28, fontWeight: 700, margin: '4px 0' }}>
                    {prediction.predicted_cpu_usr_percent.toFixed(2)}%
                  </div>
                  <div className="small muted">
                    Raw MLP Output: {prediction.raw_prediction.toFixed(2)}% · Model Test R²: {prediction.model_test_r2.toFixed(4)} · Test RMSE: {prediction.model_test_rmse.toFixed(2)}%
                  </div>
                </div>
              )}
            </Card>
          </div>

          {(status?.model_runs?.length ?? 0) > 0 && (
            <Card title="7. Persisted ANN Training Runs">
              <table className="table">
                <thead>
                  <tr>
                    <th>ID</th>
                    <th>Model</th>
                    <th>Architecture</th>
                    <th>Test R²</th>
                    <th>Test RMSE</th>
                    <th>Test MAE</th>
                    <th>Runtime</th>
                  </tr>
                </thead>
                <tbody>
                  {status!.model_runs.map((r) => (
                    <tr key={r.id}>
                      <td>#{r.id}</td>
                      <td>{r.name}</td>
                      <td><code>{Array.isArray(r.architecture?.hidden_layers) ? (r.architecture.hidden_layers as number[]).join('×') : '-'}</code></td>
                      <td>{r.test_metrics?.r2?.toFixed(4)}</td>
                      <td>{r.test_metrics?.rmse?.toFixed(2)}%</td>
                      <td>{r.test_metrics?.mae?.toFixed(2)}%</td>
                      <td>{fmt(r.runtime_ms / 1000, 1)}s</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Card>
          )}
        </>
      )}
    </div>
  )
}
